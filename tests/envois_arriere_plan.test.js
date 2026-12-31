// Tests : envois de chasses et d'attaques relevés par le service d'arrière-plan (background.js), repris par la page (TroupesDehors).
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || require("path").join(__dirname, ".."));
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
/* ---------- 1. service worker : requêtes observées -> envois notés dans chrome.storage.local ---------- */
const ecouteurs = [], stockage = {};
const chromeSw = {
    webRequest : {onBeforeRequest : {addListener : (f, filtre, options) => ecouteurs.push({f, filtre, options})}},
    storage : {local : {get : async (cle) => ({[cle] : stockage[cle]}), set : async (o) => Object.assign(stockage, JSON.parse(JSON.stringify(o)))}}
};
vm.runInNewContext(fs.readFileSync(path.join(repo, "js/background.js"), "utf8"), {chrome : chromeSw, URL});
const [chasse, attaque] = ecouteurs;
verifier("écoute des envois de chasse et d'attaque (navigation et requêtes), avec le corps", ecouteurs.length === 2
    && chasse.filtre.urls.join() === "https://*.fourmizzz.fr/AcquerirTerrain.php*" && attaque.filtre.urls.join() === "https://*.fourmizzz.fr/ennemie.php*"
    && ecouteurs.every((e) => e.filtre.types.includes("main_frame") && e.filtre.types.includes("xmlhttprequest") && e.options.join() === "requestBody"), JSON.stringify(ecouteurs.map((e) => e.filtre)));
const T0 = Date.now();
// corps tel que le jeu ou un outil tiers l'envoie (champs cachés du jeu + surface + unités + bouton)
const corpsChasse = {t : ["jeton"], AcquerirTerrain : ["25000"], unite1 : ["12000"], unite2 : ["0"], unite3 : ["0"], unite6 : ["0"], unite7 : ["300"], unite14 : ["0"], ChoixArmee : ["Chasser"]};
chasse.f({method : "POST", tabId : 7, url : "https://s4.fourmizzz.fr/AcquerirTerrain.php", timeStamp : T0, requestBody : {formData : corpsChasse}});
// attaque par le formulaire du jeu : la page change aussitôt (main_frame)
const corpsAttaque = {lieu : ["1"], unite1 : ["1 590"], unite2 : ["305"], t : ["x"], pseudoCible : ["Alice"], ChoixArmee : ["Attaquer Alice !"]};
attaque.f({method : "POST", tabId : 7, url : "https://s5.fourmizzz.fr/ennemie.php?Attaquer=12&lieu=1", timeStamp : T0 + 1, requestBody : {formData : corpsAttaque}});
// ignorés : lecture (GET), sans unités, corps illisible, chasse sans surface, attaque sans cible
chasse.f({method : "GET", url : "https://s4.fourmizzz.fr/AcquerirTerrain.php"});
chasse.f({method : "POST", url : "https://s4.fourmizzz.fr/AcquerirTerrain.php", timeStamp : T0, requestBody : {formData : {AcquerirTerrain : ["5"]}}});
chasse.f({method : "POST", url : "https://s4.fourmizzz.fr/AcquerirTerrain.php", timeStamp : T0, requestBody : {raw : [{}]}});
chasse.f({method : "POST", url : "https://s4.fourmizzz.fr/AcquerirTerrain.php", timeStamp : T0, requestBody : {formData : {unite1 : ["5"]}}});
attaque.f({method : "POST", url : "https://s4.fourmizzz.fr/ennemie.php", timeStamp : T0, requestBody : {formData : {unite1 : ["5"]}}});
await pause(20);
const notes = stockage.allianzzz_envois || [];
verifier("envois notés : serveur, moment, unités, surface, cible, lieu", notes.length === 2
    && notes[0].type === "chasse" && notes[0].hote === "s4.fourmizzz.fr" && notes[0].terrain === "25000" && notes[0].unites[7] === "300" && notes[0].lancee === T0
    && notes[1].type === "attaque" && notes[1].hote === "s5.fourmizzz.fr" && notes[1].cible === "Alice" && notes[1].lieu === "1" && notes[1].unites[2] === "305", JSON.stringify(notes));
// deux envois simultanés : aucun ne s'efface
chasse.f({method : "POST", url : "https://s4.fourmizzz.fr/AcquerirTerrain.php", timeStamp : T0 + 2, requestBody : {formData : corpsChasse}});
chasse.f({method : "POST", url : "https://s4.fourmizzz.fr/AcquerirTerrain.php", timeStamp : T0 + 3, requestBody : {formData : corpsChasse}});
await pause(20);
verifier("deux envois rapprochés : les deux sont notés", (stockage.allianzzz_envois || []).length === 4);
stockage.allianzzz_envois = notes;

/* ---------- 2. page : envois repris, une seule fois, liés aux lignes du jeu ---------- */
const page = (url) => {
    const dom = new JSDOM(`<!DOCTYPE html><body></body>`, {runScripts : "outside-only", url});
    const w = dom.window, ctx = dom.getInternalVMContext();
    w.moment = require("moment"); w.numeral = require("numeral");
    w.jQuery = w.$ = require("jquery")(w);
    if(!w.numeral.locales.fr) vm.runInContext(fs.readFileSync(path.join(repo, "js/lib/numeral-locale-fr.js"), "utf8"), ctx);
    w.numeral.locale("fr");
    const auditeurs = [];
    w.chrome = {runtime : {getURL : (p) => p, getManifest : () => ({version : "0"})}};
    require("./outils/faux_chrome_storage")(w);
    w.chrome.storage.onChanged = {addListener : (f) => auditeurs.push(f)};
    w.localStorage.setItem("chrome:allianzzz_envois", JSON.stringify(notes));
    for(const f of ["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Jeu.js", "js/donnees/couts.js", "js/modele/Armee.js", "js/service/RequeteJeu.js", "js/service/TroupesDehors.js"]){
        let src = fs.readFileSync(path.join(repo, f), "utf8");
        src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
        vm.runInContext(src, ctx, {filename : f});
    }
    w.RequeteJeu.DELAI_MINIMAL = 0;
    return {w, TD : w.TroupesDehors, auditeurs};
};
const P4 = page("https://s4.fourmizzz.fr/Ressources.php");
P4.TD.surveiller();
await pause(20);
const liste = P4.TD.charger();
verifier("s4 : seule la chasse de ce serveur est reprise, unités dans l'ordre d'Armee.unite (unite7 = Artilleuse)", liste.length === 1 && liste[0].type === "chasse" && !liste[0].id
    && liste[0].unite[0] === 12000 && liste[0].unite[7] === 300 && liste[0].terrain === 25000 && liste[0].lancee === T0, JSON.stringify(liste));
verifier("la page suit les envois notés pendant qu'elle est ouverte", P4.auditeurs.length === 1);
await P4.TD.reprendreEnvois();
verifier("un envoi déjà repris ne l'est pas deux fois", P4.TD.charger().length === 1);
// le formulaire de la page a vu le même envoi : un seul enregistrement
P4.TD.enregistrerChasse(liste[0].unite, 25000);
verifier("le même envoi vu par la page et par le service : gardé une fois", P4.TD.charger().length === 1);
const instant = Date.now() + 5;
P4.TD.synchroniserChasses([{id : 900, retour : instant + 3600000, terrain : 25000}], instant);
const s = P4.TD.sorties();
verifier("la chasse du jeu reçoit la composition", s.length === 1 && s[0].id === 900 && s[0].unite[0] === 12000 && P4.TD.total("chasse")[7] === 300, JSON.stringify(s));
const P5 = page("https://s5.fourmizzz.fr/Armee.php");
await P5.TD.reprendreEnvois();
P5.TD.synchroniserAttaques([{id : 77, retour : Date.now() + 9e6, renfort : false, cible : "Alice(GDD)"}, {id : 78, retour : Date.now() + 9e6, renfort : false, cible : "Bob"}], Date.now() + 5);
const a = P5.TD.sorties().filter((x) => x.type === "attaque");
verifier("s5 : l'attaque reprise est liée à sa ligne (cible « Alice(GDD) » : alliance mise à part), l'autre reste inconnue", a.length === 2 && a.find((x) => x.id === 78).unite === null
    && a.find((x) => x.id === 77).unite[0] === 1590 && a.find((x) => x.id === 77).unite[1] === 305 && a.find((x) => x.id === 77).lieu === 1, JSON.stringify(a));
verifier("formulaire de la page inchangé : uniteFormulaire lit toujours les champs", JSON.stringify(P4.TD.uniteFormulaire(P4.w.$(`<form><input name="unite1" value="1 000"><input name="unite13" value="7"></form>`))) === JSON.stringify([1000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0]));

/* ---------- 3. plusieurs chasses identiques lancées par un outil : autant de sorties ---------- */
const T1 = Date.now();
const trois = [0, 1, 2].map((i) => ({type : "chasse", hote : "s4.fourmizzz.fr", lancee : T1 + i, terrain : "25000", unites : {1 : "12000"}}));
const P4b = page("https://s4.fourmizzz.fr/Ressources.php");
P4b.w.localStorage.setItem("chrome:allianzzz_envois", JSON.stringify(trois));
await P4b.TD.reprendreEnvois();
verifier("3 chasses identiques relevées par le service : 3 sorties", P4b.TD.charger().length === 3, JSON.stringify(P4b.TD.charger()));
const unite = P4b.TD.charger()[0].unite;
P4b.TD.enregistrerChasse(unite, 25000);
P4b.TD.enregistrerChasse(unite, 25000);
verifier("2 de ces chasses vues aussi par le formulaire : toujours 3 sorties", P4b.TD.charger().length === 3, JSON.stringify(P4b.TD.charger()));
P4b.TD.enregistrerChasse(unite, 25000);
P4b.TD.enregistrerChasse(unite, 25000);
verifier("une 4e chasse identique lancée depuis la page : 4 sorties", P4b.TD.charger().length === 4, JSON.stringify(P4b.TD.charger().length));

// un second onglet qui n'a pas vu la marque (lue avant qu'elle ne soit écrite) ne reprend rien une seconde fois
P4b.w.localStorage.removeItem("allianzzz_envoisRepris");
await P4b.TD.reprendreEnvois();
verifier("marque de reprise perdue (autre onglet) : les envois déjà repris ne sont pas recopiés", P4b.TD.charger().length === 4, JSON.stringify(P4b.TD.charger().length));
const Tp = Date.now() + 50, P4d = page("https://s4.fourmizzz.fr/Ressources.php");
P4d.w.localStorage.setItem("chrome:allianzzz_envois", "[]");
P4d.TD.enregistrerChasse(unite, 40000);
P4d.w.localStorage.setItem("chrome:allianzzz_envois", JSON.stringify([{type : "chasse", hote : "s4.fourmizzz.fr", lancee : Tp, terrain : "40000", unites : {1 : "12000"}}]));
await P4d.TD.reprendreEnvois();
P4d.w.localStorage.removeItem("allianzzz_envoisRepris");
await P4d.TD.reprendreEnvois();
verifier("envoi absorbé par celui de la page, puis revu par un autre onglet : une seule sortie", P4d.TD.charger().length === 1, JSON.stringify(P4d.TD.charger()));

// formulaire de chasse hors Compte+ : un second clic pendant la relecture de la page Armée n'envoie rien en plus
{
    const P = page("https://s4.fourmizzz.fr/Ressources.php"), $ = P.w.$;
    $(P.w.document.body).append("<form action='AcquerirTerrain.php'><input id='AcquerirTerrain' name='AcquerirTerrain' value='100'><button type='submit'>Lancer</button></form>");
    let finirLecture;
    $.ajax = () => new Promise((r) => { finirLecture = r; });
    const form = P.w.document.querySelector("form");
    let envoyes = 0, bloques = 0;
    form.requestSubmit = () => { envoyes++; };
    P.TD.suivreFormulaires();
    const soumettre = () => { const ev = new P.w.Event("submit", {bubbles : true, cancelable : true}); form.dispatchEvent(ev); if(ev.defaultPrevented) bloques++; else envoyes++; };
    soumettre();
    soumettre();
    await pause(20);
    finirLecture("<html><body><table class='simulateur'></table></body></html>");
    await pause(20);
    verifier("chasse hors Compte+ : second clic pendant la relecture retenu, un seul envoi", bloques === 2 && envoyes === 1, JSON.stringify({bloques, envoyes}));
}

/* ---------- 4. page du jeu illisible (session expirée) : rien n'est lu ni effacé ---------- */
const P4c = page("https://s4.fourmizzz.fr/Reine.php");
P4c.TD.sauvegarder([{type : "chasse", id : 5, unite : unite, lancee : Date.now() - 6e5, retour : Date.now() + 3.6e6, vu : Date.now() - 6e5, terrain : 25000}]);
P4c.w.$.ajax = async () => "<html><body><form action='connexion.php'><input name='pseudo'></form></body></html>";
const compte = await P4c.TD.compter(true);
verifier("page de connexion à la place d'Armee.php et de Ressources.php : sortie gardée, armée non lue", P4c.TD.charger().some((t) => t.id === 5)
    && compte && compte.garnison === null, JSON.stringify({registre : P4c.TD.charger(), garnison : compte && compte.garnison}));

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);
})();

// Tests : chasses envoyées en arrière-plan par un lanceur tiers (background.js + TroupesDehors.surveiller).
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || require("path").join(__dirname, ".."));
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };

/* ---------- 1. service worker : requête observée -> message à l'onglet ---------- */
const envoyes = [];
let ecouteur = null, filtre = null, options = null;
const chromeSw = {
    webRequest : {onBeforeRequest : {addListener : (f, fl, op) => { ecouteur = f; filtre = fl; options = op; }}},
    tabs : {sendMessage : (tabId, message, opts) => { envoyes.push({tabId, message, opts}); return Promise.resolve(); }}
};
vm.runInNewContext(fs.readFileSync(path.join(repo, "js/background.js"), "utf8"), {chrome : chromeSw});
verifier("écoute de AcquerirTerrain.php seulement, requêtes en arrière-plan, avec le corps", filtre && filtre.urls.join() == "https://*.fourmizzz.fr/AcquerirTerrain.php*" && filtre.types.join() == "xmlhttprequest" && options.join() == "requestBody");
// corps tel qu'un lanceur tiers l'envoie (URLSearchParams, champs cachés du jeu + surface + unités + bouton)
const corps = {t : ["jeton"], AcquerirTerrain : ["25000"], unite1 : ["12000"], unite2 : ["0"], unite3 : ["0"], unite6 : ["0"], unite7 : ["300"], unite14 : ["0"], ChoixArmee : ["Chasser"]};
ecouteur({method : "POST", tabId : 7, frameId : 0, requestBody : {formData : corps}});
verifier("POST d'une chasse : surface et unités transmises à l'onglet", envoyes.length == 1 && envoyes[0].tabId == 7 && envoyes[0].opts.frameId == 0 && envoyes[0].message.type == "o_chasseEnvoyee"
    && envoyes[0].message.terrain == "25000" && JSON.stringify(envoyes[0].message.unites) == JSON.stringify({1 : "12000", 2 : "0", 3 : "0", 6 : "0", 7 : "300", 14 : "0"}), JSON.stringify(envoyes));
ecouteur({method : "GET", tabId : 7, frameId : 0});
ecouteur({method : "POST", tabId : -1, frameId : 0, requestBody : {formData : corps}});
ecouteur({method : "POST", tabId : 7, frameId : 0, requestBody : {formData : {unite1 : ["5"]}}});
ecouteur({method : "POST", tabId : 7, frameId : 0, requestBody : {raw : [{}]}});
verifier("ignorés : lecture du formulaire (GET), hors onglet, sans surface, corps illisible", envoyes.length == 1);

/* ---------- 2. page : message reçu -> envoi mémorisé, lié à la ligne du jeu ---------- */
const dom = new JSDOM(`<!DOCTYPE html><body></body>`, {runScripts : "outside-only", url : "https://s4.fourmizzz.fr/Ressources.php"});
const w = dom.window, ctx = dom.getInternalVMContext();
w.moment = require("moment"); w.numeral = require("numeral");
w.jQuery = w.$ = require("jquery")(w);
if(!w.numeral.locales.fr) vm.runInContext(fs.readFileSync(path.join(repo, "js/lib/numeral-locale-fr.js"), "utf8"), ctx);
w.numeral.locale("fr");
const recepteurs = [];
w.chrome = {runtime : {getURL : (p) => p, getManifest : () => ({version : "0"}), onMessage : {addListener : (f) => recepteurs.push(f)}}};
require("./outils/faux_chrome_storage")(w);
for(const f of ["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Jeu.js", "js/donnees/couts.js", "js/modele/Armee.js", "js/service/TroupesDehors.js"]){
    let src = fs.readFileSync(path.join(repo, f), "utf8");
    src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
    vm.runInContext(src, ctx, {filename : f});
}
const TD = w.TroupesDehors;
TD.surveiller();
verifier("la page écoute les messages du service worker", recepteurs.length == 1);
recepteurs[0]({type : "autre"});
recepteurs[0](envoyes[0].message);
const liste = TD.charger();
verifier("envoi mémorisé : unités dans l'ordre d'Armee.unite (unite7 = Artilleuse), surface", liste.length == 1 && liste[0].type == "chasse" && !liste[0].id
    && liste[0].unite[0] == 12000 && liste[0].unite[7] == 300 && liste[0].unite.reduce((a, b) => a + b) == 12300 && liste[0].terrain == 25000, JSON.stringify(liste));
const instant = Date.now() + 5;
TD.synchroniserChasses([{id : 900, retour : instant + 3600000, terrain : 25000}], instant);
const s = TD.sorties();
verifier("après rechargement : la chasse du jeu reçoit la composition", s.length == 1 && s[0].id == 900 && s[0].unite && s[0].unite[0] == 12000 && TD.total("chasse")[7] == 300, JSON.stringify(s));
verifier("formulaire de la page inchangé : uniteFormulaire lit toujours les champs", JSON.stringify(TD.uniteFormulaire(w.$(`<form><input name="unite1" value="1 000"><input name="unite13" value="7"></form>`))) == JSON.stringify([1000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0]));

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);

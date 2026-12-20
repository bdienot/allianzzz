// Tests : bouton « Sonder » de la page d'attaque (PageAttaquer) sur une vraie page du jeu : rien n'est envoyé sans
// nombre réglé ni sans confirmation du joueur ; heure de retour inconnue si les coordonnées de la cible manquent.
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || path.join(__dirname, "..")), PAGE = path.join(__dirname, "donnees", "jeu", "ennemie.php_Attaquer_845_lieu_1.html");
if(!fs.existsSync(PAGE)){ console.log("SAUTÉ : données réelles absentes (" + PAGE + ")"); process.exit(0); }
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };

function contexte(sonde)
{
    const dom = new JSDOM(fs.readFileSync(PAGE, "utf8"), {runScripts : "outside-only", url : "https://s4.fourmizzz.fr/ennemie.php?Attaquer=845&lieu=1"});
    const w = dom.window, ctx = dom.getInternalVMContext();
    w.moment = require("moment"); w.numeral = require("numeral");
    w.jQuery = w.$ = require("jquery")(w);
    w.chrome = {runtime : {getURL : (p) => "chrome-extension://x/" + p, getManifest : () => ({version : "0"})}};
    w.Toast = {afficher : (o) => (w.toasts = w.toasts || []).push(o.text)};
    w.Infobulle = {attacher : (e) => e};
    for(const f of ["js/donnees/constantes.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Jeu.js", "js/page/Attaquer.js"]){
        let src = fs.readFileSync(path.join(repo, f), "utf8");
        src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
        vm.runInContext(src, ctx, {filename : f});
    }
    w.monProfil = {parametre : {uniteSonde : {valeur : sonde}}, getTempsParcours2 : () => 3600};
    w.TOAST_WARNING = {};
    // envoi du formulaire du jeu : compté, jamais fait
    w.envois = 0;
    w.$("input[name='ChoixArmee']").on("click", (e) => { w.envois++; e.preventDefault(); });
    return w;
}
const valeurs = (w) => w.$("input[id^='unite']").filter((i, e) => /^unite\d+$/.test(e.id)).map((i, e) => w.$(e).val()).get();

/* ---------- 1. nombre non réglé (0 par défaut) : rien n'est envoyé ---------- */
let w = contexte(0);
w.PageAttaquer.prototype.ajouterOption.call({_cible : {x : 10, y : 20}});
const avant = valeurs(w).join("|");
w.confirm = () => { throw new Error("pas de confirmation attendue"); };
w.$("#o_sonder").click();
verifier("sonde non réglée : rien d'envoyé, formulaire intact, message", w.envois === 0 && valeurs(w).join("|") === avant && /réglez le nombre/i.test((w.toasts || [])[0]), JSON.stringify(w.toasts));
verifier("sonde non réglée : l'infobulle l'indique", /Réglez d'abord/.test(w.$("#o_sonder").attr("title")));

/* ---------- 2. confirmation refusée : rien n'est envoyé ---------- */
w = contexte(5);
w.PageAttaquer.prototype.ajouterOption.call({_cible : {x : 10, y : 20}});
let question = "";
w.confirm = (texte) => { question = texte; return false; };
w.$("#o_sonder").click();
verifier("confirmation : unité, nombre, cible et lieu annoncés", /sonde de 5 Jeune Soldate Naine sur lareine \(Loge Impériale\)/.test(question) && /part dès que vous confirmez/.test(question), JSON.stringify(question));
verifier("confirmation refusée : rien d'envoyé, formulaire intact", w.envois === 0 && valeurs(w)[0] === "122 865 062");

/* ---------- 3. confirmation acceptée : formulaire rempli, envoyé une fois ---------- */
w.confirm = () => true;
w.$("#o_sonder").click();
const v = valeurs(w);
verifier("confirmation acceptée : 5 unités de la première espèce, 0 ailleurs, Loge Impériale, un seul envoi", w.envois === 1 && v[0] === "5" && v.slice(1).every((x) => x === "0") && w.$("#lieu").val() === "3" && w.$("#o_sonder").prop("disabled"), JSON.stringify({envois : w.envois, v, lieu : w.$("#lieu").val()}));
verifier("préférence illisible : 0", (w.monProfil.parametre.uniteSonde.valeur = "abc", w.PageAttaquer.nombreSonde() === 0) && w.PageAttaquer.preparerSonde() === null);

/* ---------- 4. heure de retour ---------- */
w = contexte(5);
w.PageAttaquer.prototype.ajouterOption.call({_cible : {x : -1, y : -1}});
verifier("coordonnées de la cible inconnues : heure de retour inconnue (pas une heure fausse)", w.$("#o_retourInconnu").length === 1 && !w.$("#o_retourArmee").length);
w = contexte(5);
w.PageAttaquer.prototype.ajouterOption.call({_cible : {x : 10, y : 20}});
verifier("coordonnées connues : heure de retour affichée", w.$("#o_retourArmee").length === 1 && !w.$("#o_retourInconnu").length);
clearInterval(w.Temps._intervalleComptes);

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(0);

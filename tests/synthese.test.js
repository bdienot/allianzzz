// Tests : chiffres de la synthèse de la fourmilière (SyntheseFourmiliere) sur la vraie page fourmiliere.php (s4,
// scratchpad/jeu) : capacité des entrepôts, remplissage, production, solde et délai avant entrepôt plein.
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || require("path").join(__dirname, "..")), JEU = path.join(__dirname, "donnees", "jeu");
if(!require("fs").existsSync(JEU)){ console.log("SAUTÉ : données réelles absentes (" + JEU + ")"); process.exit(0); }
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };

function contexte(html)
{
    const dom = new JSDOM(html, {runScripts : "outside-only", url : "https://s4.fourmizzz.fr/fourmiliere.php"});
    const w = dom.window, ctx = dom.getInternalVMContext();
    w.moment = require("moment"); w.numeral = require("numeral"); w.jQuery = w.$ = require("jquery")(w);
    if(!w.numeral.locales.fr) vm.runInContext(fs.readFileSync(path.join(repo, "js/lib/numeral-locale-fr.js"), "utf8"), ctx);
    w.numeral.locale("fr");
    w.chrome = {runtime : {getURL : (p) => p, getManifest : () => ({version : "0"})}};
    for(const f of ["js/donnees/constantes.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Jeu.js", "js/donnees/couts.js", "js/service/Production.js", "js/service/SyntheseFourmiliere.js"]){
        let src = fs.readFileSync(path.join(repo, f), "utf8");
        src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
        vm.runInContext(src, ctx, {filename : f});
    }
    return w;
}
// niveaux réels du compte de la page (construction.php : entrepôt de nourriture 31, de matériaux 32)
const niveaux = new Array(13).fill(0);
const w = contexte(fs.readFileSync(path.join(JEU, "fourmiliere.php.html"), "utf8"));
niveaux[w.CONSTR.ENTREPOT_NOURRITURE] = 31; niveaux[w.CONSTR.ENTREPOT_MATERIAUX] = 32;
w.monProfil = {niveauConstruction : niveaux, niveauRecherche : new Array(10).fill(0)};
const s = new w.SyntheseFourmiliere();
s.analyserProductionLocale();
const b = s.bilanRessources(), n = b.nourriture, m = b.materiaux;

/* ---------- capacité et remplissage ---------- */
verifier("capacité = « Capacité actuelle » de construction.php (31 : 2 576 980 378 100 ; 32 : 5 153 960 755 700)", n.capacite === 2576980378100 && m.capacite === 5153960755700, [n.capacite, m.capacite].join());
verifier("ancienne déduction stock / jauge arrondie (4 %) : 8 % d'erreur sur les matériaux", Math.round(189627929298 / 0.04) === 4740698232450 && Math.abs(4740698232450 / m.capacite - 1) > 0.07);
verifier("remplissage = stock / capacité (matériaux 3,68 %, pas les 4 % arrondis de la jauge)", Math.abs(m.pourcentage - 189627929298 / 5153960755700 * 100) < 1e-9 && n.pourcentage === 100, [n.pourcentage, m.pourcentage].join());
verifier("stocks lus dans l'entête", n.stock === 2576980378100 && m.stock === 189627929298, [n.stock, m.stock].join());

/* ---------- infobulle : lignes lues par libellé ---------- */
verifier("infobulle : terrain 0 / 1 113 506 160, champignon 41 152 053 243, armée 531 938 278", n.terrain === 0 && m.terrain === 1113506160 && b.champignonniere === 41152053243 && b.consommation === 531938278,
    JSON.stringify([n.terrain, m.terrain, b.champignonniere, b.consommation]));
verifier("solde = « Total par Jour » du jeu (+40 620 114 965 / +1 113 506 160) = production − armée", n.solde === 40620114965 && m.solde === 1113506160 && n.solde === n.production - b.consommation + n.autres, [n.solde, m.solde].join());
verifier("entrepôt de nourriture plein : délai 0 ; matériaux : (capacité − stock) / solde", n.joursAvantPlein === 0 && Math.abs(m.joursAvantPlein - (5153960755700 - 189627929298) / 1113506160) < 1e-9, [n.joursAvantPlein, m.joursAvantPlein].join());

/* ---------- délai avant plein : cas limites ---------- */
const J = w.SyntheseFourmiliere.joursAvantPlein;
verifier("délai : plein, jamais (solde nul ou négatif), inconnu, au solde net", J(100, 100, 5) === 0 && J(10, 100, 0) === Infinity && J(10, 100, -3) === Infinity && J(10, 100, null) === null && J(10, 100, 45) === 2);

/* ---------- lignes inconnues de l'infobulle (tribut…) : comptées à part, le solde reste celui du jeu ---------- */
const bulle = fs.readFileSync(path.join(JEU, "fourmiliere.php.html"), "utf8").replace("<tr><td>Armée</td>", "<tr><td>Tribut</td><td style='padding:0px 20px;' >-1 000</td><td>-500</td></tr><tr><td>Armée</td>");
const w2 = contexte(bulle);
w2.monProfil = w.monProfil;
const s2 = new w2.SyntheseFourmiliere();
s2.analyserProductionLocale();
const b2 = s2.bilanRessources();
verifier("ligne inconnue : « autres » −1 000 / −500, champignon et armée inchangés", b2.nourriture.autres === -1000 && b2.materiaux.autres === -500 && b2.champignonniere === 41152053243 && b2.consommation === 531938278, JSON.stringify([b2.nourriture.autres, b2.materiaux.autres]));

/* ---------- niveau inconnu : repli sur la jauge (approximatif) ---------- */
w.monProfil = {niveauConstruction : [], niveauRecherche : []};
verifier("niveau inconnu : capacité déduite de la jauge", s.capaciteMateriaux() === Math.round(189627929298 / 0.04));

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);

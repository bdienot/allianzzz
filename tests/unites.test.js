// Tests : reconnaissance des unités quelle que soit l'orthographe du jeu (indiceNomUnite, Armee, Combat),
// Les vraies pages, si présentes, sont lues aussi.
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || path.join(__dirname, "..")), JEU = path.join(__dirname, "donnees", "jeu");
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };

function contexte(html = "<!DOCTYPE html><body></body>")
{
    const dom = new JSDOM(html, {runScripts : "outside-only"}), w = dom.window, ctx = dom.getInternalVMContext();
    w.numeral = require("numeral");
    w.chrome = {runtime : {getURL : (p) => "chrome-extension://x/" + p, getManifest : () => ({version : "0"})}};
    w.jQuery = w.$ = require("jquery")(w);
    for(const f of ["js/donnees/constantes.js", "js/commun/Texte.js", "js/commun/Dom.js", "js/modele/Armee.js", "js/modele/Combat.js"]){
        let src = fs.readFileSync(path.join(repo, f), "utf8");
        src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
        vm.runInContext(src, ctx, {filename : f});
    }
    return w;
}

/* ---------- 1. libellés d'unités ---------- */
const w = contexte();
const variantes = {
    "Naine d’Élite" : 3, "Naine d'Elite" : 3, "naine d’élite" : 3, "Naines d’Élite" : 3,
    "Soldates d'Elites" : 10, "Soldate d’Élite" : 10, "Tank d’Élite" : 12, "Tanks d'élites" : 12, "Tueuse d’Élite" : 14,
    "Jeunes Soldates Naines" : 1, "Jeune Soldate Naine" : 1, "  Soldate  " : 5, "Ouvrières" : 0, "Tank" : 11, "Inconnue" : -1, "" : -1
};
const fautes = Object.entries(variantes).filter(([libelle, attendu]) => w.indiceNomUnite(libelle) !== attendu).map(([l]) => `${l} → ${w.indiceNomUnite(l)}`);
verifier("indiceNomUnite : accents, apostrophes, casse et pluriel ignorés", !fautes.length, fautes.join(" ; "));
// abréviations des Tueuses : « T » et « TE », comme le jeu (page Armee.php) ; « tu » et « tue » toujours acceptés à la saisie
verifier("abréviations des Tueuses comme le jeu : T et TE", w.NOM_RAC_UNITE[13] === "T" && w.NOM_RAC_UNITE[14] === "TE", w.NOM_RAC_UNITE.slice(13).join());
const saisie = (texte) => { const a = new w.Armee(); a.parseArmee(texte); return a.unite; };
const tueuses = saisie("1 000 T, 500 TE"), anciennes = saisie("10 tu 20 tue"), tera = saisie("2t JSN");
verifier("saisie : « 1 000 T, 500 TE » et « 10 tu 20 tue » lus comme des Tueuses ; « 2t » reste 2 téra",
    tueuses[12] === 1000 && tueuses[13] === 500 && anciennes[12] === 10 && anciennes[13] === 20 && tera[0] === 2e12,
    JSON.stringify({tueuses, anciennes, tera}));
verifier("indiceNomUnite : chaque nom de NOM_UNITE et NOM_UNITES retrouve son numéro", w.NOM_UNITE.every((n, i) => w.indiceNomUnite(n) === i && w.indiceNomUnite(w.NOM_UNITES[i]) === i));

const armee = new w.Armee({unite : {"Jeune Soldate Naine" : 5, "Tank d’Élite" : 7, "Soldate d'Elite" : 3, "Inconnue" : 9}});
verifier("Armee : clés au libellé du jeu, élites comprises", armee.unite[0] === 5 && armee.unite[11] === 7 && armee.unite[9] === 3 && armee.getSommeUnite() === 15, JSON.stringify(armee.unite));

const avant = new w.Armee(); avant.unite = [100, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const xp = w.Combat.ajouterXP("Rapport - 10 Jeunes Soldates Naines sont devenues Soldates Naines - 4 Jeunes Soldates sont devenues Soldates - 2 Licornes sont devenues fées", avant);
verifier("Combat.ajouterXP : passages lus au pluriel, libellé inconnu ignoré", xp.unite[0] === 90 && xp.unite[1] === 10 && xp.unite[3] === 46 && xp.unite[4] === 4 && xp.unite.every((n) => Number.isFinite(n)), JSON.stringify(xp.unite));
const avantXP = new w.Armee(); avantXP.unite = new Array(14).fill(0); avantXP.unite[0] = 5000;
const xp2 = w.Combat.ajouterXP("Rapport - 1\u00a0590 Jeunes Soldates Naines sont devenues Soldates Naines - 2\u202f000 Jeunes Soldates Naines sont devenues Soldates Naines", avantXP);
verifier("Combat.ajouterXP : nombres à espace insécable (1 590) lus en entier", xp2.unite[0] === 1410 && xp2.unite[1] === 3590, JSON.stringify(xp2.unite.slice(0, 3)));

/* ---------- 3. vraies pages du jeu ---------- */
if(!fs.existsSync(JEU)) console.log("SAUTÉ : vraies pages absentes (" + JEU + "), tests 3 non faits");
else{
    const lire = (nom) => fs.readFileSync(path.join(JEU, nom), "utf8");
    const pa = contexte(lire("Armee.php.html"));
    const libelles = pa.$(".simulateur tr[align=center]:lt(14)").map((i, tr) => pa.$(tr).find(".pas_sur_telephone").text()).get();
    verifier("Armee.php : les 14 libellés reconnus, élites comprises", libelles.length === 14 && libelles.every((l) => pa.indiceNomUnite(l) >= 1), libelles.filter((l) => pa.indiceNomUnite(l) < 1).join(" | "));
    const pr = contexte(lire("Reine.php.html"));
    const titres = pr.$("h2").map((i, h) => pr.$(h).text()).get().filter((t) => /lite/i.test(t));
    verifier("Reine.php : titres des élites reconnus", titres.length > 0 && titres.every((t) => pr.indiceNomUnite(t) > 0), titres.join(" | "));
}

console.log(`\n${ok} OK, ${ko} KO`);

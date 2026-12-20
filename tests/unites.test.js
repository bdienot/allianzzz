// Tests : reconnaissance des unités quelle que soit l'orthographe du jeu (indiceNomUnite, Armee, Combat),
// et coordonnées du profil d'un joueur (PageProfil.lireCoordonnees). Les vraies pages, si présentes, sont lues aussi.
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
    for(const f of ["js/donnees/constantes.js", "js/commun/Texte.js", "js/commun/Dom.js", "js/modele/Armee.js", "js/modele/Combat.js", "js/page/Profil.js"]){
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
verifier("indiceNomUnite : chaque nom de NOM_UNITE et NOM_UNITES retrouve son numéro", w.NOM_UNITE.every((n, i) => w.indiceNomUnite(n) === i && w.indiceNomUnite(w.NOM_UNITES[i]) === i));

const armee = new w.Armee({unite : {"Jeune Soldate Naine" : 5, "Tank d’Élite" : 7, "Soldate d'Elite" : 3, "Inconnue" : 9}});
verifier("Armee : clés au libellé du jeu, élites comprises", armee.unite[0] === 5 && armee.unite[11] === 7 && armee.unite[9] === 3 && armee.getSommeUnite() === 15, JSON.stringify(armee.unite));

const avant = new w.Armee(); avant.unite = [100, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const xp = w.Combat.ajouterXP("Rapport - 10 Jeunes Soldates Naines sont devenues Soldates Naines - 4 Jeunes Soldates sont devenues Soldates - 2 Licornes sont devenues fées", avant);
verifier("Combat.ajouterXP : passages lus au pluriel, libellé inconnu ignoré", xp.unite[0] === 90 && xp.unite[1] === 10 && xp.unite[3] === 46 && xp.unite[4] === 4 && xp.unite.every((n) => Number.isFinite(n)), JSON.stringify(xp.unite));

/* ---------- 2. coordonnées du profil ---------- */
const lien = (html) => w.PageProfil.lireCoordonnees(w.$(`<div>${html}</div>`));
verifier("profil : coordonnées lues dans carte.php", JSON.stringify(lien("<a href='carte.php?x=37&y=42'>x=37 et y=42</a>")) === '{"x":37,"y":42}');
verifier("profil : ancien lien carte2.php accepté", JSON.stringify(lien("<a href='carte2.php?x=3&y=0'>ici</a>")) === '{"x":3,"y":0}');
verifier("profil : à défaut, le texte du lien", JSON.stringify(lien("<a href='carte.php?jt=1'>x=5 et y=6</a>")) === '{"x":5,"y":6}');
verifier("profil : pas de lien, pas de coordonnées", lien("<a href='Membre.php'>x</a>") === null);

/* ---------- 3. vraies pages du jeu ---------- */
if(!fs.existsSync(JEU)) console.log("SAUTÉ : vraies pages absentes (" + JEU + "), tests 3 non faits");
else{
    const lire = (nom) => fs.readFileSync(path.join(JEU, nom), "utf8");
    const pa = contexte(lire("Armee.php.html"));
    const libelles = pa.$(".simulateur tr[align=center]:lt(14)").map((i, tr) => pa.$(tr).find(".pas_sur_telephone").text()).get();
    verifier("Armee.php : les 14 libellés reconnus, élites comprises", libelles.length === 14 && libelles.every((l) => pa.indiceNomUnite(l) >= 1), libelles.filter((l) => pa.indiceNomUnite(l) < 1).join(" | "));
    const lue = new pa.Armee().chargeData(lire("Armee.php.html"));
    // total attendu : somme de toutes les cellules chiffrées des 14 lignes, élites comprises
    let attendu = 0;
    pa.$(".simulateur tr[align='center']:lt(14)").each((i, tr) => pa.$(tr).find("td span").each((j, s) => { attendu += parseInt(pa.$(s).text().replace(/[^0-9]/g, "")) || 0; }));
    verifier("Armee.chargeData : toutes les unités comptées", lue.getSommeUnite() === attendu && attendu > 0 && lue.unite.length === 14, `${lue.getSommeUnite()} ≠ ${attendu}`);
    const pr = contexte(lire("Reine.php.html"));
    const titres = pr.$("h2").map((i, h) => pr.$(h).text()).get().filter((t) => /lite/i.test(t));
    verifier("Reine.php : titres des élites reconnus", titres.length > 0 && titres.every((t) => pr.indiceNomUnite(t) > 0), titres.join(" | "));
    for(const nom of fs.readdirSync(JEU).filter((f) => f.startsWith("Membre.php"))){
        const pm = contexte(lire(nom)), c = pm.PageProfil.lireCoordonnees(pm.$(".boite_membre")), texte = pm.$(".boite_membre a[href*='carte']").first().text();
        verifier(`${nom} : coordonnées lues`, c && texte === `x=${c.x} et y=${c.y}`, JSON.stringify(c) + " / " + texte);
    }
}

console.log(`\n${ok} OK, ${ko} KO`);

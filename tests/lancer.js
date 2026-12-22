/*
 * tests/lancer.js
 * Lance tous les tests (tests/*.test.js) et les vérifications statiques du projet, puis affiche un bilan.
 * Usage : npm test          (depuis tests/)
 *         node lancer.js convois bandeau     (seulement les tests nommés)
 **********************************************************************/
const fs = require("fs"), path = require("path"), {spawnSync} = require("child_process");
const RACINE = path.join(__dirname, "..");
const lister = (dossier) => fs.readdirSync(dossier, {withFileTypes : true}).flatMap((e) => e.isDirectory() ? lister(path.join(dossier, e.name)) : [path.join(dossier, e.name)]);
const relatif = (fichier) => path.relative(RACINE, fichier).replace(/\\/g, "/");
let echecs = 0;
const sautes = [];
const ligne = (nom, resultat) => console.log(nom.padEnd(28) + resultat);

/* ---- tests ---- */
const voulus = process.argv.slice(2);
const tests = fs.readdirSync(__dirname).filter((f) => f.endsWith(".test.js") && (!voulus.length || voulus.includes(f.replace(".test.js", "")))).sort();
for(const test of tests){
    const r = spawnSync(process.execPath, [path.join(__dirname, test)], {encoding : "utf8", maxBuffer : 64 * 1024 * 1024});
    const sortie = (r.stdout || "") + (r.stderr || ""), lignes = sortie.split(/\r?\n/);
    const ok = lignes.filter((l) => /^OK\b/.test(l)).length, ko = lignes.filter((l) => /^KO\b/.test(l)).length;
    const saute = lignes.find((l) => l.startsWith("SAUTÉ"));
    const plante = r.status !== 0 || /^ERREUR/m.test(sortie) || (!ok && !ko && !saute);
    if(saute && !ok && !ko){
        ligne(test, saute);
        sautes.push(test);
    }
    else{
        ligne(test, `${ok} OK, ${ko} KO${plante ? " — ERREUR" : ""}`);
        if(ko || plante){
            echecs++;
            lignes.filter((l) => /^KO\b|Error|^ERREUR/.test(l)).slice(0, 8).forEach((l) => console.log("    " + l.slice(0, 300)));
        }
    }
}

/* ---- vérifications statiques (toute la suite seulement) ---- */
if(!voulus.length){
    const statique = (nom, fautifs) => {
        ligne(nom, fautifs.length ? "KO" : "OK");
        if(fautifs.length){ echecs++; fautifs.slice(0, 10).forEach((f) => console.log("    " + f)); }
    };
    const scripts = lister(path.join(RACINE, "js")).filter((f) => f.endsWith(".js")), propres = scripts.filter((f) => !relatif(f).startsWith("js/lib/"));
    statique("syntaxe des scripts", propres.filter((f) => spawnSync(process.execPath, ["--check", f]).status !== 0).map(relatif));
    const manifeste = JSON.parse(fs.readFileSync(path.join(RACINE, "manifest.json"), "utf8"));
    const declares = manifeste.content_scripts.flatMap((cs) => [...(cs.js || []), ...(cs.css || [])]).concat(manifeste.background ? [manifeste.background.service_worker] : []);
    statique("fichiers du manifeste", declares.filter((f) => !fs.existsSync(path.join(RACINE, f))));
    statique("scripts hors manifeste", scripts.map(relatif).filter((f) => !declares.includes(f)));
    // non-caractères Unicode : Chrome refuse de charger un script qui en contient
    const textes = [...propres, ...lister(path.join(RACINE, "css")).filter((f) => f.endsWith(".css"))];
    statique("encodage (non-caractères)", textes.filter((f) => /[\uFDD0-\uFDEF\uFFFE\uFFFF]/.test(fs.readFileSync(f, "utf8"))).map(relatif));
    statique("fins de ligne (LF)", textes.filter((f) => fs.readFileSync(f, "utf8").includes("\r")).map(relatif));
}

// un test sauté n'a rien vérifié : le bilan le dit au lieu d'annoncer « Tout passe » sans réserve
const reserve = sautes.length ? ` (${sautes.length} fichier(s) sauté(s), faute de tests/donnees : ${sautes.join(", ")})` : "";
console.log(echecs ? `\n${echecs} échec(s)${reserve}` : `\nTout passe${reserve}.`);
process.exit(echecs ? 1 : 0);

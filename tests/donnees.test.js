// Tests : données enregistrées (js/commun/Donnees.js) — préfixe unique, export et import.
const {JSDOM} = require("jsdom"), fs = require("fs"), path = require("path");
const repo = process.argv[2] || path.join(__dirname, "..");
const fauxChrome = require("./outils/faux_chrome_storage.js");
let ok = 0, ko = 0;
const verifier = (nom, cond, info) => { cond ? ok++ : ko++; console.log((cond ? "OK  " : "KO  ") + nom + (!cond && info !== undefined ? "\n   -> " + info : "")); };
const lire = (f) => fs.readFileSync(path.join(repo, f), "utf8");
const lister = (d) => fs.readdirSync(d, {withFileTypes : true}).flatMap((e) => e.isDirectory() ? lister(path.join(d, e.name)) : [path.join(d, e.name)]);
// fenêtre du jeu avec des données déjà présentes ; Donnees.js y est chargé comme dans l'extension
const fenetre = (serveur, preparer = () => {}) => {
    const w = fauxChrome(new JSDOM("<!DOCTYPE html><body></body>", {runScripts : "outside-only", url : `https://${serveur}.fourmizzz.fr/Reine.php`}).window);
    preparer(w);
    w.eval("var Texte = {neutraliser : (v) => JSON.parse(JSON.stringify(v).replace(/</g, '‹'))};\n" + lire("js/commun/Donnees.js") + "\nwindow.Donnees = Donnees;");
    return w;
};
const cles = (stockage) => Array.from({length : stockage.length}, (_, i) => stockage.key(i)).sort();
const ext = (w, cle) => JSON.parse(w.localStorage.getItem("chrome:" + cle));

(async () => {
    /* ---- préfixe unique ---- */
    const manifeste = JSON.parse(lire("manifest.json")), scripts = manifeste.content_scripts.flatMap((cs) => cs.js);
    const autres = lister(path.join(repo, "js")).filter((f) => f.endsWith(".js") && !f.includes(path.sep + "lib" + path.sep))
        .filter((f) => /(["'`])(?!allianzzz_)[a-z]+_[A-Za-z]+\1\s*[,)]/.test("") || /(localStorage|sessionStorage)\.(get|set|remove)Item\(\s*["'`](?!allianzzz_)/.test(fs.readFileSync(f, "utf8")));
    verifier("toutes les clés écrites en dur commencent par « allianzzz_ »", autres.length === 0, autres.map((f) => path.basename(f)).join());
    verifier("Donnees.js chargé avant tous les scripts de l'extension qui lisent le stockage",
        scripts.indexOf("js/commun/Donnees.js") > 0 && scripts.indexOf("js/commun/Donnees.js") < scripts.indexOf("js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Jeu.js"));

    /* ---- aucune reprise : l'extension repart de zéro ---- */
    const sortie = (id, extra = {}) => ({type : "chasse", id, lancee : 100 + id, ...extra});
    const w = fenetre("s4", (f) => {
        f.localStorage.setItem("autre_extension", "x");
        f.localStorage.setItem("allianzzz_convoisSection", "12");
    });
    verifier("chargement : le stockage du site n'est pas modifié", cles(w.localStorage).join() === "allianzzz_convoisSection,autre_extension");
    verifier("plus de reprise ni de suppression de données", w.Donnees.reprendre === undefined && w.Donnees.reprendreExtension === undefined && w.Donnees.supprimerAncienneBase === undefined);
    const w2 = fenetre("s4", (f) => {
        f.localStorage.setItem("chrome:allianzzz_historique_S4", JSON.stringify({m1 : {qte : 1}, m2 : {qte : 22}, m3 : {qte : 3}}));
        f.localStorage.setItem("chrome:allianzzz_armee_S4", JSON.stringify({journal : [sortie(1), sortie(2)], photos : {"2026-12-01" : {t : 1}}}));
        f.localStorage.setItem("chrome:allianzzz_historique_S5", JSON.stringify({s5 : {qte : 5}}));
    });

    /* ---- fusion ---- */
    const f1 = w2.Donnees.fusionner("armee_S4", {journal : [sortie(2, {terrain : 9}), sortie(3), {type : "attaque", rapport : 77}, {type : "attaque", rapport : 78}], photos : {"2026-12-01" : {t : 9}, "2026-12-02" : {t : 2}}},
        {journal : [sortie(1), sortie(2), {type : "attaque", rapport : 77, pertes : 1}], photos : {"2026-12-01" : {t : 1}}});
    verifier("armée : sorties et rapports déjà connus non doublés, photo du jour existante gardée",
        f1.valeur.journal.length === 5 && f1.valeur.journal[1].terrain === undefined && f1.valeur.photos["2026-12-01"].t === 1 && f1.valeur.photos["2026-12-02"].t === 2 && f1.ajouts === 3, JSON.stringify(f1));
    verifier("fusion : valeurs absentes ou mal formées tolérées", w2.Donnees.fusionner("armee_S4", null, undefined).valeur.journal.length === 0 && w2.Donnees.fusionner("historique_S4", "x", [1]).ajouts === 0);

    /* ---- export ---- */
    w2.localStorage.setItem("allianzzz_parametre", '{"couleur1":{"valeur":"#fff"}}');
    w2.localStorage.setItem("chrome:autre_cle", '"x"');
    const exporte = JSON.parse(JSON.stringify(await w2.Donnees.exporter()));
    verifier("export : format, version et date", exporte.format === "allianzzz-donnees" && exporte.version === 1 && !isNaN(Date.parse(exporte.date)));
    verifier("export : historiques de tous les serveurs, rien d'autre",
        Object.keys(exporte.historiques).sort().join() === "armee_S4,historique_S4,historique_S5" && exporte.historiques.historique_S5.s5.qte === 5, Object.keys(exporte.historiques).join());
    verifier("export : préférences du serveur courant", exporte.preferences.S4 === '{"couleur1":{"valeur":"#fff"}}');

    /* ---- import dans une extension neuve ---- */
    const w3 = fenetre("s4");
    const bilan = await w3.Donnees.importer(exporte);
    verifier("import neuf : tout est ajouté, par serveur", JSON.stringify(bilan.serveurs) === '{"S4":6,"S5":1}' && Object.keys(ext(w3, "allianzzz_historique_S4")).length === 3 && ext(w3, "allianzzz_armee_S4").journal.length === 2, JSON.stringify(bilan));
    verifier("import neuf : préférences reprises", bilan.preferences === true && w3.localStorage.getItem("allianzzz_parametre") === '{"couleur1":{"valeur":"#fff"}}');
    const bilan2 = await w3.Donnees.importer(exporte);
    verifier("second import du même fichier : rien n'est ajouté ni remplacé", JSON.stringify(bilan2) === '{"serveurs":{"S4":0,"S5":0},"preferences":false}', JSON.stringify(bilan2));

    /* ---- import : ajoute sans remplacer, données neutralisées, fichiers refusés ---- */
    const w4 = fenetre("s5", (f) => {
        f.localStorage.setItem("chrome:allianzzz_historique_S5", JSON.stringify({s5 : {qte : 55}, autre : {qte : 1}}));
        f.localStorage.setItem("allianzzz_parametre", '{"mien":1}');
    });
    const piege = JSON.parse(JSON.stringify(exporte));
    piege.historiques.historique_S5.mal = {pseudo : "<img src=x onerror=alert(1)>"};
    piege.historiques["__proto__x"] = {a : 1}; piege.historiques.autre_S5 = {a : 1}; piege.preferences.S5 = "pas du json";
    const bilan4 = await w4.Donnees.importer(piege);
    verifier("import : l'entrée existante est gardée, la nouvelle ajoutée et neutralisée",
        ext(w4, "allianzzz_historique_S5").s5.qte === 55 && ext(w4, "allianzzz_historique_S5").mal.pseudo.startsWith("‹img") && bilan4.serveurs.S5 === 1, JSON.stringify(ext(w4, "allianzzz_historique_S5")));
    verifier("import : seuls les historiques connus sont écrits, préférences existantes gardées",
        cles(w4.localStorage).filter((c) => c.startsWith("chrome:")).sort().join() === "chrome:allianzzz_armee_S4,chrome:allianzzz_historique_S4,chrome:allianzzz_historique_S5" && w4.localStorage.getItem("allianzzz_parametre") === '{"mien":1}' && bilan4.preferences === false,
        cles(w4.localStorage).join());
    const refus = async (contenu) => { try{ await w4.Donnees.importer(contenu); return ""; }catch(e){ return e.message; } };
    verifier("import refusé : autre fichier, version inconnue", /pas un export/.test(await refus({a : 1})) && /pas un export/.test(await refus(null)) && /plus récente/.test(await refus({...exporte, version : 2})));

    /* ---- préférences : boutons ---- */
    const boite = lire("js/boite/Parametres.js");
    verifier("préférences : boutons Exporter et Importer branchés", /id="o_prefExporter"/.test(boite) && /id="o_prefImporter"/.test(boite) && /Donnees\.telecharger\(\)/.test(boite) && /Donnees\.importer\(contenu\)/.test(boite));

    console.log(`\n${ok} OK, ${ko} KO`);
    process.exit(ko ? 1 : 0);
})().catch((e) => { console.log("KO  exception : " + (e.stack || e)); process.exit(1); });

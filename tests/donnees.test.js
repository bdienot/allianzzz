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
    w.eval("var NB_UNITES = 14; var Texte = {neutraliser : (v) => JSON.parse(JSON.stringify(v).replace(/</g, '‹'))};\n" + lire("js/commun/Donnees.js") + "\nwindow.Donnees = Donnees;");
    return w;
};
const cles = (stockage) => Array.from({length : stockage.length}, (_, i) => stockage.key(i)).sort();
// entrée d'historique TDC lisible (type et date)
const h = (qte) => ({type : "Butin", date : "2026-12-01T10:00:00.000Z", qte});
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
        f.localStorage.setItem("chrome:allianzzz_historique_S4", JSON.stringify({m1 : h(1), m2 : h(22), m3 : h(3)}));
        f.localStorage.setItem("chrome:allianzzz_armee_S4", JSON.stringify({journal : [sortie(1), sortie(2)], photos : {"2026-12-01" : {t : 1}}}));
        f.localStorage.setItem("chrome:allianzzz_historique_S5", JSON.stringify({s5 : h(5)}));
    });

    /* ---- fusion ---- */
    const f1 = w2.Donnees.fusionner("armee_S4", {journal : [sortie(2, {terrain : 9}), sortie(3), {type : "attaque", rapport : 77}, {type : "attaque", rapport : 78}], photos : {"2026-12-01" : {t : 9}, "2026-12-02" : {t : 2}}},
        {journal : [sortie(1), sortie(2), {type : "attaque", rapport : 77, pertes : 1}], photos : {"2026-12-01" : {t : 1}}});
    verifier("armée : sorties et rapports déjà connus non doublés, photo du jour existante gardée",
        f1.valeur.journal.length === 5 && f1.valeur.journal[1].terrain === undefined && f1.valeur.photos["2026-12-01"].t === 1 && f1.valeur.photos["2026-12-02"].t === 2 && f1.ajouts === 3, JSON.stringify(f1));
    // même chasse connue ici par son rapport seul (relu après une réinstallation), là par sa sortie complète
    const f2 = w2.Donnees.fusionner("armee_S4", {journal : [sortie(9, {rapport : "message_2631274", pertes : [85]})]},
        {journal : [{type : "chasse", id : null, lancee : null, rapport : "message_2631274", pertes : [85], unite : [85]}]});
    verifier("fusion : sortie importée reconnue par son numéro de rapport, pas de doublon, départ et id repris",
        f2.valeur.journal.length === 1 && f2.ajouts === 0 && f2.valeur.journal[0].id === 9 && f2.valeur.journal[0].lancee === 109, JSON.stringify(f2.valeur.journal));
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
        f.localStorage.setItem("chrome:allianzzz_historique_S5", JSON.stringify({s5 : h(55), autre : h(1)}));
        f.localStorage.setItem("allianzzz_parametre", '{"mien":1}');
    });
    const piege = JSON.parse(JSON.stringify(exporte));
    piege.historiques.historique_S5.mal = {...h(4), pseudo : "<img src=x onerror=alert(1)>"};
    piege.historiques["__proto__x"] = {a : 1}; piege.historiques.autre_S5 = {a : 1}; piege.preferences.S5 = "pas du json";
    const bilan4 = await w4.Donnees.importer(piege);
    verifier("import : l'entrée existante est gardée, la nouvelle ajoutée et neutralisée",
        ext(w4, "allianzzz_historique_S5").s5.qte === 55 && ext(w4, "allianzzz_historique_S5").mal.pseudo.startsWith("‹img") && bilan4.serveurs.S5 === 1, JSON.stringify(ext(w4, "allianzzz_historique_S5")));
    verifier("import : seuls les historiques connus sont écrits, préférences existantes gardées",
        cles(w4.localStorage).filter((c) => c.startsWith("chrome:")).sort().join() === "chrome:allianzzz_armee_S4,chrome:allianzzz_historique_S4,chrome:allianzzz_historique_S5" && w4.localStorage.getItem("allianzzz_parametre") === '{"mien":1}' && bilan4.preferences === false,
        cles(w4.localStorage).join());
    const refus = async (contenu) => { try{ await w4.Donnees.importer(contenu); return ""; }catch(e){ return e.message; } };
    verifier("import refusé : autre fichier, version inconnue", /pas un export/.test(await refus({a : 1})) && /pas un export/.test(await refus(null)) && /plus récente/.test(await refus({...exporte, version : 2})));

    /* ---- import : entrées illisibles écartées ---- */
    const w5 = fenetre("s4");
    const abime = {format : "allianzzz-donnees", version : 1, date : exporte.date, preferences : {S4 : "[1, 2]"}, historiques : {
        historique_S4 : {bon : h(7), sansDate : {type : "Butin", qte : 1}, dateIllisible : {type : "Butin", date : "hier", qte : 1},
            sansType : {date : "2026-12-01T10:00:00.000Z"}, texte : "x", nul : null, tableau : [1],
            dateNulle : {type : "Butin", date : null, qte : 1}, qteTexte : {type : "Butin", date : "2026-12-01T10:00:00.000Z", qte : "beaucoup"}},
        armee_S4 : {journal : [sortie(1), {type : "chasse", id : 2, unite : "beaucoup"}, {type : "autre", id : 3}, {type : "attaque", id : 4, pertes : [1, -2]}, "x", null],
            photos : {"2026-12-01" : {t : 1, terrain : [1, 2]}, "2026-12-02" : {terrain : "x"}, "pas un jour" : {t : 1}, "2026-12-03" : null}}
    }};
    const bilan5 = await w5.Donnees.importer(abime);
    verifier("import : entrées TDC sans type, sans date lisible (ou nulle, lue comme 1970) ou à quantité non numérique écartées", Object.keys(ext(w5, "allianzzz_historique_S4")).join() === "bon", JSON.stringify(ext(w5, "allianzzz_historique_S4")));
    verifier("import : sorties et photos de l'armée illisibles écartées",
        ext(w5, "allianzzz_armee_S4").journal.length === 1 && Object.keys(ext(w5, "allianzzz_armee_S4").photos).join() === "2026-12-01" && bilan5.serveurs.S4 === 3, JSON.stringify(ext(w5, "allianzzz_armee_S4")) + " " + JSON.stringify(bilan5));
    verifier("import : préférences qui ne sont pas un objet ignorées", bilan5.preferences === false && w5.localStorage.getItem("allianzzz_parametre") === null);

    /* ---- préférences enregistrées ou importées : valeurs contrôlées à la lecture ---- */
    const wp = new JSDOM("<!DOCTYPE html><body></body>", {runScripts : "outside-only", url : "https://s4.fourmizzz.fr/Reine.php"}).window;
    wp.console = {warn : () => {}, log : () => {}, error : () => {}};
    wp.eval(`var EFFET = ["Blind", "Fade", "Slide"]; var STOCKAGE = {PARAMETRE : "parametre"}; var Donnees = {lireStockage : () => window.__prefs};`
        + lire("js/modele/Parametre.js") + lire("js/modele/Joueur.js") + "\nwindow.Joueur = Joueur; window.Parametre = Parametre;");
    const prefs = (valeurs) => { wp.__prefs = valeurs; const j = new wp.Joueur({pseudo : "moi"}); j.getParametre(); return j.parametre; };
    const pIllisibles = prefs({boiteShow : 99, boiteHide : "1", dockPosition : -1, dockVisible : "oui", rappelConvois : "false",
        couleur1 : "rouge", couleur2 : "#ABC", couleur3 : "#12345", couleurTexte : {a : 1}, inconnue : 3});
    verifier("préférences : choix hors liste ignoré, indice en texte accepté",
        pIllisibles.boiteShow.valeur === 0 && pIllisibles.boiteHide.valeur === 1 && pIllisibles.dockPosition.valeur === 0,
        [pIllisibles.boiteShow.valeur, pIllisibles.boiteHide.valeur, pIllisibles.dockPosition.valeur].join());
    verifier("préférences : cases à cocher illisibles ignorées, préférence inconnue ignorée",
        pIllisibles.dockVisible.valeur === true && pIllisibles.rappelConvois.valeur === false && !("inconnue" in pIllisibles));
    verifier("préférences : couleurs illisibles ignorées, « #ABC » vaut « #aabbcc »",
        pIllisibles.couleur1.valeur === "#d7c384" && pIllisibles.couleur2.valeur === "#aabbcc" && pIllisibles.couleur3.valeur === "#bd8d46" && pIllisibles.couleurTexte.valeur === "#000000",
        [pIllisibles.couleur1.valeur, pIllisibles.couleur2.valeur, pIllisibles.couleur3.valeur].join());
    const pBonnes = prefs({boiteShow : 2, dockVisible : false, couleur1 : "#102030"});
    verifier("préférences : valeurs valables reprises", pBonnes.boiteShow.valeur === 2 && pBonnes.dockVisible.valeur === false && pBonnes.couleur1.valeur === "#102030");
    verifier("préférences : enregistrement illisible (tableau, nul) sans effet", prefs([1, 2]).boiteShow.valeur === 0 && prefs(null).dockPosition.valeur === 0);
    verifier("couleur saisie : « #fff » vaut « #ffffff », saisie incomplète refusée",
        wp.Parametre.couleur("#fff") === "#ffffff" && wp.Parametre.couleur("#ffff") === undefined && wp.Parametre.couleur("#a1B2c3") === "#a1b2c3" && wp.Parametre.couleur("") === undefined);

    /* ---- préférences : boutons ---- */
    const boite = lire("js/boite/Parametres.js");
    verifier("préférences : boutons Exporter et Importer branchés", /id="o_prefExporter"/.test(boite) && /id="o_prefImporter"/.test(boite) && /Donnees\.telecharger\(\)/.test(boite) && /Donnees\.importer\(contenu\)/.test(boite));


    /* ---- réinstallation : marques des conversations lues effacées, la messagerie est relue ---- */
    {
        const marques = ["allianzzz_historique_conversations", "allianzzz_historique_derniereAnalyse", "allianzzz_armee_rapportsRelus2"];
        const wi = fenetre("s5", (f) => marques.forEach((m) => f.localStorage.setItem(m, "1")));
        wi.eval("var STOCKAGE = {HISTORIQUE_CONVERSATIONS : 'allianzzz_historique_conversations', HISTORIQUE_ANALYSE : 'allianzzz_historique_derniereAnalyse'}; var AnalyseMessagerie = {CLE_RELECTURE_ARMEE : 'allianzzz_armee_rapportsRelus2'};");
        // stockage du site d'une installation précédente, stockage de l'extension vide (réinstallation)
        const premiere = await wi.Donnees.verifierInstallation();
        const effacees = marques.every((m) => wi.localStorage.getItem(m) === null);
        const id = ext(wi, "allianzzz_installation");
        marques.forEach((m) => wi.localStorage.setItem(m, "1"));
        const seconde = await wi.Donnees.verifierInstallation();
        verifier("réinstallation : marques des conversations lues effacées une fois, gardées ensuite",
            premiere === true && effacees && typeof id === "string" && wi.localStorage.getItem("allianzzz_installation") === id
            && seconde === false && marques.every((m) => wi.localStorage.getItem(m) === "1"));
        const exporte = await wi.Donnees.exporter();
        verifier("réinstallation : l'identifiant d'installation n'est pas exporté", !JSON.stringify(exporte).includes("installation"));
    }

    /* ---- import : messages d'erreur, clés du prototype ---- */
    {
        const w6 = fenetre("s4"), message = async (c) => { try{ await w6.Donnees.importer(c); return ""; }catch(e){ return e.message; } };
        const m1 = await message({format : "allianzzz-donnees", version : 2, historiques : {}});
        const m2 = await message({format : "allianzzz-donnees", version : "1", historiques : {}});
        verifier("import : version plus récente annoncée comme telle, format inconnu annoncé comme tel", /plus récente/.test(m1) && /inconnu/.test(m2) && !/plus récente/.test(m2), JSON.stringify([m1, m2]));
        const vrai = new (require("vm").Script)(fs.readFileSync(require("path").join(__dirname, "..", "js/commun/Texte.js"), "utf8") + "\n;Texte").runInNewContext({});
        const n = vrai.neutraliser(JSON.parse('{"a":1,"__proto__":{"x":1},"constructor":2,"b":{"prototype":3,"c":4}}'));
        verifier("neutraliser : clés __proto__, constructor et prototype écartées", JSON.stringify(n) === '{"a":1,"b":{"c":4}}' && ({}).x === undefined, JSON.stringify(n));
    }

    /* ---- verrous sur Firefox : navigator.locks appartient à la page ---- */
    {
        // comme Firefox : une fonction non exportée est appelée, mais son résultat est perdu ; une promesse qui ne vient pas de
        // la page ne peut pas être attendue ; les demandes du même nom passent l'une après l'autre
        const w7 = fenetre("s5"), exportees = new WeakSet(), refus = () => new Error('Permission denied to access property "then"'), files = {};
        class PromessePage extends Promise {}
        w7.exportFunction = (f) => { exportees.add(f); return f; };
        w7.wrappedJSObject = {Promise : class extends PromessePage { constructor(f){ if(!exportees.has(f)) throw refus(); super(f); } static get [Symbol.species](){ return Promise; } }};
        Object.defineProperty(w7.navigator, "locks", {configurable : true, value : {request(nom, f){
            const tour = (files[nom] || Promise.resolve()).then(async () => {
                const r = f();
                if(!exportees.has(f) || !(r instanceof PromessePage)) throw refus();
                await r;
            });
            files[nom] = tour.catch(() => {});
            return tour;
        }}});
        const D7 = w7.Donnees, ordre = [], attendre = () => new Promise((r) => setTimeout(r, 5));
        const lu = await D7.avecVerrou("a", async () => ({x : 1})).catch((e) => e.message);
        verifier("verrou sur Firefox : le résultat de l'action revient", lu && lu.x === 1, JSON.stringify(lu));
        const deux = await D7.avecVerrou(["b", "a"], async () => 7).catch((e) => e.message);
        verifier("verrou sur Firefox : plusieurs clés", deux === 7, String(deux));
        const echec = await D7.avecVerrou("a", async () => { throw new Error("voulue"); }).catch((e) => e.message);
        verifier("verrou sur Firefox : l'erreur de l'action est transmise, le verrou est rendu", echec === "voulue" && await D7.avecVerrou("a", async () => 3) === 3, echec);
        await Promise.all([1, 2, 3].map((i) => D7.avecVerrou("c", async () => { ordre.push("d" + i); await attendre(); ordre.push("f" + i); })));
        verifier("verrou sur Firefox : une action à la fois", ordre.join(" ") === "d1 f1 d2 f2 d3 f3", ordre.join(" "));
        const directs = lister(path.join(repo, "js")).filter((f) => f.endsWith(".js") && !f.endsWith("Donnees.js") && /locks\.request/.test(fs.readFileSync(f, "utf8")));
        verifier("verrous : posés seulement par Donnees.verrouiller", !directs.length, directs.join());
    }

    console.log(`\n${ok} OK, ${ko} KO`);
    process.exit(ko ? 1 : 0);
})().catch((e) => { console.log("KO  exception : " + (e.stack || e)); process.exit(1); });

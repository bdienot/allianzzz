// Avancement réel des chargements : fenêtres Convois, Armée et Historique TDC (Progression, RequeteJeu)
const fs = require("fs"), path = require("path"), vm = require("vm"), {JSDOM} = require("jsdom");
const repo = path.join(__dirname, ".."), dom = new JSDOM("<body></body>", {url : "https://s1.fourmizzz.fr/Reine.php", runScripts : "outside-only", pretendToBeVisual : true});
const w = dom.window, ctx = dom.getInternalVMContext();
const verifier = (nom, ok, detail = "") => { console.log((ok ? "OK  " : "KO  ") + nom + (ok ? "" : " : " + detail)); if(!ok) process.exitCode = 1; };
w.chrome = {runtime : {getURL : (p) => p, getManifest : () => ({version : "0"})}};
require("./outils/faux_chrome_storage")(w);
w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
const lancer = (f, src) => vm.runInContext(src, ctx, {filename : f});
for(const f of ["jquery.min.js", "../compat.js", "numeral.js", "numeral-locale-fr.js", "moment.min.js", "moment-locale-fr.js"])
    lancer(f, fs.readFileSync(path.join(repo, "js/lib", f), "utf8"));
lancer("init", `numeral.locale("fr"); moment.locale("fr"); $.fx.off = true;`);
for(const f of ["donnees/constantes", "commun/Donnees", "commun/Texte", "commun/Temps", "commun/Dom", "commun/Interface", "commun/Progression", "commun/Jeu", "donnees/couts", "modele/Armee", "modele/Parametre",
    "service/RequeteJeu", "service/ForumAlliance", "modele/DemandeConvoi", "service/ForumConvois", "service/Chaine", "service/StockageHistorique", "service/Historique", "service/AnalyseMessagerie",
    "service/TroupesDehors", "vue/VueArmee", "boite/Boite", "boite/Armee", "boite/HistoriqueTdc", "page/CommerceConvois"]){
    const src = fs.readFileSync(path.join(repo, `js/${f}.js`), "utf8");
    lancer(f, src + "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join(""));
}
const {$, Progression, RequeteJeu, TroupesDehors, BoiteArmee, BoiteTdc, Historique, ForumConvois, CommerceConvois, DemandeConvoi} = w;
const P = (id, valeur) => new w.Parametre(id, id, "", valeur);
w.monProfil = {pseudo : "Moi", niveauConstruction : new Array(13).fill(0), niveauRecherche : new Array(10).fill(0), parametre : {boiteShow : P("boiteShow", 0), boiteHide : P("boiteHide", 0)}};
RequeteJeu.DELAI_MINIMAL = 0;
const pause = (ms = 15) => new Promise((r) => setTimeout(r, ms));
// requêtes du jeu retenues jusqu'à ce que le test y réponde
const appels = [];
$.ajax = (options) => new Promise((resolve, reject) => appels.push({options, resolve, reject}));
const repondre = async (html = "<html></html>") => { appels.shift().resolve(html); await pause(); };
const texte = (zone) => $(zone + " .o_progressionTexte").text();

(async () => {
    // ---- 1. Composant ----
    $("body").append("<div id='z'>Chargement…</div>");
    const p = new Progression();
    let fins = 0;
    Progression.afficher(p, "#z", () => fins++);
    p.prevoir(0, "Rien");
    verifier("rien de prévu : le texte d'attente reste", $("#z").text() === "Chargement…");
    p.prevoir(4, "Sujets").avancer();
    verifier("compte réel et barre", texte("#z") === "Sujets : 1 sur 4" && $("#z [role=progressbar] > div")[0].style.width === "25%" && $("#z [role=progressbar]").attr("aria-valuenow") === "1", $("#z").html());
    p.terminer(); p.terminer(); p.avancer();
    verifier("fin : barre retirée, une seule notification", !$("#z").children().length && fins === 1 && !p.actif);
    p.prevoir(1, "Encore");
    $("#z").text("Erreur réseau");
    p.terminer();
    verifier("un message d'erreur écrit pendant le chargement reste", $("#z").text() === "Erreur réseau");

    // ---- 2. Armée : trois pages, derrière une autre requête ----
    const autre = RequeteJeu.fetch({url : "autre"});
    const boite = new BoiteArmee();
    boite.afficher();
    await pause();
    verifier("armée : attente de la requête déjà en cours", texte("#o_boiteArmee") === "Page Armée : 0 sur 3, en attente de 1 autre lecture du jeu", texte("#o_boiteArmee"));
    await repondre(); await autre;
    verifier("armée : son tour venu, plus d'attente", texte("#o_boiteArmee") === "Page Armée : 0 sur 3" && appels[0].options.url.endsWith("/Armee.php") && !("suivi" in appels[0].options), texte("#o_boiteArmee"));
    await repondre();
    verifier("armée : page suivante", texte("#o_boiteArmee") === "Page Ressources : 1 sur 3", texte("#o_boiteArmee"));
    appels.shift().reject(new Error("réseau")); await pause();
    verifier("armée : une page en échec compte comme terminée", texte("#o_boiteArmee") === "Page Colonies : 2 sur 3", texte("#o_boiteArmee"));
    await repondre();
    verifier("armée : barre retirée à la fin, sans requête de plus", !$("#o_boiteArmee .o_progression").length && !appels.length && $("#o_boiteArmeeContenu").children().length > 0);
    const t = Date.now();
    w.sessionStorage.setItem(w.CLE_PAGES_TROUPES, JSON.stringify({armee : {t, garnison : null, attaques : []}, ressources : {t, chasses : []}}));
    const suivi = new Progression(), lecture = TroupesDehors.lirePages(false, suivi);
    await pause();
    verifier("armée : seules les pages hors cache sont comptées", suivi.texte() === "Page Colonies : 0 sur 1", suivi.texte());
    await repondre(); await lecture;

    // ---- 3. Historique TDC : messagerie lue en arrière-plan ----
    w.historiqueGlobal = new Historique();
    const analyse = w.historiqueGlobal.analyserMessagerie(true);
    await pause();
    const tdc = new BoiteTdc();
    let relus = 0;
    const charger = tdc.charger.bind(tdc);
    tdc.charger = () => { relus++; return charger(); };
    tdc.afficher();
    await pause();
    verifier("TDC : fenêtre ouverte en cours de lecture", texte("#o_boiteTdc") === "Liste des messages : 0 sur 1" && /Terrain actuel/.test($("#o_boiteTdcContenu").text()), $("#o_boiteTdc").text());
    await repondre(`<table id="table_liste_conversations">${[1, 2].map((i) => `<tr id="conversation_${i}" data-type="Chasses"><td class="td_objet"><a>Chasse ${i}</a></td></tr>`).join("")}</table>`);
    verifier("TDC : rapports à lire ajoutés au total", texte("#o_boiteTdc") === "Rapports de combat et de chasse : 1 sur 3", texte("#o_boiteTdc"));
    await repondre();
    verifier("TDC : un rapport lu", texte("#o_boiteTdc") === "Rapports de combat et de chasse : 2 sur 3", texte("#o_boiteTdc"));
    await repondre(); await analyse; await pause();
    verifier("TDC : barre retirée et historique relu une fois", !$("#o_boiteTdc .o_progression").length && relus === 2, String(relus));
    const echec = w.historiqueGlobal.analyserMessagerie(true).catch(() => "échec");
    await pause();
    appels.shift().reject(new Error("réseau"));
    verifier("TDC : lecture ratée, barre retirée", (await echec) === "échec" && !w.historiqueGlobal.progression.actif && !$("#o_boiteTdc .o_progression").length);
    await pause();

    // ---- 4. Convois : liste puis sujets du forum ----
    w.localStorage.setItem(ForumConvois.CLE_SECTION, "7");
    w.localStorage.setItem(ForumConvois.CLE_VERIFIEE, String(Date.now()));
    $("body").append("<div id='o_convoisEtat'>Chargement des convois…</div><div id='o_convoisListes'></div>");
    const attentes = [], client = {}, retenir = () => new Promise((r) => attentes.push(r));
    client.consulterSection = client.consulterSujet = retenir;
    w.ForumAlliance.contenuReponse = (r) => r;
    w.ForumAlliance.accesRefuse = () => false;
    ForumConvois.estSection = () => true;
    ForumConvois.lireListe = () => ["11", "12"].map((id) => ({id, titre : DemandeConvoi.OUVERTE + " x : 1 bois", reponses : 0, dernier : "x", auteur : "Autre"}));
    ForumConvois.lireSujet = (r, id) => ({id, titre : "x", messages : [{id, auteur : "Autre", texte : "x", date : "x"}]});
    CommerceConvois.prototype.afficher = function(){ this.vu = this._forum.progression; return this; };
    const forum = new ForumConvois(client), cc = new CommerceConvois([], forum, {horsCommerce : true}), fini = cc.charger();
    const suite = async () => { attentes.shift()($("<div>")); await pause(); };
    await pause();
    verifier("convois : liste des sujets", texte("#o_convoisEtat") === "Liste des sujets : 0 sur 1", $("#o_convoisEtat").text());
    await suite();
    verifier("convois : sujets à lire", texte("#o_convoisEtat") === "Sujets du forum : 1 sur 3", texte("#o_convoisEtat"));
    await suite();
    verifier("convois : un sujet lu", texte("#o_convoisEtat") === "Sujets du forum : 2 sur 3", texte("#o_convoisEtat"));
    await suite(); await fini;
    verifier("convois : barre retirée, forum libéré avant l'affichage", !$("#o_convoisEtat").children().length && cc.vu === null && forum.progression === null);
    forum._listeCache = null;
    const rate = cc.charger();
    await pause();
    client.consulterSection = () => Promise.reject(new Error("réseau"));
    attentes.shift()(Promise.reject(new Error("réseau")));
    await rate;
    verifier("convois : le message d'erreur remplace la barre", /n'ont pas pu être lus/.test($("#o_convoisEtat").text()) && !$(".o_progression").length, $("#o_convoisEtat").text());
    process.exit();
})().catch((e) => { console.log("KO  exception : " + e.stack); process.exit(1); });

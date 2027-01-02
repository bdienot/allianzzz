// Tests : bandeau d'icônes (Convois, Armée, Historique TDC, Préférences) et ses boîtes.
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || require("path").join(__dirname, ".."));
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, String(detail).slice(0, 1500)); } };
const attendre = (ms = 0) => new Promise((r) => setTimeout(r, ms));

const dom = new JSDOM(`<!DOCTYPE html><body><div id="centre"><div class="Bas"></div></div></body>`, {runScripts : "outside-only", pretendToBeVisual : true, url : "https://s4.fourmizzz.fr/Reine.php"});
const w = dom.window, ctx = dom.getInternalVMContext();
w.chrome = {runtime : {getURL : (p) => "chrome-extension://x/" + p, getManifest : () => ({version : "2.6.0"})}};
w.matchMedia = () => ({matches : false, addEventListener(){}});
w.HTMLElement.prototype.scrollIntoView = function(){ w.defile = (w.defile || 0) + 1; };
w.confirm = () => true;
require("./outils/faux_chrome_storage")(w);
const lancer = (f, src) => vm.runInContext(src, ctx, {filename : f});
for(const f of ["jquery.min.js", "../compat.js", "numeral.js", "numeral-locale-fr.js", "moment.min.js", "moment-locale-fr.js"])
    lancer(f, fs.readFileSync(path.join(repo, "js/lib", f), "utf8"));
const exposer = (src) => src + "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
lancer("init0", `numeral.locale("fr"); moment.locale("fr"); var VERSION = "2.6.0"; $.fx.off = true;
    function afficherNouveautes(forcer){ window.nouveautes = forcer; }`);
for(const f of ["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Interface.js", "js/commun/Progression.js", "js/commun/Jeu.js", "js/donnees/couts.js", "js/modele/Armee.js", "js/modele/Parametre.js", "js/vue/VueArmee.js", "js/service/TroupesDehors.js",
    "js/service/Historique.js", "js/service/ForumAlliance.js", "js/modele/DemandeConvoi.js", "js/service/ForumConvois.js", "js/service/Chaine.js", "js/boite/Boite.js", "js/boite/Convois.js", "js/boite/Armee.js",
    "js/boite/HistoriqueTdc.js", "js/boite/Parametres.js", "js/boite/Dock.js", "js/service/ConvoisRecus.js", "js/vue/VueChaine.js", "js/page/CommerceConvois.js", "js/page/Commerce.js"])
    lancer(f, exposer(fs.readFileSync(path.join(repo, f), "utf8")));
const P = (id, valeur) => new w.Parametre(id, id, "", valeur);
w.monProfil = {pseudo : "Fourmilion", niveauConstruction : new Array(13).fill(0), niveauRecherche : new Array(10).fill(0),
    parametre : {dockVisible : P("dockVisible", 1), dockPosition : P("dockPosition", 0), boiteShow : P("boiteShow", 0), boiteHide : P("boiteHide", 0), rappelConvois : P("rappelConvois", true)}};
const {Dock, BoiteTdc, BoiteArmee, BoiteConvois, CommerceConvois : CC, TroupesDehors, ForumConvois, Jeu} = w;
const $ = w.jQuery;

(async () => {
    // ---- 1. Bandeau ----
    w.localStorage.setItem(CC.CLE_RESUME, JSON.stringify({date : Date.now(), aLivrer : 2, enRoute : 1}));
    const dock = new Dock();
    dock.afficher();
    const items = $("#o_bandeau .o_toolbarItem").map((i, e) => $(e).attr("data-boite")).get();
    verifier("bandeau : Convois, Armée, Historique TDC, Synthèse, Préférences", items.join() === "convois,armee,tdc,synthese,parametre", items.join());
    verifier("bandeau : la Synthèse est un lien vers la page, les autres icônes ouvrent une fenêtre",
        $("#o_bandeau a.o_toolbarItem").length === 1 && $("#o_bandeau a[data-boite=synthese]").attr("href") === "fourmiliere.php#o_synthese" && $("#o_bandeau div.o_toolbarItem").length === 4);
    verifier("bandeau : pastille des membres à livrer et convois en route (dernier résumé)", $("#o_badgeConvois").text() === "3" && $("#o_badgeConvois").css("display") !== "none");
    // préférence « barre masquée » : appelée par la souris, donc toujours visible sur écran tactile
    {
        w.monProfil.parametre.dockVisible.valeur = 0;
        const souris = /display:none/.test(new Dock()._html.split(">")[0]);
        Dock._tactile = {matches : true};
        const tactile = /display:none/.test(new Dock()._html.split(">")[0]);
        Dock._tactile = {matches : false};
        w.monProfil.parametre.dockVisible.valeur = 1;
        verifier("bandeau : masqué par la préférence avec une souris, toujours visible sur écran tactile", souris && !tactile);
    }
    CC.dessinerResume({date : Date.now(), aLivrer : 0, enRoute : 0});
    verifier("bandeau : pastille cachée sans convoi", $("#o_badgeConvois").css("display") === "none");
    verifier("bandeau : plus de Ponte, Bestiaire ni Combat", w.eval("typeof BoitePonte") === "undefined" && w.eval("typeof BoiteChasse") === "undefined" && w.eval("typeof BoiteCombat") === "undefined");

    // ---- 2. Historique TDC ----
    const maintenant = Date.now(), h = 3600e3;
    const entrees = {
        a : {type : "Butin", qte : 1000, date : new Date(maintenant - 2 * h).toISOString(), cible : "Bob"},
        b : {type : "Vol", qte : 300, date : new Date(maintenant - 3 * h).toISOString(), cible : "Méchant"},
        c : {type : "Chasse", resultat : "réussie", qte : 500, date : new Date(maintenant - 3 * 24 * h).toISOString()},
        d : {type : "Chasse", resultat : "échouée", qte : 999, date : new Date(maintenant - 4 * 24 * h).toISOString()},
        e : {type : "Butin", qte : 7000, date : new Date(maintenant - 20 * 24 * h).toISOString(), cible : "<b>X</b>"},
        f : {type : "Vol", qte : 50000, date : new Date(maintenant - 60 * 24 * h).toISOString()}
    };
    const liste = Object.values(entrees);
    verifier("TDC : variation sur 24 h (butin - vol)", BoiteTdc.variation(liste, maintenant - 24 * h) === 700);
    verifier("TDC : variation sur 7 jours (+ chasse réussie, pas l'échouée)", BoiteTdc.variation(liste, maintenant - 7 * 24 * h) === 1200);
    verifier("TDC : variation sur 30 jours", BoiteTdc.variation(liste, maintenant - 30 * 24 * h) === 8200);
    w.historiqueGlobal = {chargerHistorique : () => Promise.resolve({...entrees, timestamp : 1}), getTdcActuel : () => 123456};
    new BoiteTdc().afficher();
    await attendre(5);
    const tdc = $("#o_boiteTdc");
    verifier("TDC : boîte ouverte, terrain actuel", tdc.length === 1 && /Terrain actuel : 123\s456 cm²/.test(tdc.text()), tdc.text());
    verifier("TDC : variations affichées avec leur signe", /Sur 24 heures\s*\+700 cm²/.test(tdc.text()) && tdc.find(".o_green").length >= 3, tdc.text());
    const premieres = tdc.find("h3 + table tr").map((i, tr) => $(tr).find("td").eq(1).text()).get();
    verifier("TDC : derniers événements, du plus récent au plus ancien", premieres.slice(0, 3).join("|") === "Butin|Vol|Chasse réussie", premieres.join("|"));
    verifier("TDC : textes échappés, lien vers l'historique complet", !tdc.find("#o_boiteTdcContenu b").length && tdc.find("a[href='fourmiliere.php#o_historique']").length === 1 && /6 événement/.test(tdc.text()));
    w.historiqueGlobal = {chargerHistorique : () => Promise.reject(new Error("panne")), getTdcActuel : () => 0};
    await new BoiteTdc().charger();
    verifier("TDC : erreur de lecture signalée", /n'a pas pu être lu/.test($("#o_boiteTdcContenu").text()));

    // ---- 3. Armée ----
    const unite = (n) => Array.from({length : w.NB_UNITES}, (v, i) => i === 0 ? n : 0);
    let forcees = [];
    TroupesDehors.compter = (forcer) => { forcees.push(forcer); return Promise.resolve({garnison : unite(1023), lieux : [unite(1000), unite(20), unite(3)], chasse : unite(500), attaque : unite(0), dehors : unite(500), sorties : [], lu : Date.now()}); };
    const armee = new BoiteArmee();
    armee.afficher();
    await attendre(5);
    verifier("Armée : tableau de l'armée complète", /Terrain/.test($("#o_boiteArmee").text()) && /Dôme/.test($("#o_boiteArmee").text()) && /Chasse/.test($("#o_boiteArmee").text()), $("#o_boiteArmee").text().slice(0, 300));
    verifier("Armée : liens vers le journal et la page Armée", $("#o_boiteArmee a[href='fourmiliere.php#o_armee']").length === 1 && $("#o_boiteArmee a[href='Armee.php']").length === 1);
    $("#o_boiteArmeeActualiser").click();
    await attendre(5);
    verifier("Armée : Actualiser relit les pages du jeu", forcees.join() === "false,true", forcees.join());
    // affichage immédiat : dernière armée connue, puis corrigée sur place
    {
        const zone = () => $("#o_boiteArmeeContenu").text().replace(/\s+/g, " "), compteDe = (n) => ({garnison : unite(n), lieux : [unite(n), unite(0), unite(0)], chasse : unite(0), attaque : unite(0), dehors : unite(0), sorties : [{type : "chasse", id : 5, retour : Date.now() + h, unite : null}], lu : Date.now() - 2 * h}),
            apercu = TroupesDehors.apercu;
        let repondre;
        TroupesDehors.apercu = async () => compteDe(4444);
        TroupesDehors.compter = () => new Promise((r, x) => { repondre = {r, x}; });
        armee.afficher(); await attendre(5);
        verifier("Armée : dernière armée connue affichée avant la lecture du jeu, saisie et Actualiser en attente", /4 444/.test(zone()) && /il y a 2 heures, mise à jour en cours/.test(zone()) && $("#o_boiteArmee .o_ar_saisir").prop("disabled") && $("#o_boiteArmeeActualiser").prop("disabled"), zone());
        repondre.r({...compteDe(5000), lu : Date.now()}); await attendre(5);
        verifier("Armée : corrigée sur place une fois le jeu lu", /5 000/.test(zone()) && !/4 444|en cours…/.test(zone()) && !$("#o_boiteArmee .o_ar_saisir").prop("disabled"), zone());
        armee.afficher(); await attendre(5);
        const ancienne = repondre;
        armee.afficher(); await attendre(5);
        repondre.r({...compteDe(6666), lu : Date.now()}); await attendre(5);
        ancienne.r({...compteDe(7777), lu : Date.now()}); await attendre(5);
        verifier("Armée : une lecture dépassée n'écrase pas la plus récente", /6 666/.test(zone()), zone());
        armee.afficher(); await attendre(5);
        repondre.r({...compteDe(0), garnison : null}); await attendre(5);
        verifier("Armée : jeu illisible, dernière armée connue gardée et signalée", /4 444/.test(zone()) && /n'a pas pu être lue/.test(zone()) && !$("#o_boiteArmeeActualiser").prop("disabled"), zone());
        TroupesDehors.apercu = apercu;
    }
    TroupesDehors.compter = () => Promise.reject(new Error("panne"));
    await armee.charger();
    verifier("Armée : erreur de lecture signalée", /n'a pas pu être lue/.test($("#o_boiteArmeeContenu").text()));

    // ---- 4. Convois (hors de la page Commerce) ----
    // Bob n'a que 1 000 de place libre
    ForumConvois.prototype.convois = async function(){ this.fiches = new Map([["bob", {pseudo : "Bob", libre : 1000, capacite : 5000, date : Date.now() + 60000}]]); this.incomplet = false; this.anciennes = []; return []; };
    w.ConvoisRecus.lire = async () => ({recus : [], incomplet : false});
    w.Alliance = {membresActuels : () => ({Bob : {terrain : 10}, Fourmilion : {terrain : 9000}}), monTerrain : () => 9000};
    let navigation = null;
    Jeu.naviguer = (url) => { navigation = url; };
    new BoiteConvois().afficher();
    await attendre(5);
    verifier("Convois : liens vers l'historique de la Synthèse et la page Convois, en pied de fenêtre", $("#o_boiteConvois .o_boiteConvoisContenu > .o_ar_pied a").map((i, a) => $(a).attr("href")).get().join() === "fourmiliere.php#o_chaine,commerce.php");
    verifier("Convois : boîte ouverte avec la chaîne de l'alliance", $("#o_boiteConvois #o_convoisListes").length === 1 && /Votre part du jour/.test($("#o_boiteConvois").text()));
    // « Livrer » depuis la boîte : ouvre la page Commerce avec le membre retenu
    $("#o_boiteConvois .o_livrerPart").first().click(); await attendre(5);
    const aLivrer = JSON.parse(w.sessionStorage.getItem(CC.CLE_LIVRER));
    verifier("Convois : Livrer ouvre la page Commerce avec le membre retenu", navigation === "commerce.php" && aLivrer && aLivrer.pseudo === "Bob" && !w.sessionStorage.getItem(CC.CLE_PREVU));
    // sur la page Commerce, l'icône mène au bloc de la page
    $("#o_boiteConvois").remove();
    $("#centre").prepend("<div id='o_convois'></div>");
    w.defile = 0;
    new BoiteConvois().afficher();
    verifier("Convois : sur la page Commerce, défilement vers le bloc (pas de boîte)", w.defile === 1 && !$("#o_boiteConvois").length);
    $("#o_convois").remove();

    // ---- 5. Page Commerce : membre retenu par la boîte ----
    $("#centre").prepend(`<form><input id="pseudo_convoi"/><input id="input_nbNourriture"/><input id="input_nbMateriaux"/><input type="submit" name="convoi"/></form>`);
    const page = new CC([]);
    await page.executer();
    verifier("Commerce : formulaire rempli pour le membre choisi dans la boîte", $("#pseudo_convoi").val() === "Bob" && $("#input_nbNourriture").val() === "0" && $("#input_nbMateriaux").val() === "1000" && !w.sessionStorage.getItem(CC.CLE_LIVRER), $("#input_nbMateriaux").val());
    w.sessionStorage.setItem(CC.CLE_LIVRER, JSON.stringify({pseudo : "Bob", date : Date.now() - 10 * 60e3}));
    $("#pseudo_convoi").val(""); $("#o_convois").remove();
    await new CC([]).executer();
    verifier("Commerce : membre retenu trop longtemps ignorée", $("#pseudo_convoi").val() === "" && !w.sessionStorage.getItem(CC.CLE_LIVRER));

    // ---- croix de fermeture des trois boîtes (une seule fois branchée même après réouverture) ----
    for(const [Classe, id] of [[BoiteTdc, "o_boiteTdc"], [BoiteArmee, "o_boiteArmee"], [BoiteConvois, "o_boiteConvois"]]){
        $("#" + id + ", #o_convois").remove();
        const b = new Classe();
        b.afficher(); b.afficher();
        await attendre(5);
        $("#" + id + "Close").trigger("click");
        verifier(`${id} : la croix ferme la boîte`, $("#" + id).length === 1 && $("#" + id).css("display") === "none" && ($._data($("#" + id + "Close")[0], "events").click || []).length === 1);
    }

    // ---- fenêtres modales : centrées, fond assombri et flouté, fermées par le fond ou Échap ----
    {
        const fond = () => $("#o_fondModal");
        const centre = (b) => b.css("left") === Math.max(0, (w.innerWidth - b.outerWidth()) / 2) + "px" && b.css("top") === Math.max(0, (w.innerHeight - b.outerHeight()) / 2) + "px";
        $("#o_boiteTdc, #o_boiteArmee").remove();
        const tdc = new BoiteTdc();
        tdc.afficher(); await attendre(5);
        verifier("modale : fond affiché à l'ouverture, une seule fois dans la page", fond().length === 1 && fond().css("display") !== "none");
        verifier("modale : boîte centrée, au-dessus du fond et du bandeau", centre($("#o_boiteTdc")) && $("#o_boiteTdc").attr("aria-modal") === "true");
        fond().trigger("click"); await attendre(5);
        verifier("modale : clic sur le fond -> boîte et fond fermés", $("#o_boiteTdc").css("display") === "none" && fond().css("display") === "none");
        tdc.afficher(); await attendre(5);
        $(w.document).trigger($.Event("keydown", {key : "Escape"})); await attendre(5);
        verifier("modale : Échap ferme la boîte et le fond", $("#o_boiteTdc").css("display") === "none" && fond().css("display") === "none");
        const armee = new BoiteArmee();
        tdc.afficher(); armee.afficher(); await attendre(5);
        $("#o_boiteTdcClose").trigger("click"); await attendre(5);
        verifier("modale : le fond reste tant qu'une boîte est ouverte", fond().css("display") !== "none" && $("#o_boiteArmee").css("display") !== "none");
        $("#o_boiteArmeeClose").trigger("click"); await attendre(5);
        verifier("modale : fond retiré avec la dernière boîte", fond().css("display") === "none");
        // déplacée : garde sa place ; rouverte : recentrée
        tdc.afficher(); await attendre(5);
        $("#o_boiteTdc").data("deplacee", true).css({left : "7px", top : "9px"});
        $(w).trigger("resize");
        verifier("modale : boîte déplacée non recentrée au redimensionnement", $("#o_boiteTdc").css("left") === "7px");
        tdc.masquer(); tdc.afficher(); await attendre(5);
        verifier("modale : rouverte, elle est de nouveau centrée", centre($("#o_boiteTdc")) && $("#o_boiteTdc").data("deplacee") === false);
        tdc.masquer();
        const css = require("fs").readFileSync(repo + "/css/allianzzz.css", "utf8");
        verifier("modale : fond flouté et assombri, au-dessus du bandeau, sous les boîtes", /#o_fondModal[\s\S]*?backdrop-filter : blur\(3px\)/.test(css) && /rgba\(15, 15, 15, 0\.45\)/.test(css)
            && /z-index : 30005/.test(css) && /z-index : 30010/.test(css));
    }

    // ---- 6. Rappel sous les membres : préférence ----
    const zone = $("<div id='o_rappelConvois'></div>").appendTo("body");
    CC.dessinerResume({date : Date.now(), aLivrer : 1, enRoute : 0});
    verifier("rappel affiché par défaut", /1 à livrer/.test(zone.text()));
    w.monProfil.parametre.rappelConvois.valeur = false;
    CC.dessinerResume({date : Date.now(), aLivrer : 1, enRoute : 0});
    verifier("rappel masqué par la préférence, pastille gardée", zone.html() === "" && $("#o_badgeConvois").text() === "1");

    console.log(`\n${ok} OK, ${ko} KO`);
})().catch((e) => { console.log("ERREUR", e); console.log(`\n${ok} OK, ${ko + 1} KO`); });

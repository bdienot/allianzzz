/*
 * content.js
 * Point d'entrée : démarrage (profil, boîtes) et aiguillage vers la classe de la page visitée.
 * Hraesvelg
 **********************************************************************/

// Constantes partagées : js/donnees/constantes.js (chargé avant les classes)
const VERSION = chrome.runtime.getManifest().version;
// profil du joueur connecté, partagé par toutes les classes (créé au démarrage)
var monProfil = null;
// Présentation affichée une fois par version (version du manifeste)
const NOUVEAUTES = [
    "Allianzzz 1.0.0 : première version",
    "Bandeau à droite : demandes de convois, armée, historique TDC et préférences",
    "Menu Fourmilière : entrée « Synthèse » (ressources, constructions, armée, historique TDC)",
    "Page Commerce : demandes de convois de l'alliance, enregistrées sur son forum",
    "Préférences → Mes données : export et import de l'historique TDC et de l'historique de l'armée"
];

// une erreur dans un module ne doit pas empêcher les autres de s'afficher
const securiser = (nom, action) => {
    try{
        return action();
    }catch(erreur){
        console.warn("Allianzzz : erreur dans " + nom, erreur);
    }
};
const sansErreur = (promesse, nom) => Promise.resolve(promesse).catch((erreur) => {
    console.warn("Allianzzz : chargement impossible (" + nom + ")", erreur);
    return null;
});

/**
* Pages du jeu enrichies par l'extension : la première route dont le test réussit est exécutée.
* `creer` reçoit les boîtes partagées {comptePlus}.
*/
const ROUTES = [
    {test : (uri) => uri === "/fourmiliere.php", creer : () => new PageFourmiliere()},
    {test : (uri) => uri === "/Reine.php", creer : (b) => new PageReine(b.comptePlus)},
    {test : (uri) => uri === "/construction.php", creer : (b) => new PageConstruction(b.comptePlus)},
    {test : (uri) => uri === "/laboratoire.php", creer : (b) => new PageLaboratoire(b.comptePlus)},
    {test : (uri) => uri === "/Ressources.php", creer : (b) => new PageRessource(b.comptePlus)},
    {test : (uri) => uri === "/Armee.php", creer : (b) => new PageArmee(b.comptePlus)},
    {test : (uri) => uri === "/commerce.php", creer : (b) => new PageCommerce(b.comptePlus)},
    {test : (uri) => uri === "/messagerie.php", creer : () => new PageMessagerie()},
    {test : (uri) => (uri === "/alliance.php" && location.search === "") || uri === "/chat.php", creer : () => new PageChat()},
    {test : () => location.href.indexOf("/alliance.php?forum_menu") > 0, creer : () => new PageForum()},
    {test : () => location.href.indexOf("/alliance.php?Membres") > 0, creer : () => new PageAlliance()},
    {test : (uri) => location.href.indexOf("/Membre.php?Pseudo") > 0 || uri === "/Membre.php", creer : () => new PageProfil()},
    {test : (uri) => uri === "/classementAlliance.php" && !!Dom.extractUrlParams()["alliance"], creer : () => new PageDescription()},
    {test : () => location.href.indexOf("/ennemie.php?Attaquer") > 0 || location.href.indexOf("/ennemie.php?annuler") > 0, creer : (b) => new PageAttaquer(b.comptePlus)},
    {test : (uri) => uri === "/ennemie.php" && location.search === "", creer : () => new PageEnnemie()}
];

/**
* Réglages des bibliothèques : langue française, formats de tri des tableaux.
*/
function configurerBibliotheques()
{
    numeral.locale("fr");
    moment.locale("fr");
    DataTable.ext.type.order["quantite-grade-pre"] = (d) => parseInt(d.replace(/\s/g, ""));
    DataTable.ext.type.order["moment-D MMM YYYY-pre"] = (d) => moment(d.replace(".", ""), "D MMM YYYY", "fr", true).unix();
    DataTable.ext.type.order["time-unformat-pre"] = (d) => Temps.timeToInt(d);
    // styles DataTables limités aux tableaux d'Allianzzz (css/datatables.css, classe « o_dt », cf. outils/limiter-css.js) :
    // le conteneur de chaque tableau et les menus de boutons ajoutés à <body> portent cette classe
    DataTable.Dom.on("preInit.dt", (e, reglages) => reglages.tableWrapper.classList.add("o_dt"));
    DataTable.Buttons.defaults.dom.collection.container.className += " o_dt";
    DataTable.ext.buttons.collection.backgroundClassName = "dt-button-background o_dt";
}

/**
* Gestionnaires communs à toutes les pages (les onclick inline ne voient pas les classes de l'extension : monde isolé).
*/
function brancherGestionnaires()
{
    // boutons de navigation vers les pages du jeu (passent par un vrai lien pour que Fourmizzz le complète)
    $(document).on("click", "[data-o-href]", (e) => {
        Jeu.naviguer($(e.currentTarget).attr("data-o-href"));
        return false;
    });
    $(document).on("click", "[data-o-action='majMembresAlliance']", () => {
        Alliance.mettreAJourDepuisPage();
        return false;
    });
}

/**
* Nouveautés de la version, présentées une fois après chaque mise à jour (pas à la première installation) ;
* toujours avec forcer (bouton des préférences).
*/
function afficherNouveautes(forcer = false)
{
    const CLE_VERSION = "allianzzz_derniereVersionVue", vue = localStorage.getItem(CLE_VERSION);
    if(vue === VERSION && !forcer) return;
    localStorage.setItem(CLE_VERSION, VERSION);
    if(vue == null && !localStorage.getItem(STOCKAGE.PARAMETRE) && !forcer) return;
    $.toast({
        heading : `Allianzzz mis à jour (v${Texte.echapper(VERSION)})`,
        text : NOUVEAUTES.map((n) => Texte.echapper(n)),
        hideAfter : false,
        allowToastClose : true,
        position : {top : 30, right : 100},
        icon : "info"
    });
}

/**
* Services partagés par les pages : membres de l'alliance, historique TDC, forum de l'alliance.
*/
function demarrerServices()
{
    Alliance.recupererMembres().catch((erreur) => console.warn("Allianzzz : impossible de charger les membres d'alliance :", erreur));
    window.historiqueGlobal = new Historique();
    window.historiqueGlobal.analyserMessagerie(location.pathname === "/messagerie.php").catch((erreur) => console.warn("Allianzzz : impossible de charger l'historique TDC :", erreur));
    // une seule instance du client du forum pour toutes les pages
    window.forumGlobal = new ForumAlliance();
}

/**
* Outils présents sur toutes les pages : dock, horloge, boîte Compte+, entrée « Synthèse » du menu.
*
* @return {Object} boîtes partagées {comptePlus}
*/
function afficherOutils()
{
    securiser("dock", () => new Dock().afficher());
    securiser("horloge", () => HorlogeJeu.afficher());
    securiser("stocks", () => Production.enrichirBulleStocks());
    securiser("nouveautés", afficherNouveautes);
    const boites = {comptePlus : new BoiteComptePlus()};
    securiser("boîte compte plus", () => boites.comptePlus.afficher());
    securiser("menu Synthèse", () => MenuSynthese.afficher());
    return boites;
}

/**
* Enrichit la page du jeu visitée (table ROUTES).
*
* @param {Object} boites boîtes partagées {comptePlus}
*/
function enrichirPage(boites)
{
    const uri = location.pathname;
    // la synthèse garde 2 min ce qu'elle lit sur ces pages : on l'oublie quand on les visite
    if(/^\/(Ressources|Reine|construction|laboratoire)\.php$/.test(uri)) securiser("cache synthèse", () => SyntheseFourmiliere.oublierPage(uri.substring(1)));
    const route = ROUTES.find((r) => r.test(uri));
    if(route) securiser("page " + uri, () => route.creer(boites).executer());
    securiser("troupes dehors", () => TroupesDehors.surveiller());
    // composition des chasses et attaques à côté des lignes du jeu (Armee.php les annote après sa propre lecture)
    if(uri !== "/Armee.php") securiser("lignes des sorties", () => VueArmee.annoterLignes());
}

/**
* Démarrage, si le joueur est connecté : profil, puis (dès que constructions et recherches sont connues) outils et page.
*/
function demarrer()
{
    if(!$("#pseudo").length || !$("#pseudo").text().trim() || $(".boite_connexion_titre:first").text() === "Connexion") return;
    configurerBibliotheques();
    monProfil = new Joueur({pseudo : $("#pseudo").text()});
    monProfil.getParametre();
    // couleurs du thème (variables CSS --o-*) pour toutes les vues de l'extension
    securiser("thème", () => Boite.appliquerTheme());
    // coordonnées et id du joueur : complétés en arrière-plan via l'API si inconnus (l'affichage ne les attend pas)
    sansErreur(monProfil.getProfilCourant(), "profil").then((profil) => {
        if(profil) securiser("profil", () => monProfil.chargerProfil(profil));
    });
    Promise.all([sansErreur(monProfil.getConstruction(), "constructions"), sansErreur(monProfil.getLaboratoire(), "recherches")]).then(([constructions, recherches]) => {
        if(constructions) securiser("constructions", () => monProfil.chargerConstruction(constructions, false));
        if(recherches) securiser("recherches", () => monProfil.chargerRecherche(recherches, false));
        if(constructions || recherches) securiser("sauvegarde profil", () => monProfil.sauvegarder());
        demarrerServices();
        brancherGestionnaires();
        enrichirPage(afficherOutils());
    }).catch((erreur) => console.error("Allianzzz : erreur lors de l'initialisation", erreur));
}

demarrer();

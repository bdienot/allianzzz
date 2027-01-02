/*
 * content.js
 * Point d'entrée : démarrage (profil, boîtes) et aiguillage vers la classe de la page visitée.
 * Hraesvelg
 **********************************************************************/

// Constantes partagées : js/donnees/constantes.js (chargé avant les classes)
// version affichée, la même que celle des boutiques
const VERSION = chrome.runtime.getManifest().version;
// profil du joueur connecté, partagé par toutes les classes (créé au démarrage)
var monProfil = null;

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
    // synthèse : fourmiliere.php#o_synthese (ou #o_armee, #o_historique) ; sans ce marqueur, la page du jeu reste intacte
    {test : (uri) => uri === "/fourmiliere.php" && PageFourmiliere.demandee(), creer : () => new PageFourmiliere()},
    {test : (uri) => uri === "/Reine.php", creer : (b) => new PageReine(b.comptePlus)},
    {test : (uri) => uri === "/construction.php", creer : (b) => new PageConstruction(b.comptePlus)},
    {test : (uri) => uri === "/laboratoire.php", creer : (b) => new PageLaboratoire(b.comptePlus)},
    {test : (uri) => uri === "/Ressources.php", creer : (b) => new PageRessource(b.comptePlus)},
    {test : (uri) => uri === "/Armee.php", creer : (b) => new PageArmee(b.comptePlus)},
    {test : (uri) => uri === "/commerce.php", creer : (b) => new PageCommerce(b.comptePlus)},
    {test : () => location.href.indexOf("/alliance.php?forum_menu") > 0, creer : () => new PageForum()},
];

/**
* Réglages des bibliothèques : langue française.
*/
function configurerBibliotheques()
{
    numeral.locale("fr");
    moment.locale("fr");
}

/**
* Gestionnaires communs à toutes les pages (les onclick inline ne voient pas les classes de l'extension : monde isolé).
*/
function brancherGestionnaires()
{
    // boutons de navigation vers les pages du jeu (passent par un vrai lien pour que Fourmizzz le complète)
    // seulement dans ce que l'extension ajoute (id ou classe o_…) : un attribut data-o-href venu du jeu est ignoré
    $(document).on("click", "[data-o-href]", (e) => {
        if(!$(e.currentTarget).closest("[id^='o_'], [class^='o_'], [class*=' o_']").length) return;
        Jeu.naviguer($(e.currentTarget).attr("data-o-href"));
        return false;
    });
    // liens de l'extension qui ne sont pas des boutons (titre de la boîte Alliance) : Entrée ou Espace au clavier
    $(document).on("keydown", "[data-o-href][role='link']", (e) => {
        if(e.key !== "Enter" && e.key !== " ") return;
        $(e.currentTarget).trigger("click");
        return false;
    });
    $(document).on("click", "[data-o-action='majMembresAlliance']", () => {
        Alliance.mettreAJourDepuisPage();
        return false;
    });
}

/**
* Services partagés par les pages : membres de l'alliance, historique TDC, forum de l'alliance.
*/
function demarrerServices()
{
    // liste relue après l'affichage de la boîte : redessinée pour montrer tout de suite les nouvelles données
    securiser("page des membres", () => Alliance.suivrePageMembres());
    Alliance.recupererMembres().then(() => Alliance.relus && window.boiteComptePlus?.afficherMembresAlliance?.())
        .catch((erreur) => console.warn("Allianzzz : impossible de charger les membres d'alliance :", erreur));
    window.historiqueGlobal = new Historique();
    // un compteur de non lus qui monte avance la lecture de la messagerie
    securiser("non lus", () => AnalyseMessagerie.suivreNonLus());
    // après une réinstallation, la messagerie est relue en entier (Donnees.verifierInstallation)
    Donnees.verifierInstallation().catch((erreur) => console.warn("Allianzzz : installation non vérifiée :", erreur))
        .then(() => window.historiqueGlobal.analyserMessagerie(location.pathname === "/messagerie.php"))
        .catch((erreur) => console.warn("Allianzzz : impossible de charger l'historique TDC :", erreur));
    // une seule instance du client du forum pour toutes les pages
    window.forumGlobal = new ForumAlliance();
}

/**
* Outils présents sur toutes les pages : dock, boîte Compte+, entrée « Synthèse » du menu.
*
* @return {Object} boîtes partagées {comptePlus}
*/
function afficherOutils()
{
    securiser("dock", () => new Dock().afficher());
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
    if(uri === "/fourmiliere.php") securiser("adresse synthèse", () => PageFourmiliere.suivreAdresse());
    const route = ROUTES.find((r) => r.test(uri));
    if(route) securiser("page " + uri, () => route.creer(boites).executer());
    securiser("troupes dehors", () => TroupesDehors.surveiller());
    sansErreur(ForumConvois.suivreStockage(), "stockage sur le forum");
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
        securiser("niveaux inconnus", () => monProfil.noterNiveaux());
        demarrerServices();
        brancherGestionnaires();
        enrichirPage(afficherOutils());
    }).catch((erreur) => console.error("Allianzzz : erreur lors de l'initialisation", erreur));
}

demarrer();

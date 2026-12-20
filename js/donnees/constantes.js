/*
 * donnees/constantes.js
 * Constantes partagées par tout le projet : noms et caractéristiques du jeu (constructions, recherches, unités, chasse),
 * images, notifications, dates. Chargé avant les classes : tout fichier peut les utiliser.
 * Hraesvelg
 **********************************************************************/

const CONSTRUCTION = ["Champignonnière", "Entrepôt de Nourriture", "Entrepôt de Matériaux", "Couveuse", "Solarium", "Laboratoire", "Salle d'analyse", "Salle de combat", "Caserne", "Dôme", "Loge Impériale", "Etable à pucerons", "Etable à cochenilles"];
const RECHERCHE = ["Technique de ponte", "Bouclier Thoracique", "Armes", "Architecture", "Communication avec les animaux", "Vitesse de chasse", "Vitesse d'attaque", "Génétique", "Acide", "Poison"];
// Indices des niveaux du joueur (niveauConstruction / niveauRecherche), dans l'ordre de CONSTRUCTION / RECHERCHE
const CONSTR = {CHAMPIGNONNIERE : 0, ENTREPOT_NOURRITURE : 1, ENTREPOT_MATERIAUX : 2, COUVEUSE : 3, SOLARIUM : 4, LABORATOIRE : 5, SALLE_ANALYSE : 6, SALLE_COMBAT : 7, CASERNE : 8, DOME : 9, LOGE : 10, ETABLE_PUCERONS : 11, ETABLE_COCHENILLES : 12};
const RECH = {PONTE : 0, BOUCLIER : 1, ARMES : 2, ARCHITECTURE : 3, COMMUNICATION : 4, VITESSE_CHASSE : 5, VITESSE_ATTAQUE : 6, GENETIQUE : 7, ACIDE : 8, POISON : 9};
// Nombre de types d'unités du jeu (tableaux d'armée : indices 0 à 13 dans l'ordre de NOM_UNITE)
const NB_UNITES = 14;
const NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine", "Soldate Naine", "Naine d’Élite", "Jeune Soldate", "Soldate", "Concierge", "Concierge d’Élite", "Artilleuse", "Artilleuse d’Élite", "Soldate d’Élite", "Tank", "Tank d’Élite", "Tueuse", "Tueuse d’Élite"];
const NOM_UNITES = ["Ouvrières", "Jeunes Soldates Naines", "Soldates Naines", "Naines d’Élite", "Jeunes Soldates", "Soldates", "Concierges", "Concierges d’Élite", "Artilleuses", "Artilleuses d’Élite", "Soldates d’Élite", "Tanks", "Tanks d’Élite", "Tueuses", "Tueuses d’Élite"];
/**
* Numéro dans NOM_UNITE (0 : Ouvrière) d'un libellé d'unité lu dans le jeu, au singulier ou au pluriel ; -1 si inconnu.
* Le jeu n'écrit pas toujours une unité de la même façon (« Naine d’Élite », « Soldates d'Elites ») : accents,
* apostrophes, casse et « s » du pluriel sont ignorés.
*/
const indiceNomUnite = (() => {
    const cle = (texte) => String(texte == null ? "" : texte).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[’‘`´]/g, "'").toLowerCase().replace(/s\b/g, "").replace(/\s+/g, " ").trim();
    const cles = NOM_UNITE.map(cle);
    return (libelle) => cles.indexOf(cle(libelle));
})();
const NOM_RAC_UNITE = ["Ouvrière", "JSN", "SN", "NE", "JS", "S", "C", "CE", "A", "AE", "SE", "Tk", "TkE", "Tu", "TuE"];
const TEMPS_UNITE = [60, 300, 450, 570, 740, 1000, 1410, 1410, 1440, 1520, 1450, 1860, 1860, 2740, 2740];
const COUT_UNITE = [5, 16, 20, 26, 30, 36, 70, 100, 30, 34, 44, 100, 150, 80, 90];

const VIE_UNITE = [-1, 8, 10, 13, 16, 20, 30, 40, 10, 12, 27, 35, 50, 50, 55];
const ATT_UNITE = [-1, 3, 5, 7, 10, 15, 1, 1, 30, 35, 24, 55, 80, 50, 55];
const DEF_UNITE = [-1, 2, 4, 6, 9, 14, 25, 35, 15, 18, 23, 1, 1, 50, 55];
// Smileys du chat et de la messagerie : addRaccourciSmiley est une fonction du jeu, appelée par js/pont.js
const SMILEYS = [
    ["ant_pouce", "ant_smile", "ant_biggrin", "ant_laugh", "ant_tongue", "ant_bye", "ant_cool", "ant_interest", "ant_angel", "ant_smug", "ant_nudgewink", "ant_blink", "ant_unsure", "ant_shy", "ant_oh", "ant_sleep", "ant_sad", "ant_mad", "ant_doctor"],
    ["doctor", "borg", "pirate", "sick2", "asian", "dunce", "canadian", "captain", "police", "santa", "cook", "farmer", "smurf", "gangster", "king", "king2", "pixie", "pirate2", "pirate3", "warrior", "card", "egypt", "fool", "hat"],
    ["dead", "inv", "stretcher", "blue", "sick", "love", "cupid", "diablo", "crossbones", "fish", "cupid2", "construction", "flower", "drinks", "burp", "rain", "surf", "baloon", "sleep2", "rip", "scooter", "moto"],
    ["whip", "shades", "kiss", "boxer", "gun", "bross", "whistling", "showoff", "noel_vache", "app", "book", "cake", "dance", "harhar", "juggle", "worthy", "fishing", "stereo", "music", "prison", "piece"],
    ["noel_etoile", "noel_snowman10", "noel_snowman11", "noel_cadeau3", "noel_vache", "santa", "noel_pere", "noel_santa", "noel_bougie", "noel_chien2", "noel_chapeau", "noel_cadeau", "noel_sapin3", "noel_snowman4", "noel_snowman3", "noel_chaussette", "noel_flocon", "noel_snowman5", "noel_sapin2", "noel_snowman8", "noel_bonnet", "noel_renne", "noel_renne3"],
    ["dollar", "ninja", "bat", "whistles", "showoff2", "barbarian", "magi", "prof", "witch", "pirate4", "bicycle", "scooter2", "police2", "dragon", "panic", "dog", "plane"]
];
const listeSmileys = (noms) => "<img src='images/carte/rien.gif' width='1' height='39'>\n" + noms.map((nom) => `<img src='images/smiley/${nom}.gif' data-o-jeu='["addRaccourciSmiley","message","${nom}"]'>`).join("\n");
const [LISTESMILEY1, LISTESMILEY2, LISTESMILEY3, LISTESMILEY4, LISTESMILEY5, LISTESMILEY6] = SMILEYS.map(listeSmileys);
// Image diverses de fourmizzz
const IMG_POMME = "<img src='images/icone/icone_pomme.gif' alt='Nourriture' class='o_vAlign' height='18' title='Consommation Journalière' />";
const IMG_MAT = "<img src='images/icone/icone_bois.gif' alt='Materiaux' height='18'/>";
const IMG_VIE = "<img src='images/icone/icone_coeur.gif' class='o_vAlign' height='18' width='18'/>";
const IMG_ATT = "<img src='images/icone/icone_degat_attaque.gif'  alt='Dégâts en attaque :' class='o_vAlign'height='18' title='Dégâts en attaque :' />";
const IMG_DEF = "<img src='images/icone/icone_degat_defense.gif' alt='Dégâts en défense :' class='o_vAlign' height='18' title='Dégâts en défense :' />";
// Image pour l'extension
const IMG_COPIER = chrome.runtime.getURL("images/copy.png");
const IMG_DOWN = chrome.runtime.getURL("images/down.png");
const IMG_UP = chrome.runtime.getURL("images/up.png");

// Clés du stockage du navigateur (localStorage, sauf mention) ; à lire et écrire avec Donnees.lireStockage / ecrireStockage pour le JSON
const STOCKAGE = {
    JOUEUR : "allianzzz_joueur",                          // niveaux et données du joueur connecté (Joueur, page fourmilière)
    PARAMETRE : "allianzzz_parametre",                    // préférences de l'extension
    EVOLUTION : "allianzzz_evolution",                    // évolutions en cours suivies par le Compte+
    ALLIANCE : "allianzzz_alliance",                      // membres de l'alliance (cache)
    HISTORIQUE : "allianzzz_historique",                  // historique TDC : chrome.storage.local, suffixé par le serveur (StockageHistorique)
    HISTORIQUE_ANALYSE : "allianzzz_historique_derniereAnalyse",
    HISTORIQUE_CONVERSATIONS : "allianzzz_historique_conversations",
    CHASSE_ANNULATION_ECHEC : "allianzzz_chasseAnnulationEchec" // sessionStorage
};
const TOAST_ERROR = {heading : "Erreur", icon : "error"};
const TOAST_SUCCESS = {heading : "Succès", icon : "success"};
const TOAST_WARNING = {heading : "Attention", icon : "warning"};
const TOAST_INFO = {heading : "Information", icon : "info"};
// effets d'apparition et de disparition des boîtes (rang enregistré dans les préférences ; images : Effet.IMAGES)
const EFFET = ["Aucun", "Store", "Rebond", "Pince", "Chute", "Explosion", "Fondu", "Pliage", "Éclat", "Bouffée", "Pulsation", "Échelle", "Secousse", "Agrandissement", "Glissement"];
const LIEU = { TERRAIN: 0, DOME: 1, LOGE: 2 };

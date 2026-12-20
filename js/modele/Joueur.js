/*
 * modele/Joueur.js
 * Modèle d'un joueur (et du joueur connecté, monProfil) : niveaux, paramètres, profil et temps de parcours.
 * Hraesvelg
 **********************************************************************/

/**
* Classe pour creer et gérer un joueur
*
* @class Joueur
*/
class Joueur
{
    constructor(parametres)
    {
        /**
        * id du joueur
        */
        this._id = parametres["id"] || -1;
        /**
        * pseudo du joueur
        */
        this._pseudo = parametres["pseudo"];
        /**
        * abscisse du joueur
        */
        this._x = parametres["x"] || -1;
        /**
        * ordonnée du joueur
        */
        this._y = parametres["y"] || -1;
        this._terrain = parametres["terrain"] || -1;
        this._niveauRecherche = parametres["niveauRecherche"] || new Array(10).fill(-1);
        this._technologie = parametres["technologie"] || -1;
        this._niveauConstruction = parametres["niveauConstruction"] || new Array(13).fill(-1);
        this._fourmiliere = parametres["fourmiliere"] || -1;
        this._mv = parametres["mv"] || false;
        /**
        * Préférence du joueur.
        *
        * @private
        * @property _parametre
        * @type Object
        */
        this._parametre = {};
        // parametres style des boites
        this._parametre["couleur1"] = new Parametre("couleur1", "Couleur de fond", "color", "#d7c384");
        this._parametre["couleur2"] = new Parametre("couleur2", "Couleur secondaire", "color", "#c9ad63");
        this._parametre["couleur3"] = new Parametre("couleur3", "Couleur bordure", "color", "#bd8d46");
        this._parametre["couleurTexte"] = new Parametre("couleurTexte", "Couleur du texte", "color", "#000000");
        this._parametre["couleurTitre"] = new Parametre("couleurTitre", "Couleur des titres", "color", "#787423");
        this._parametre["dockPosition"] = new Parametre("dockPosition", "Position des outils", "select", 0, ["Droite", "Bas"]);
        this._parametre["dockVisible"] = new Parametre("dockVisible", "Outils toujours visible ?", "checkbox", true);
        this._parametre["boiteShow"] = new Parametre("boiteShow", "Effet appariation des boites", "select", 0, EFFET);
        this._parametre["boiteHide"] = new Parametre("boiteHide", "Effet disparition des boites", "select", 0, EFFET);
        // parametres utilitaires
        this._parametre["rappelConvois"] = new Parametre("rappelConvois", "Rappel des demandes de convois sous les membres", "checkbox", true);
        // parametres armée
        this._parametre["uniteSonde"] = new Parametre("uniteSonde", "Sonde vers l'ennemi", "number", 0);
        // parametre divers
        this._parametre["couleurChat"] = new Parametre("couleurChat", "Couleur chat", "color", "#000000");
        this._parametre["couleurMessagerie"] = new Parametre("couleurMessagerie", "Couleur messagerie", "color", "#000000");
        this._parametre["affectationRessource"] = new Parametre("affectationRessource", "Affectation des ressources", "select", 0, ["Non", "Materiaux", "Nourriture", "Ratio"]);
        this._parametre["ratioRecolte"] = new Parametre("ratioRecolte", "Part en nourriture (%) pour le ratio", "number", 50);
        return this;

    }
    get id() { return this._id; }
    set id(newId) { this._id = newId; }
    get pseudo() { return this._pseudo; }
    set pseudo(newPseudo) { this._pseudo = newPseudo; }
    get x() { return this._x; }
    set x(newX) { this._x = newX; }
    get y() { return this._y; }
    set y(newY) { this._y = newY; }
    get terrain() { return this._terrain; }
    set terrain(newTerrain) { this._terrain = newTerrain; }
    get niveauRecherche() { return this._niveauRecherche; }
    set niveauRecherche(newNiveau) { this._niveauRecherche = newNiveau; }
    get technologie() { return this._technologie; }
    set technologie(newTechnologie) { this._technologie = newTechnologie; }
    get niveauConstruction() { return this._niveauConstruction; }
    set niveauConstruction(newNiveau) { this._niveauConstruction = newNiveau; }
    get fourmiliere() { return this._fourmiliere; }
    set fourmiliere(newFourmiliere) { this._fourmiliere = newFourmiliere; }
    get mv() { return this._mv; }
    set mv(newMV) { this._mv = newMV; }
    /**
    * Renvoie les paramètres de l'extension (Parametre par clé).
    *
    * @method parametre
    * @return {Object} paramètres par clé.
    */
    get parametre() { return this._parametre; }
    toJSON()
    {
        return {id : this._id, pseudo : this._pseudo, x : this._x, y : this._y, terrain : this._terrain, mv : this._mv, niveauConstruction : this._niveauConstruction, niveauRecherche : this._niveauRecherche};
    }
    estJoueurCourant()
    {
        return this._pseudo === monProfil.pseudo;
    }
    /**
    * Icône d'attaque cliquable vers la page d'attaque d'un joueur (comme en Compte+).
    * Le lien mène au profil ; le clic résout l'identifiant via l'API (voir activerLiensAttaque).
    */
    static lienAttaque(pseudo)
    {
        return `<a href="Membre.php?Pseudo=${encodeURIComponent(pseudo)}" class="o_lienAttaque" data-pseudo="${Texte.echapper(pseudo)}" title="Attaquer cette fourmilière">${IMG_ATT}</a>`;
    }
    /**
    * Clic sur une icône de Joueur.lienAttaque : identifiant lu dans l'export de l'API, puis navigation
    * par un vrai lien (que le jeu complète). En cas d'échec, le lien mène au profil.
    */
    static activerLiensAttaque()
    {
        $(document).off("click.o_lienAttaque").on("click.o_lienAttaque", ".o_lienAttaque", (e) => {
            e.preventDefault();
            const lien = e.currentTarget;
            ApiFourmizzz.joueur($(lien).attr("data-pseudo")).then((joueur) => {
                Jeu.naviguer(joueur && joueur.id ? `ennemie.php?Attaquer=${joueur.id}&lieu=1` : lien.getAttribute("href"));
            }, () => Jeu.naviguer(lien.getAttribute("href")));
        });
    }
    /**
    * Règle de portée du jeu : un joueur peut attaquer une cible dont le terrain est compris
    * entre la moitié du sien plus 1 et le triple du sien moins 1 (bornes incluses).
    *
    * @static
    * @param {Number} terrainAttaquant
    * @param {Number} terrainCible
    * @return {Boolean}
    */
    static estAPortee(terrainAttaquant, terrainCible)
    {
        // de 50 % (inclus) à 300 % (exclu) du terrain de l'attaquant
        return terrainCible * 2 >= terrainAttaquant && terrainCible < terrainAttaquant * 3;
    }
    /**
    * Le joueur courant peut attaquer ce joueur.
    */
    estAttaquable()
    {
        return Joueur.estAPortee(Jeu.terrain, this._terrain);
    }
    /**
    * Ce joueur peut attaquer le joueur courant.
    */
    estAttaquant()
    {
        return Joueur.estAPortee(this._terrain, Jeu.terrain);
    }
    getTDP()
    {
        return this._niveauConstruction[CONSTR.COUVEUSE] + this._niveauConstruction[CONSTR.SOLARIUM] + this._niveauRecherche[RECH.PONTE];
    }
    getTempsParcours(x = monProfil.x, y = monProfil.y)
    {
        return Trajet.temps(this._niveauRecherche[RECH.VITESSE_ATTAQUE], this._x, this._y, x, y);
    }
    /**
    * Temps de trajet vers un joueur (ou tout objet {x, y}).
    */
    getTempsParcours2(joueur)
    {
        return this.getTempsParcours(joueur.x, joueur.y);
    }
    getParametre()
    {
        let data = {};
        try{
            data = Donnees.lireStockage(STOCKAGE.PARAMETRE, {});
        }catch(erreur){
            console.warn("Allianzzz : paramètres enregistrés illisibles, valeurs par défaut utilisées.", erreur);
        }
        // valeurs enregistrées ou importées : seules celles valables pour leur paramètre sont reprises (les autres, et les
        // paramètres qui n'existent plus, sont ignorés : la valeur par défaut reste)
        if(!data || typeof data !== "object" || Array.isArray(data)) data = {};
        for(const cle of Object.keys(data)){
            if(!Object.prototype.hasOwnProperty.call(this._parametre, cle)) continue;
            const valeur = this._parametre[cle].normaliser(data[cle]);
            if(valeur !== undefined) this._parametre[cle].valeur = valeur;
            else console.warn(`Allianzzz : préférence « ${cle} » invalide, valeur par défaut utilisée.`);
        }
        return this;
    }
    /**
    * Données du joueur courant enregistrées (coordonnées, niveaux, et ce qu'y ajoute la synthèse de la fourmilière).
    *
    * @static
    * @return {Object} objet vide si rien n'est enregistré ou si l'enregistrement est illisible
    */
    static lireStockage()
    {
        return Donnees.lireStockage(STOCKAGE.JOUEUR, {});
    }
    /**
    * Enregistre le profil (id, coordonnées, niveaux) en gardant les autres données enregistrées.
    *
    * @method sauvegarder
    * @param {Object} complements données ajoutées à l'enregistrement (informations de la synthèse
    * de la fourmilière : alliance, état…), sans effet sur le profil en mémoire
    */
    sauvegarder(complements = {})
    {
        const nouvellesDonnees = JSON.parse(JSON.stringify(this, ["id", "x", "y", "niveauConstruction", "niveauRecherche"]));
        return Donnees.ecrireStockage(STOCKAGE.JOUEUR, {...Joueur.lireStockage(), ...complements, ...nouvellesDonnees});
    }
    getProfil()
    {
        // export public de l'API (mis à jour toutes les heures) : plus fiable que l'analyse de Membre.php
        return ApiFourmizzz.joueur(this._pseudo).then((joueur) => joueur || {introuvable : true}, (erreur) => {
            console.warn("Allianzzz : profil de " + this._pseudo + " indisponible.", erreur);
            return null;
        });
    }
    getProfilCourant()
    {
        // si on est le joueur courant on a peut etre les infos dans le storage
        if(monProfil.pseudo === this._pseudo){
            // si on est le joueur courant on regarde dans le localstorage
            let data = Joueur.lireStockage();
            // Si des données sont deja presente et à jour on les charges
            if(data.hasOwnProperty("id") && data.hasOwnProperty("x") && data.hasOwnProperty("y")){
                this._id = data.id;
                this._x = data.x;
                this._y = data.y;
            }
        }
        // sinon
        if(Number(this._x) === -1 || Number(this._y) === -1 || Number(this._id) === -1)
            return this.getProfil();
        return null;
    }
    /**
    * Charge le résultat de getProfil() : joueur de l'export de l'API, {introuvable : true} ou null (API indisponible).
    *
    * @return {Boolean} faux si le joueur n'existe pas
    */
    chargerProfil(joueur)
    {
        // API indisponible : on garde les données connues
        if(joueur == null)
            return true;
        if(joueur.introuvable)
            return false;
        this._id = joueur.id;
        this._x = joueur.x;
        this._y = joueur.y;
        this._mv = joueur.onHoliday;
        this._terrain = joueur.field;
        this._fourmiliere = joueur.buildingScore;
        this._technologie = joueur.technologyScore;
        if(monProfil.pseudo === this._pseudo)
            this.sauvegarder();
        return true;
    }
    /**
    * Niveaux enregistrés pour cle ("niveauConstruction" ou "niveauRecherche") ; s'ils sont inconnus,
    * requête de la page du jeu qui les donne.
    *
    * @private
    * @return {Object|null} requête jQuery de la page, null si les niveaux sont connus
    */
    _niveauxEnregistres(cle, page)
    {
        const data = Joueur.lireStockage();
        if(data.hasOwnProperty(cle))
            this[cle] = data[cle];
        if(this[cle].every((elt) => {return Number(elt) === -1}))
            return $.ajax({url : location.origin + "/" + page});
        return null;
    }
    /**
    * Récupére les niveaux des constructions du joueur ainsi que la construction en cours.
    *
    * @method getConstruction
    */
    getConstruction()
    {
        return this._niveauxEnregistres("niveauConstruction", "construction.php");
    }
    /**
    * Récupére les niveaux des recherches du joueur ainsi que la recherche en cours.
    *
    * @method getLaboratoire
    */
    getLaboratoire()
    {
        return this._niveauxEnregistres("niveauRecherche", "laboratoire.php");
    }
    /**
    * Niveaux lus dans les lignes d'amélioration d'une page construction.php ou laboratoire.php.
    *
    * @static
    * @param {Object} page objet jQuery de la page
    * @param {Array} niveaux tableau à compléter (une case par ligne de la page)
    * @return {Array} niveaux
    */
    static lireNiveaux(page, niveaux)
    {
        page.find(".ligneAmelioration").each((i, elt) => {niveaux[i] = parseInt($(elt).find(".niveau_amelioration").text().split(" ")[1]);});
        return niveaux;
    }
    /**
    * Sur construction.php ou laboratoire.php : relit les niveaux affichés et les enregistre s'ils ont changé.
    *
    * @param {String} cle "niveauConstruction" ou "niveauRecherche"
    * @param {Integer} nombre nombre de constructions ou de recherches
    */
    majNiveauxPage(cle, nombre)
    {
        const niveaux = Joueur.lireNiveaux($(document), new Array(nombre));
        if(niveaux.join(",") !== this[cle].join(",")){
            this[cle] = niveaux;
            this.sauvegarder();
        }
        return this;
    }
    /**
    * Lit une page construction.php ou laboratoire.php : niveaux, et évolution en cours (« - Nom se termine… »),
    * enregistrée avec sa date de fin si aucune n'est déjà connue.
    *
    * @private
    * @param {String|Object} html page
    * @param {String} cle "niveauConstruction" ou "niveauRecherche"
    * @param {String} evolution "construction" ou "recherche" : clés evolution, exp… et start… de la boîte Compte+
    * @param {String} fin texte qui suit le nom de l'évolution en cours
    * @param {Function} nom mise en forme du nom enregistré
    * @param {Boolean} enregistrer faux si l'appelant enregistre lui-même le profil ensuite
    */
    _chargerPageNiveaux(html, cle, evolution, fin, nom, enregistrer)
    {
        const parsed = typeof html === "string" ? Dom.parseHtml(html) : $(html);
        Joueur.lireNiveaux(parsed, this[cle]);
        const ligne = parsed.find("#centre strong").text(),
            enCours = ligne.substring(2, ligne.indexOf(fin) - 1),
            time = Temps.secondesRestantes(ligne);
        // si une évolution est en cours, les données expirent à sa fin : enregistrée comme le fait la boîte Compte+
        // (BoiteComptePlus.sauvegarder), sur une instance lue depuis le stockage (celle de la page n'existe pas encore)
        if(enCours){
            const boite = new BoiteComptePlus(), suffixe = evolution.charAt(0).toUpperCase() + evolution.substring(1);
            if(!boite[evolution]){
                boite[evolution] = nom(enCours);
                boite["exp" + suffixe] = moment().add(time, 's');
                boite["start" + suffixe] = moment();
                boite.sauvegarder();
            }
        }
        if(enregistrer) this.sauvegarder();
        return this;
    }
    /**
    * @param {Boolean} enregistrer faux si l'appelant enregistre lui-même le profil ensuite
    */
    chargerConstruction(html, enregistrer = true)
    {
        return this._chargerPageNiveaux(html, "niveauConstruction", "construction", "se termine", (texte) => texte.substr(0, 1).toUpperCase() + texte.substr(1), enregistrer);
    }
    /**
    * @param {Boolean} enregistrer faux si l'appelant enregistre lui-même le profil ensuite
    */
    chargerRecherche(html, enregistrer = true)
    {
        return this._chargerPageNiveaux(html, "niveauRecherche", "recherche", "termin", (texte) => texte, enregistrer);
    }
    static rechercher(elt)
    {
        // recherche dans l'export public de l'API (résultat interprété par Dom.extraitRecherche)
        return ApiFourmizzz.rechercher(elt);
    }
}

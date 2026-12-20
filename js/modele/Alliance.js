/*
 * modele/Alliance.js
 * Modèle d'une alliance : membres, terrain et portée d'attaque des membres.
 * Hraesvelg
 **********************************************************************/

/**
* Classe pour creer et gérer une alliance
*
* @class Alliance
*/
class Alliance
{
    constructor(parametres)
    {
        /**
        * tag de l'alliance
        */
        this._tag = parametres["tag"];
        /**
        * nom de l'alliance
        */
        this._nom = parametres["nom"] || "";
        /**
        * terrain globale de l'alliance
        */
        this._terrain = parametres["terrain"] || -1;
        this._fourmiliere = parametres["fourmiliere"] || -1;
        this._technologie = parametres["technologie"] || -1;
        /**
        * liste des joueurs
        */
        this._joueurs = {};
        if(parametres.hasOwnProperty("joueurs"))
            for(let pseudo in parametres["joueurs"])
                this._joueurs[pseudo] = new Joueur(parametres["joueurs"][pseudo]);
    }
    get tag() { return this._tag; }
    set tag(newTag) { this._tag = newTag; }
    get nom() { return this._nom; }
    set nom(newNom) { this._nom = newNom; }
    get terrain() { return this._terrain; }
    set terrain(newTerrain) { this._terrain = newTerrain; }
    get joueurs() { return this._joueurs; }
    set joueurs(newJoueurs) { this._joueurs = newJoueurs; }
    calculTerrain()
    {
        this._terrain = Object.keys(this._joueurs).reduce((acc, key) => {return acc + this._joueurs[key].terrain;}, 0);
        return this._terrain;
    }
    calculTechnologie()
    {
        this._technologie = Object.keys(this._joueurs).reduce((acc, key) => {return acc + this._joueurs[key].technologie;}, 0);
        return this._technologie;
    }
    calculFourmiliere()
    {
        this._fourmiliere = Object.keys(this._joueurs).reduce((acc, key) => {return acc + this._joueurs[key].fourmiliere;}, 0);
        return this._fourmiliere;
    }
    /**
    * Lit les membres du tableau #tabMembresAlliance de la page (alliance.php?Membres ou classementAlliance.php)
    * et, sans Compte+, remplace le terrain des joueurs attaquables par un lien d'attaque et marque ceux qui peuvent nous attaquer.
    * Colonnes à partir de celle du pseudo : pseudo, défense, terrain, attaque, technologie, fourmilière.
    *
    * @param {Integer} colonnePseudo indice de la colonne du pseudo (3 sur alliance.php, 2 sur classementAlliance.php)
    */
    lireTableauMembres(colonnePseudo)
    {
        const joueurs = {};
        $("#tabMembresAlliance tr:gt(0)").each((i, elt) => {
            const cellule = (decalage) => $(elt).find(`td:eq(${colonnePseudo + decalage})`), pseudo = cellule(0).text();
            if(!pseudo) return;
            joueurs[pseudo] = new Joueur({
                pseudo : pseudo,
                terrain : Alliance.entier(cellule(2).text()),
                fourmiliere : Alliance.entier(cellule(5).text()),
                technologie : Alliance.entier(cellule(4).text())
            });
            if(!Jeu.comptePlus && !joueurs[pseudo].estJoueurCourant()){
                if(joueurs[pseudo].estAttaquable())
                    cellule(3).html(Joueur.lienAttaque(pseudo));
                if(joueurs[pseudo].estAttaquant())
                    cellule(1).html(IMG_DEF);
            }
        });
        this._joueurs = joueurs;
        Joueur.activerLiensAttaque();
        return this;
    }
    /**
    * Nombre entier affiché par le jeu, séparateurs de milliers compris (« 12 345 », « 1.234 », espace insécable) ;
    * 0 si la cellule n'en contient pas.
    *
    * @static
    */
    static entier(texte)
    {
        return parseInt(String(texte == null ? "" : texte).replace(/\D/g, ""), 10) || 0;
    }
    toJSON()
    {
        return {tag : this._tag, joueurs : this._joueurs, terrain : this._terrain, technologie : this._technologie, fourmiliere : this._fourmiliere};
    }
    /**
     * Récupère les membres de l'alliance depuis alliance.php
     */
    static recupererMembres(forcer = false)
    {
        const defer = $.Deferred();
        // pas plus d'une mise à jour par heure (appelé à chaque chargement de page)
        if (!forcer) {
            try {
                const cache = Donnees.lireStockage(STOCKAGE.ALLIANCE, {});
                if (cache.membres && cache.timestamp && Date.now() - new Date(cache.timestamp).getTime() < 3600 * 1000) {
                    defer.resolve(cache.membres);
                    return defer.promise();
                }
            } catch (e) {}
        }
        // la page alliance.php donne l'activité des membres ; si elle n'est pas accessible on se replie sur l'API
        Alliance._recupererMembresPage().then((membres) => defer.resolve(membres), (erreur) => {
            Alliance.recupererMembresApi().then((membres) => defer.resolve(membres), () => defer.reject(erreur));
        });
        return defer.promise();
    }

    /**
     * Récupère les membres de l'alliance depuis l'export public de l'API (sans l'activité des membres).
     */
    static async recupererMembresApi()
    {
        const tag = Jeu.alliance;
        if (!tag) throw new Error("Le joueur n'a pas d'alliance");
        const membres = {};
        for (const joueur of await ApiFourmizzz.membres(tag)) {
            const membre = {
                pseudo: joueur.pseudo,
                rang: joueur.grade || "",
                terrain: joueur.field,
                etat: joueur.isBanned ? "Bannie" : (joueur.onHoliday ? "Vacances" : ""),
                colo: joueur.masterPlayerId ? "<span title='Colonisé'>⛓</span> " : "",
                technologie: joueur.technologyScore,
                fourmiliere: joueur.buildingScore,
                defense: false,
                attaque: false
            };
            const terrainJoueur = parseInt(monProfil.terrain);
            if (terrainJoueur > 0) {
                membre.defense = Joueur.estAPortee(joueur.field, terrainJoueur);
                membre.attaque = Joueur.estAPortee(terrainJoueur, joueur.field);
            }
            membres[joueur.pseudo] = membre;
        }
        Donnees.ecrireStockage(STOCKAGE.ALLIANCE, {membres: membres, timestamp: new Date().toISOString(), source: "api"});
        return membres;
    }

    /**
     * Récupère les membres de l'alliance depuis la page alliance.php
     */
    static _recupererMembresPage()
    {
        const defer = $.Deferred();

        $.post(`${location.origin}/alliance.php?Membres`, {
            xajax: "membre",
            xajaxr: new Date().getTime()
        }, function(data) {
            try {
                const page = $(data).find('cmd[t="alliance"]').html();

                if (!page) {
                    defer.reject("Aucune page trouvée");
                    return;
                }

                const membres = Alliance.analyserMembres(page);

                // Sauvegarder dans localStorage
                Donnees.ecrireStockage(STOCKAGE.ALLIANCE, {
                    membres: membres,
                    timestamp: new Date().toISOString()
                });

                defer.resolve(membres);
            } catch (error) {
                console.warn("Allianzzz : erreur lors de la récupération des membres d'alliance :", error);
                defer.reject(error);
            }
        }).fail(function(xhr, status, error) {
            console.warn("Allianzzz : erreur AJAX :", status, error);
            defer.reject(error);
        });

        return defer.promise();
    }

    /**
     * Analyse le HTML des membres d'alliance
     */
    static analyserMembres(pageHtml)
    {
        const array = [];
        const headers = [];

        // Récupérer les en-têtes
        const page = typeof pageHtml === "string" ? Dom.parseHtml(pageHtml) : $(pageHtml);
        page.find('#tabMembresAlliance th').each(function(index, item) {
            if ($(item).html() !== "") {
                headers[index] = $(item).text();
            } else {
                headers[index] = index;
            }
        });

        headers.splice(6, 0, 'new');

        // Analyser chaque ligne de membre
        const trElements = page.find('#tabMembresAlliance tr').has('td');

        trElements.each(function(rowIndex, row) {
            const arrayItem = {};
            arrayItem.colo = "";

            $('td', $(row)).each(function(index, item) {
                const cont = $(item).html();
                const text = $(item).text();

                if (cont.match(/Colonisé/)) {
                    arrayItem.colo = cont;
                } else if (cont.match(/Actif/)) {
                    arrayItem.etat = "Actif";
                } else if (cont.match(/Inactif depuis 3 jours/)) {
                    arrayItem.etat = "Inactif depuis 3 jours";
                } else if (cont.match(/Inactif depuis 10 jours/)) {
                    arrayItem.etat = "Inactif depuis 10 jours";
                } else if (cont.match(/Vacances/)) {
                    arrayItem.etat = "Vacances";
                } else if (cont.match(/Bannie/)) {
                    arrayItem.etat = "Bannie";
                } else {
                    arrayItem[headers[index]] = cont;
                }
            });
            array.push(arrayItem);
        });

        // Transformer en format standardisé
        const membres = {};
        $.each(array, function(index, ligne) {
            const membre = {
                pseudo: $(ligne.Pseudo).filter('a').text(),
                rang: ligne.Rang,
                terrain: ligne.Terrain,
                etat: ligne.etat,
                colo: ligne.colo,
                technologie: ligne.Technologie,
                fourmiliere: ligne.Fourmiliere,
                defense: false,
                attaque: false
            };

            // Calculer les possibilités d'attaque/défense
            if (ligne.Terrain && monProfil.terrain) {
                // cellule HTML « 12 345 » : texte lu avec numeral (parseInt s'arrêtait à l'espace : 12)
                const terrainMembre = numeral(Texte.texteDe(ligne.Terrain)).value();
                const terrainJoueur = parseInt(monProfil.terrain);
                membre.defense = Joueur.estAPortee(terrainMembre, terrainJoueur);
                membre.attaque = Joueur.estAPortee(terrainJoueur, terrainMembre);
            }

            membres[membre.pseudo] = membre;
        });

        return membres;
    }

    /**
     * Charge les membres depuis localStorage
     */
    static chargerMembres()
    {
        try {
            const data = Donnees.lireStockage(STOCKAGE.ALLIANCE, {});
            return data.membres || {};
        } catch (error) {
            console.warn("Allianzzz : erreur lors du chargement des membres d'alliance :", error);
            return {};
        }
    }

    /**
     * Force la mise à jour des membres depuis la page actuelle
     */
    static mettreAJourDepuisPage()
    {
        try {
            // Vérifier si la session est expirée
            if ($('body').text().includes('Session expirée') || $('body').text().includes('Merci de vous reconnecter')) {
                return {};
            }

            // Chercher le tableau des membres directement
            const tableMembres = $('#tabMembresAlliance');

            if (tableMembres.length === 0) {
                return {};
            }

            const membres = Alliance.analyserMembres(tableMembres[0].outerHTML);

            // Sauvegarder dans localStorage
            Donnees.ecrireStockage(STOCKAGE.ALLIANCE, {
                membres: membres,
                timestamp: new Date().toISOString()
            });

            // Rafraîchir l'affichage si ComptePlus est disponible
            if (window.boiteComptePlus && typeof window.boiteComptePlus.afficherMembresAlliance === 'function') {
                setTimeout(() => {
                    window.boiteComptePlus.afficherMembresAlliance();
                }, 100);
            }

            return membres;
        } catch (error) {
            console.warn("Allianzzz : erreur lors de la mise à jour depuis la page :", error);
            return {};
        }
    }
}

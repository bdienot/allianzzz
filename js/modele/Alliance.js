/*
 * modele/Alliance.js
 * Membres de l'alliance (page alliance.php, à défaut l'API) et leur portée d'attaque, pour la boîte Compte+.
 * Hraesvelg
 **********************************************************************/

/**
* Membres de l'alliance du joueur (méthodes statiques)
*
* @class Alliance
*/
class Alliance
{
    /**
     * Récupère les membres de l'alliance depuis alliance.php
     */
    static recupererMembres(forcer = false)
    {
        const defer = $.Deferred();
        // joueur sans alliance : rien à lire (aucune requête à chaque page vue)
        const tag = Alliance.tagActuel();
        if (!tag) {
            defer.resolve({});
            return defer.promise();
        }
        // pas plus d'une mise à jour par heure (appelé à chaque chargement de page)
        if (!forcer) {
            try {
                const cache = Donnees.lireStockage(STOCKAGE.ALLIANCE, {});
                // liste lue sur la page avant que le lien d'attaque soit relevé : relue sans attendre l'heure
                const sansLiens = cache.source !== "api" && Object.values(cache.membres || {}).some((m) => m && m.attaque && m.lienAttaque === undefined);
                // liste d'une autre alliance (le joueur en a changé) : relue
                const autreAlliance = cache.tag !== undefined && cache.tag !== tag;
                if (cache.membres && cache.timestamp && !sansLiens && !autreAlliance && Date.now() - new Date(cache.timestamp).getTime() < 3600 * 1000) {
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
     * Tag de l'alliance du joueur, lu dans l'entête du jeu ("" sans alliance).
     */
    static tagActuel()
    {
        return String(Jeu.alliance || "").trim();
    }

    /**
     * Membres enregistrés, s'ils sont ceux de l'alliance actuelle du joueur ({} sans alliance ou après en avoir changé).
     */
    static membresActuels()
    {
        const tag = Alliance.tagActuel();
        if (!tag) return {};
        const data = Donnees.lireStockage(STOCKAGE.ALLIANCE, {});
        return data.tag !== undefined && data.tag !== tag ? {} : (data.membres || {});
    }

    /**
     * Terrain du joueur courant : celui de l'entête du jeu (toujours à jour), à défaut celui du profil enregistré ;
     * 0 s'il est inconnu (le profil vaut -1 tant qu'il n'a pas été chargé depuis l'API).
     */
    static monTerrain()
    {
        const entete = Jeu.terrain, profil = typeof monProfil !== "undefined" && monProfil ? Number(monProfil.terrain) : 0;
        return entete > 0 ? entete : (profil > 0 ? profil : 0);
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
                colo: !!joueur.masterPlayerId,
                technologie: joueur.technologyScore,
                fourmiliere: joueur.buildingScore,
                defense: false,
                attaque: false
            };
            const terrainJoueur = Alliance.monTerrain();
            if (terrainJoueur > 0) {
                membre.defense = Joueur.estAPortee(joueur.field, terrainJoueur);
                membre.attaque = Joueur.estAPortee(terrainJoueur, joueur.field);
            }
            membres[joueur.pseudo] = membre;
        }
        Donnees.ecrireStockage(STOCKAGE.ALLIANCE, {membres: membres, timestamp: new Date().toISOString(), source: "api", tag: Alliance.tagActuel()});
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
                    timestamp: new Date().toISOString(),
                    tag: Alliance.tagActuel()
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
            arrayItem.colo = false;
            // lien « Attaquer cette Fourmilière » du jeu : seul endroit de la page où figure l'identifiant du joueur
            const attaque = ($(row).find("a[href*='ennemie.php?Attaquer=']").attr("href") || "").match(/ennemie\.php\?Attaquer=(\d+)(?:&(?:amp;)?lieu=(\d+))?/);
            arrayItem.lienAttaque = attaque ? `ennemie.php?Attaquer=${attaque[1]}&lieu=${attaque[2] || 1}` : "";

            $('td', $(row)).each(function(index, item) {
                const cont = $(item).html();
                const text = $(item).text();
                // l'état et « Colonisé » sont des icônes du jeu : seuls leurs title/alt sont lus, jamais le texte des
                // cellules (un pseudo « Actifou » ou un grade « En Vacances bientôt » ne sont pas des états)
                const titres = $(item).find("img").map((i, img) => (img.getAttribute("title") || "") + " " + (img.getAttribute("alt") || "")).get().join(" ");

                // l'icône « Colonisé » peut partager la cellule de l'état : les deux sont lus
                if (titres.match(/Colonisé/)) arrayItem.colo = true;
                if (titres.match(/Actif/)) {
                    arrayItem.etat = "Actif";
                } else if (titres.match(/Inactif depuis 3 jours/)) {
                    arrayItem.etat = "Inactif depuis 3 jours";
                } else if (titres.match(/Inactif depuis 10 jours/)) {
                    arrayItem.etat = "Inactif depuis 10 jours";
                } else if (titres.match(/Vacances/)) {
                    arrayItem.etat = "Vacances";
                } else if (titres.match(/Bannie/)) {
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
                lienAttaque: ligne.lienAttaque,
                technologie: ligne.Technologie,
                fourmiliere: ligne.Fourmiliere,
                defense: false,
                attaque: false
            };

            // Calculer les possibilités d'attaque/défense
            const terrainJoueur = Alliance.monTerrain();
            if (ligne.Terrain && terrainJoueur > 0) {
                // cellule HTML « 12 345 » : texte lu avec numeral (parseInt s'arrêtait à l'espace : 12)
                const terrainMembre = numeral(Texte.texteDe(ligne.Terrain)).value();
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

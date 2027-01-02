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
    static async recupererMembres(forcer = false)
    {
        const tag = Alliance.tagActuel();
        if (!tag) return {};
        if (!forcer) {
            try {
                const cache = Donnees.lireStockage(STOCKAGE.ALLIANCE, {});
                const sansLiens = cache.source !== "api" && Object.values(cache.membres || {}).some((m) => m && m.attaque && m.lienAttaque === undefined);
                const autreAlliance = cache.tag !== undefined && cache.tag !== tag;
                if (cache.membres && cache.timestamp && !sansLiens && !autreAlliance && Date.now() - new Date(cache.timestamp).getTime() < Alliance.DUREE_LISTE)
                    return cache.membres;
            } catch (e) {}
        }
        // liste relue : la boîte Alliance, déjà dessinée avec l'ancienne, est à redessiner
        Alliance.relus = true;
        try {
            return await Alliance._recupererMembresPage();
        } catch (erreur) {
            return Alliance.recupererMembresApi();
        }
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
     * Terrain et portée d'un membre de la liste enregistrée, au moment de l'affichage : la liste n'est relue que toutes
     * les dix minutes, alors que le terrain du joueur bouge à chaque chasse. Le joueur a donc le terrain de l'entête du jeu,
     * et la portée des autres est recalculée avec lui (à défaut, celle relevée à la lecture de la liste).
     *
     * @param {String} pseudo
     * @param {Object} membre membre enregistré (terrain : cellule du jeu ou nombre de l'API)
     * @return {Object} {terrain (texte à afficher), attaque, defense}
     */
    static portee(pseudo, membre)
    {
        const mien = Alliance.monTerrain(), moi = typeof monProfil !== "undefined" && !!monProfil && String(pseudo).toLowerCase() === String(monProfil.pseudo).toLowerCase(),
            texte = Texte.texteDe(membre.terrain), lu = numeral(texte).value(), terrain = moi && mien > 0 ? mien : lu;
        // terrain en notation courte (k, M, G, T) à deux décimales ; le nombre entier reste dans « exact » (infobulle)
        const exact = terrain > 0 ? numeral(terrain).format("0,0") : texte, court = terrain >= 1000 ? numeral(terrain).format("0.00 a") : exact;
        if (!(mien > 0) || !(terrain > 0)) return {terrain : court, exact, attaque : !!membre.attaque, defense : !!membre.defense};
        return {terrain : court, exact, attaque : Joueur.estAPortee(mien, terrain), defense : Joueur.estAPortee(terrain, mien)};
    }

    /**
     * Sur la page des membres de l'alliance, la liste enregistrée suit le tableau du jeu : lu dès qu'il est affiché (le
     * jeu le charge à part, ou le remplace quand on change d'onglet), sans requête.
     */
    static suivrePageMembres()
    {
        if (location.pathname !== "/alliance.php") return;
        const lus = new WeakSet();
        let prevu = false;
        const lire = () => {
            prevu = false;
            const table = document.getElementById("tabMembresAlliance");
            if (!table || lus.has(table) || table.querySelectorAll("tr").length < 2) return;
            lus.add(table);
            Alliance.mettreAJourDepuisPage();
        };
        lire();
        new MutationObserver(() => {
            if (prevu) return;
            prevu = true;
            setTimeout(lire, 300);
        }).observe(document.getElementById("alliance") || document.body, {childList : true, subtree : true});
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
    static async _recupererMembresPage()
    {
        const data = await RequeteJeu.fetch({
            type: "post",
            url: `${location.origin}/alliance.php?Membres`,
            data: {xajax: "membre", xajaxr: new Date().getTime()}
        });
        const page = $(data).find('cmd[t="alliance"]').html();
        if (!page) throw new Error("Aucune page trouvée");

        const membres = Alliance.analyserMembres(page);
        // page sans tableau des membres : la liste connue n'est pas remplacée par une liste vide
        if (!Object.keys(membres).length) throw new Error("Aucun membre lu");
        Donnees.ecrireStockage(STOCKAGE.ALLIANCE, {
            membres: membres,
            timestamp: new Date().toISOString(),
            tag: Alliance.tagActuel()
        });
        return membres;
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
                pseudo: Dom.parseHtml("<div>" + (ligne.Pseudo || "") + "</div>").find('a').first().text(),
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
                Toast.afficher({...TOAST_INFO, text : "Ouvrez la page des membres de l'alliance (Alliance → Membres), puis cliquez à nouveau sur « Mettre à jour depuis cette page »."});
                return {};
            }

            const membres = Alliance.analyserMembres(tableMembres[0].outerHTML);
            // tableau en cours de chargement : la liste connue n'est pas remplacée par une liste vide
            if (!Object.keys(membres).length) return {};

            // Sauvegarder dans localStorage
            Donnees.ecrireStockage(STOCKAGE.ALLIANCE, {
                membres: membres,
                timestamp: new Date().toISOString(),
                tag: Alliance.tagActuel()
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
/**
* Durée de validité de la liste des membres enregistrée (ms) : relue en arrière-plan au premier chargement de page qui suit.
*/
Alliance.DUREE_LISTE = 10 * 60 * 1000;

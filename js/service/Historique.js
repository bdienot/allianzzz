/*
 * service/Historique.js
 * Historique TDC : modèle et stockage local des entrées, statistiques et données du graphique.
 **********************************************************************/

/**
 * Classe pour gérer l'historique des TDC (Terrain de Chasse)
 * Stockage local illimité (StockageHistorique : stockage de l'extension), jamais recopié ailleurs.
 * La lecture de la messagerie est faite par AnalyseMessagerie, l'affichage par VueHistorique.
 *
 * @class Historique
 */
class Historique
{
    constructor()
    {
        /**
         * Entrées d'historique TDC (clé : id du sous-message)
         */
        this._tabHistoTdc = {};
        /**
         * Conteneur jQuery où l'historique est affiché (afficherDans)
         */
        this._conteneur = null;
        /**
         * Chargement de l'historique enregistré (afficherDans), fait une seule fois ; null tant qu'il n'est pas lancé
         */
        this._chargement = null;
        /**
         * Historique affiché en dernier dans this._conteneur (évite de tout refaire au retour sur l'onglet)
         */
        this._affiche = null;
        /**
         * Recherche des alliances manquantes déjà lancée à l'affichage
         */
        this._alliancesCherchees = false;
        /**
         * Avancement de la lecture de la messagerie, affiché par la boîte Historique TDC
         */
        this.progression = typeof Progression !== "undefined" ? new Progression() : null;
    }

    /**
     * Analyse la messagerie, puis fusionne les nouvelles entrées avec l'historique enregistré
     *
     * @method analyserMessagerie
     * @param {Boolean} forcer - Analyser même si la dernière analyse est récente (page messagerie)
     * @return {Promise<Object>} Promise résolue avec les données de l'historique
     */
    async analyserMessagerie(forcer = false)
    {
        try {
            return await this._analyser(forcer);
        } finally {
            this.progression?.terminer();
        }
    }

    async _analyser(forcer)
    {
        // Initialiser le tableau des nouvelles données
        this._tabHistoTdc = {};
        this._chargement = null;
        const analyse = new AnalyseMessagerie(this.progression, (entrees) => this._enregistrerLues(entrees)), nouvelles = await analyse.analyserMessagerie(forcer);
        Object.assign(this._tabHistoTdc, nouvelles);
        if (Object.keys(this._tabHistoTdc).length > 0) {
            this.progression?.etape("Enregistrement des rapports");
            // Récupérer les alliances et combiner les données en une seule opération
            try {
                await this._finaliser();
            } catch (erreur) {
                // historique non enregistré : ses conversations ne sont pas retenues, elles seront relues
                console.warn("Allianzzz : historique TDC non enregistré, conversations relues au prochain essai :", erreur);
                AnalyseMessagerie.reessayerBientot();
                return this._tabHistoTdc;
            }
        }
        analyse.enregistrerConversations();
        return this._tabHistoTdc;
    }

    /**
     * Enregistre tout de suite les entrées d'une conversation qui vient d'être lue (sans alliance : _finaliser la complète) :
     * une analyse interrompue par un changement de page garde ce qu'elle a déjà lu. Écritures l'une après l'autre.
     *
     * @private
     * @param {Object} entrees entrées de la conversation (clé : id du sous-message)
     * @return {Promise<Boolean>} vrai une fois les entrées enregistrées (ou s'il n'y en a pas)
     */
    _enregistrerLues(entrees)
    {
        if (!Object.keys(entrees).length) return Promise.resolve(true);
        const nouvelles = Texte.neutraliser(entrees);
        this._ecritures = (this._ecritures || Promise.resolve()).then(() => Donnees.avecVerrou(StockageHistorique._cle(), async () => {
            await StockageHistorique.ecrire(Historique.nettoyer(Historique.fusionner(await this.chargerHistorique(), nouvelles)));
        })).then(() => true, (erreur) => {
            console.warn("Allianzzz : rapports lus non enregistrés pour l'instant :", erreur);
            return false;
        });
        return this._ecritures;
    }

    /**
     * Finalise l'historique : récupère les alliances, combine les données et sauvegarde
     *
     * @private
     * @method _finaliser
     * @return {Promise} Promise résolue quand tout est terminé
     */
    async _finaliser()
    {
        // alliances des cibles (via l'API Fourmizzz)
        await Promise.resolve(this._recupererAlliances()).catch((erreur) => console.warn("Allianzzz : erreur lors de la récupération des alliances :", erreur));
        // les données de la messagerie (neutralisées : jamais de HTML) remplacent TOUJOURS les données enregistrées,
        // déjà neutralisées ; puis l'historique est nettoyé (entrées sans date écartées, champs vides ou obsolètes retirés) :
        // aucune limite de durée ni de nombre
        // lecture, fusion et sauvegarde unique (remplace l'historique enregistré) sous verrou : un autre onglet n'écrit
        // pas l'historique entre la lecture et l'écriture
        const nouvelles = Texte.neutraliser(this._tabHistoTdc);
        await Donnees.avecVerrou(StockageHistorique._cle(), async () => {
            this._tabHistoTdc = Historique.nettoyer(Historique.fusionner(await this.chargerHistorique(), nouvelles));
            await StockageHistorique.ecrire(this._tabHistoTdc);
        });
        this._chargement = Promise.resolve();
        this._rafraichirAffichage();
    }

    /**
     * Fusionne les entrées relues de la messagerie dans l'historique enregistré : une entrée relue remplace l'ancienne,
     * mais garde l'alliance qu'avait la cible à l'époque (la relecture ne connaît que son alliance actuelle, ou aucune
     * si l'API ne répond pas).
     *
     * @static
     * @param {Object} enregistre historique enregistré
     * @param {Object} nouvelles entrées relues
     * @return {Object} historique fusionné
     */
    static fusionner(enregistre, nouvelles)
    {
        const resultat = {...(enregistre || {})};
        for (const [cle, entree] of Object.entries(nouvelles || {})) {
            const ancienne = resultat[cle];
            resultat[cle] = ancienne && ancienne.alliance && entree ? {...entree, alliance: ancienne.alliance} : entree;
        }
        return resultat;
    }

    /**
     * Récupère les informations d'un joueur
     *
     * @private
     * @method _getInfosJoueur
     * @param {String} pseudo - Pseudo du joueur
     * @return {Promise} Promise avec les infos du joueur
     */
    async _getInfosJoueur(pseudo)
    {
        // alliance issue de l'export public de l'API Fourmizzz
        try {
            const joueur = await ApiFourmizzz.joueur(pseudo);
            return { Alliance: joueur && joueur.alliance ? joueur.alliance : "" };
        } catch (error) {
            console.warn("Allianzzz : erreur lors de la récupération de l'alliance pour", pseudo, ":", error);
            return { Alliance: "" };
        }
    }

    /**
     * Récupère les alliances pour toutes les entrées qui ont une cible
     * (une seule recherche par pseudo, même s'il apparaît dans plusieurs entrées)
     *
     * @private
     * @method _recupererAlliances
     */
    async _recupererAlliances()
    {
        // pseudo -> entrées sans alliance
        const parCible = new Map();
        for (const [msgId, entree] of Object.entries(this._tabHistoTdc)) {
            if (entree.cible && !entree.alliance) {
                if (!parCible.has(entree.cible)) {
                    parCible.set(entree.cible, []);
                }
                parCible.get(entree.cible).push(msgId);
            }
        }
        await Promise.all([...parCible].map(async ([cible, msgIds]) => {
            const infos = await this._getInfosJoueur(cible);
            if (infos && infos.Alliance) {
                msgIds.forEach((msgId) => {
                    if (this._tabHistoTdc[msgId]) {
                        this._tabHistoTdc[msgId].alliance = infos.Alliance;
                    }
                });
            }
        }));
    }

    /**
     * Affiche l'historique dans un conteneur : l'historique enregistré est chargé une seule fois (fusionné avec celui
     * en mémoire), puis affiché ; rien n'est refait si ce conteneur affiche déjà ces données (retour sur l'onglet).
     * Les erreurs sont signalées dans la console : la promesse n'est jamais rejetée.
     *
     * @method afficherDans
     * @param {String|jQuery} conteneur - Sélecteur ou objet jQuery
     * @return {Promise<Historique>} this, une fois l'historique affiché
     */
    async afficherDans(conteneur)
    {
        const $conteneur = $(conteneur);
        try {
            if (!this._chargement) {
                this._chargement = this.chargerHistorique().then((enregistre) => {
                    this._tabHistoTdc = { ...this._tabHistoTdc, ...enregistre };
                });
            }
            await this._chargement;
            const dejaAffiche = this._conteneur && this._conteneur[0] === $conteneur[0] && this._affiche === this._tabHistoTdc && $conteneur.find("#o_histo").length;
            if (!dejaAffiche) {
                this._conteneur = $conteneur;
                this._rendre();
            }
        } catch (erreur) {
            this._chargement = null;
            console.warn("Allianzzz : erreur lors de l'affichage de l'historique :", erreur);
        }
        return this;
    }

    /**
     * Affiche l'historique en mémoire dans this._conteneur : HTML inséré, filtres et graphique initialisés,
     * alliances manquantes recherchées (une seule fois par instance).
     *
     * @private
     * @method _rendre
     */
    _rendre()
    {
        this._affiche = this._tabHistoTdc;
        const vue = new VueHistorique(this);
        this._conteneur.html(vue.genererHTML(Object.values(this._tabHistoTdc)));
        if (!this._alliancesCherchees) {
            this._alliancesCherchees = true;
            Promise.resolve(this._recupererAlliances()).catch((erreur) => console.warn("Allianzzz : erreur lors de la récupération des alliances :", erreur));
        }
        vue.initialiser();
    }

    /**
     * Rafraîchit l'affichage de l'historique TDC s'il est visible, avec l'historique en mémoire (sans relire le stockage)
     *
     * @private
     * @method _rafraichirAffichage
     */
    _rafraichirAffichage()
    {
        const historique = this._conteneur ? this : (window.historiqueGlobal || this);
        const conteneur = historique._conteneur || $("#o_histo").parent();
        if (conteneur.length && conteneur.is(":visible")) {
            historique._tabHistoTdc = this._tabHistoTdc;
            historique._chargement = Promise.resolve();
            historique._conteneur = conteneur;
            try {
                historique._rendre();
            } catch (erreur) {
                console.warn("Allianzzz : erreur lors de l'affichage de l'historique :", erreur);
            }
        }
    }

    /**
     * Charge l'historique complet depuis le stockage local (StockageHistorique)
     *
     * @method chargerHistorique
     * @return {Promise<Object>} Données d'historique
     */
    async chargerHistorique()
    {
        // métadonnées écrites par une version de développement : ignorées ; entrées illisibles (sans type ou sans date
        // lisible, par exemple venues d'un ancien import) : ignorées, elles empêcheraient l'affichage
        const { timestamp, serveur, ...historique } = await StockageHistorique.lire();
        return Object.fromEntries(Object.entries(historique).filter(([, entree]) => Donnees.entreeTdcValide(entree)));
    }

    /**
     * Prépare les données pour le graphique d'évolution
     * (seuls les butins, vols et chasses réussies changent le terrain ; un champ qte absent vaut 0)
     *
     * @method preparerDonneesGraphique
     * @param {Array} entrees - Liste des entrées d'historique
     * @return {Object} séries du graphique (solde : [instant, terrain] ; butin, vol, chasse : {x, y, entree})
     */
    preparerDonneesGraphique(entrees)
    {
        // Récupérer le TDC actuel depuis les données du joueur
        const tdcActuel = this.getTdcActuel();
        // séries de points (dans l'ordre de traitement d'un même instant) et sens de la variation du terrain
        const series = [
            {cle: "butin", type: "Butin", libelle: "Butin", signe: 1},
            {cle: "vol", type: "Vol", libelle: "Vol", signe: -1},
            {cle: "chasse", type: "Chasse", libelle: "Chasse réussie", signe: 1}
        ];
        const serieDe = (entree) => entree.type === "Chasse" && entree.resultat !== "réussie" ? null : series.find((s) => s.type === entree.type);

        // TDC d'origine : TDC actuel moins tous les événements ; événements groupés par instant
        let tdcOrigine = tdcActuel;
        let premier = Infinity;
        const groupes = {};
        entrees.forEach((entree) => {
            const timestamp = new Date(entree.date).getTime();
            if (timestamp < premier) {
                premier = timestamp;
            }
            const serie = serieDe(entree);
            if (!serie) {
                return;
            }
            tdcOrigine -= serie.signe * (entree.qte || 0);
            if (!groupes[timestamp]) {
                groupes[timestamp] = {butin: [], vol: [], chasse: []};
            }
            groupes[timestamp][serie.cle].push(entree);
        });

        const resultat = {solde: [], butin: [], vol: [], chasse: [], tdcActuel, tdcOrigine};

        // Point de départ (TDC d'origine), une minute avant le premier événement de l'historique
        // (minimum calculé au fil de l'eau : Math.min(...temps) dépasse la pile au-delà d'environ 100 000 entrées)
        if (premier !== Infinity) {
            resultat.solde.push([premier - 60000, tdcOrigine]);
        }

        let soldeActuel = tdcOrigine;
        Object.keys(groupes).map(Number).sort((a, b) => a - b).forEach((timestamp) => {
            series.forEach((serie) => {
                const liste = groupes[timestamp][serie.cle];
                const qte = liste.reduce((somme, e) => somme + (e.qte || 0), 0);
                if (qte > 0) {
                    soldeActuel += serie.signe * qte;
                    const premiere = liste[0];
                    resultat[serie.cle].push({
                        x: timestamp,
                        y: soldeActuel,
                        qte: qte,
                        type: serie.cle,
                        entree: {
                            type: serie.libelle,
                            qte: qte,
                            cible: premiere.cible || 'N/A',
                            alliance: premiere.alliance || null,
                            lieu: premiere.lieu || null
                        }
                    });
                    resultat.solde.push([timestamp, soldeActuel]);
                }
            });
        });
        return resultat;
    }

    /**
     * Récupère le TDC actuel depuis les données du joueur
     *
     * @method getTdcActuel
     * @return {Number} TDC actuel en cm²
     */
    getTdcActuel()
    {
        try {
            // le terrain affiché dans l'en-tête du jeu (le profil enregistré ne le garde pas)
            return Jeu.terrain > 0 ? Jeu.terrain : 0;
        } catch (error) {
            console.warn("Allianzzz : erreur lors de la récupération du TDC actuel :", error);
            return 0;
        }
    }

    /**
     * Obtient les statistiques de l'historique
     *
     * @method getStatistiques
     * @param {Array} entrees - Entrées à résumer (par défaut : l'historique en mémoire)
     * @return {Object} Statistiques de l'historique
     */
    getStatistiques(entrees = null)
    {
        const liste = entrees || Object.values(this._tabHistoTdc);
        const stats = {
            totalButin: 0,
            totalVol: 0,
            totalChasse: 0,
            soldeTotal: 0,
            attaques: 0,
            attaquesReussies: 0,
            attaquesEchouees: 0,
            chasses: 0,
            chassesReussies: 0,
            chassesEchouees: 0,
            rebellions: 0,
            invasions: 0,
            invasionsRepoussees: 0,
            invasionsEchouees: 0,
            totalFourmisTuees: 0,
            totalEnnemisTues: 0,
            totalTrophees: 0
        };

        liste.forEach((entree) => Historique._compter(stats, entree));
        return stats;
    }

}
/**
* Champs écrits par les anciennes versions et jamais relus : retirés des entrées stockées.
*/
Historique.CHAMPS_OBSOLETES = ["armeeAttaque", "armeeDefense", "trophies", "butins", "vol", "ressourcesPillees", "expeditions",
    "dateOriginale", "detailsRecuperes", "messageId", "degatsNous", "degatsNousBonus", "degatsEnnemi", "degatsEnnemiBonus"];
/**
* Résultat d'une entrée favorable au joueur : true, false, ou null si le type n'a pas de résultat à juger.
* (attaque et chasse : réussie ; invasion : repoussée ; vol : jamais ; butin et rébellion : toujours)
*/
Historique.estFavorable = function(entree)
{
    switch (entree.type) {
        case "Attaque":
        case "Chasse":
            return entree.resultat === "réussie";
        case "Invasion":
            return entree.resultat === "repoussée";
        case "Vol":
            return false;
        case "Butin":
        case "Rébellion":
            return true;
        default:
            return null;
    }
};
/**
* Statistiques : compteurs de terrain (champ, sens) et de résultats (total, favorables, défavorables) par type.
*/
Historique.STATS_TERRAIN = {"Butin": ["totalButin", 1], "Vol": ["totalVol", -1], "Chasse": ["totalChasse", 1]};
Historique.STATS_RESULTAT = {
    "Attaque": ["attaques", "attaquesReussies", "attaquesEchouees"],
    "Chasse": ["chasses", "chassesReussies", "chassesEchouees"],
    "Invasion": ["invasions", "invasionsRepoussees", "invasionsEchouees"]
};
/**
* Ajoute une entrée aux statistiques (getStatistiques).
*/
Historique._compter = function(stats, entree)
{
    const terrain = Historique.STATS_TERRAIN[entree.type];
    if (terrain) {
        const qte = entree.qte || 0;
        stats[terrain[0]] += qte;
        stats.soldeTotal += terrain[1] * qte;
    }
    const resultat = Historique.STATS_RESULTAT[entree.type];
    if (resultat) {
        stats[resultat[0]]++;
        stats[Historique.estFavorable(entree) ? resultat[1] : resultat[2]]++;
    }
    if (entree.type === "Rébellion") {
        stats.rebellions++;
    }
    // statistiques de combat
    stats.totalFourmisTuees += entree.fourmisTuees || 0;
    stats.totalEnnemisTues += entree.ennemisTues || 0;
    stats.totalTrophees += entree.trophees || 0;
};
/**
* Copie allégée d'une entrée : sans les champs obsolètes ni les champs vides (0, "", [], null).
* Tous les lecteurs lisent un champ absent comme 0 / vide. Sont toujours gardés : type, date, et qte des
* butins, vols et chasses.
*/
Historique.alleger = function(entree)
{
    const resultat = {};
    const avecQte = ["Butin", "Vol", "Chasse"].includes(entree.type);
    for (const [cle, valeur] of Object.entries(entree)) {
        const vide = valeur === "" || valeur === 0 || valeur === null || valeur === undefined || (Array.isArray(valeur) && valeur.length === 0);
        const toujours = cle === "type" || cle === "date" || (cle === "qte" && avecQte);
        if ((toujours || !vide) && !Historique.CHAMPS_OBSOLETES.includes(cle)) {
            resultat[cle] = valeur;
        }
    }
    if (avecQte && resultat.qte === undefined) {
        resultat.qte = 0;
    }
    return resultat;
};
/**
* Nettoie l'historique, sans aucune limite de durée ni de nombre : toutes les entrées sont gardées indéfiniment,
* triées de la plus récente à la plus ancienne et allégées. Seules les entrées sans date lisible sont écartées
* (elles fausseraient la chronologie).
*/
Historique.nettoyer = function(historique)
{
    const resultat = {};
    Object.entries(historique)
        .map(([cle, entree]) => [cle, entree, entree && typeof entree === "object" ? new Date(entree.date).getTime() : NaN])
        .filter(([cle, entree, temps]) => !Number.isNaN(temps))
        .sort((a, b) => b[2] - a[2])
        .forEach(([cle, entree]) => {
            resultat[cle] = Historique.alleger(entree);
        });
    return resultat;
};

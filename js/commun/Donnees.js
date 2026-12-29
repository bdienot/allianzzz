/*
 * commun/Donnees.js
 * Données enregistrées par l'extension : préfixe unique, export et import.
 **********************************************************************/

/**
* Toutes les clés enregistrées par l'extension commencent par « allianzzz_ ».
* - Stockage du site (localStorage, sessionStorage), propre à chaque serveur du jeu : préférences, caches, états en cours.
* - Stockage de l'extension (chrome.storage.local) : historique TDC et historique de l'armée, une clé par serveur.
*   Il est lié à l'extension installée : une extension installée depuis un autre dossier repart sans lui.
*   exporter() les écrit dans un fichier, importer() les ajoute à ce qui est déjà enregistré, sans rien remplacer.
*
* @class Donnees
*/
class Donnees
{
    /**
    * Serveur du jeu de la page (S1, S2…).
    */
    static get serveur()
    {
        return location.hostname.split(".")[0].toUpperCase();
    }
    /**
    * Valeur enregistrée en JSON dans un stockage du navigateur (localStorage par défaut).
    * Renvoie `defaut` si la clé est absente ou si son contenu est illisible.
    *
    * @param {String} cle clé, voir STOCKAGE (donnees/constantes.js)
    * @param {*} defaut
    * @param {Storage} stockage localStorage ou sessionStorage
    */
    static lireStockage(cle, defaut = null, stockage = localStorage)
    {
        try{
            return JSON.parse(stockage.getItem(cle)) ?? defaut;
        }catch(erreur){
            console.warn(`Allianzzz : contenu illisible pour ${cle}.`, erreur);
            return defaut;
        }
    }
    /**
    * Enregistre une valeur en JSON dans un stockage du navigateur (localStorage par défaut).
    *
    * @param {String} cle clé, voir STOCKAGE (donnees/constantes.js)
    * @param {*} valeur
    * @param {Storage} stockage localStorage ou sessionStorage
    */
    static ecrireStockage(cle, valeur, stockage = localStorage)
    {
        stockage.setItem(cle, JSON.stringify(valeur));
    }
    /**
    * Exécute une lecture-modification-écriture d'une ou plusieurs clés du stockage de l'extension sans qu'un autre onglet
    * n'écrive les mêmes clés en même temps (Web Locks, un verrou par clé, pris dans l'ordre alphabétique). Sans Web Locks,
    * l'action est exécutée directement.
    *
    * @param {String|Array} cles clés du stockage de l'extension
    * @param {Function} action () -> Promise
    * @return {Promise} résultat de l'action
    */
    static avecVerrou(cles, action)
    {
        const liste = [...new Set([].concat(cles))].sort();
        if(!liste.length) return Promise.resolve().then(action);
        const [premiere, ...suite] = liste;
        return Donnees.verrouiller("allianzzz_verrou_" + premiere, () => suite.length ? Donnees.avecVerrou(suite, action) : action());
    }
    /**
    * Exécute une action sous un verrou du navigateur (Web Locks), commun à tous les onglets du serveur. Sans Web Locks,
    * l'action est exécutée directement.
    *
    * Sur Firefox, navigator.locks appartient à la page : il ne peut ni appeler une fonction de l'extension ni attendre sa
    * promesse (« Permission denied to access property "then" »). L'action était exécutée, mais son résultat perdu et
    * remplacé par cette erreur. La fonction y est donc exportée vers la page (exportFunction, propre à Firefox), et le
    * verrou est tenu par une promesse de la page jusqu'à la fin de l'action.
    *
    * @param {String} nom nom complet du verrou
    * @param {Function} action () -> Promise
    * @return {Promise} résultat de l'action
    */
    static verrouiller(nom, action)
    {
        if(typeof navigator === "undefined" || !navigator.locks || !navigator.locks.request) return Promise.resolve().then(action);
        if(typeof exportFunction !== "function" || !window.wrappedJSObject) return navigator.locks.request(nom, () => action());
        const page = window.wrappedJSObject;
        return new Promise((resolve, reject) => {
            let commencee = false;
            navigator.locks.request(nom, exportFunction(() => {
                commencee = true;
                let lacher;
                const tenue = new page.Promise(exportFunction((fin) => { lacher = fin; }, page));
                Promise.resolve().then(action).then(resolve, reject).finally(() => lacher());
                return tenue;
            }, page)).then(() => {}, (erreur) => { if(!commencee) reject(erreur); });
        });
    }
    /**
    * Après une réinstallation, le stockage de l'extension repart vide (historique TDC, journal de l'armée) mais le
    * stockage du site garde les marques des conversations déjà lues : la messagerie ne serait jamais relue. Un
    * identifiant d'installation, tiré au premier lancement et rangé dans les deux stockages, le détecte : s'ils
    * diffèrent, les marques (MARQUES_INSTALLATION) sont effacées et la messagerie est relue en entier.
    *
    * @return {Promise<Boolean>} true si les marques ont été effacées
    */
    static verifierInstallation()
    {
        if(!Donnees._extensionDisponible()) return Promise.resolve(false);
        const cle = Donnees.CLE_INSTALLATION;
        return Donnees.avecVerrou(cle, async () => {
            const lu = await chrome.storage.local.get(cle);
            let id = typeof lu[cle] === "string" ? lu[cle] : null;
            if(!id){
                id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
                await chrome.storage.local.set({[cle] : id});
            }
            if(localStorage.getItem(cle) === id) return false;
            Donnees.MARQUES_INSTALLATION().forEach((marque) => localStorage.removeItem(marque));
            localStorage.setItem(cle, id);
            return true;
        });
    }
    /**
    * Le stockage de l'extension est-il disponible ?
    *
    * @private
    */
    static _extensionDisponible()
    {
        return typeof chrome !== "undefined" && !!chrome.storage && !!chrome.storage.local;
    }
    /**
    * Ajoute un historique à celui qui est déjà enregistré : ce qui existe n'est jamais remplacé.
    *
    * @param {String} nom nom de l'historique sans préfixe (« historique_S4 », « armee_S4 »)
    * @param {Object} ajout historique à ajouter
    * @param {Object} existant historique déjà enregistré (ou undefined)
    * @return {Object} {valeur : historique complet, ajouts : nombre d'entrées ajoutées}
    */
    static fusionner(nom, ajout, existant)
    {
        const objet = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
        ajout = objet(ajout);
        existant = objet(existant);
        if(!nom.startsWith("armee_")){
            // historique TDC : entrées rangées par identifiant de message ; une entrée importée illisible est écartée
            const valides = Object.fromEntries(Object.entries(ajout).filter(([, entree]) => Donnees.entreeTdcValide(entree)));
            const valeur = {...valides, ...existant};
            return {valeur, ajouts : Object.keys(valeur).length - Object.keys(existant).length};
        }
        // une sortie est reconnue par son id de sortie OU par le numéro de son rapport (numéro unique du message dans le
        // jeu) : la même chasse peut être connue d'un côté par son rapport seul (relu après une réinstallation) et de
        // l'autre par sa sortie complète (départ, id), sans quoi elle apparaissait deux fois
        const journal = Array.isArray(existant.journal) ? [...existant.journal] : [],
            cles = (e) => [e && e.id ? "s" + e.type + "/" + e.id : null, e && e.rapport ? "r" + e.rapport : null].filter(Boolean),
            index = new Map(), avant = journal.length;
        const indexer = (e) => (cles(e).length ? cles(e) : [JSON.stringify(e)]).forEach((cle) => index.set(cle, e));
        journal.forEach(indexer);
        for(const entree of Array.isArray(ajout.journal) ? ajout.journal : []){
            if(!Donnees.sortieValide(entree)) continue;
            const connue = (cles(entree).length ? cles(entree) : [JSON.stringify(entree)]).map((cle) => index.get(cle)).find(Boolean);
            if(connue){
                // connue par son rapport seul : complétée avec le départ et l'id de la sortie importée
                if(!connue.id && entree.id){
                    for(const champ of ["id", "lancee", "fin", "saisie", "lieu", "cible", "terrain"])
                        if(connue[champ] == null && entree[champ] != null) connue[champ] = entree[champ];
                    indexer(connue);
                }
                continue;
            }
            journal.push(entree);
            indexer(entree);
        }
        const photosImportees = Object.fromEntries(Object.entries(objet(ajout.photos)).filter(([jour, photo]) => Donnees.photoValide(jour, photo)));
        const photos = {...photosImportees, ...objet(existant.photos)};
        return {
            valeur : {...ajout, ...existant, journal, photos},
            ajouts : journal.length - avant + Object.keys(photos).length - Object.keys(objet(existant.photos)).length
        };
    }
    /**
    * Entrée d'historique TDC lisible : un objet avec un type (texte), une vraie date (une date nulle serait lue
    * comme 1970) et, si elle en a une, une quantité numérique (un texte fausserait les sommes du graphique).
    */
    static entreeTdcValide(entree)
    {
        return !!entree && typeof entree === "object" && !Array.isArray(entree) && typeof entree.type === "string" && entree.type !== ""
            && entree.date != null && entree.date !== "" && !Number.isNaN(new Date(entree.date).getTime())
            && (entree.qte == null || (typeof entree.qte === "number" && Number.isFinite(entree.qte)));
    }
    /**
    * Armée (nombre par unité) lisible : un tableau de nombres positifs ou nuls, au plus d'une case par unité.
    */
    static armeeValide(unite)
    {
        return Array.isArray(unite) && unite.length <= NB_UNITES && unite.every((nb) => Number.isFinite(nb) && nb >= 0);
    }
    /**
    * Sortie du journal de l'armée lisible : chasse ou attaque, composition, pertes et armée revenue lisibles ou absentes.
    */
    static sortieValide(entree)
    {
        const facultative = (unite) => unite == null || Donnees.armeeValide(unite);
        return !!entree && typeof entree === "object" && !Array.isArray(entree) && ["chasse", "attaque"].includes(entree.type)
            && facultative(entree.unite) && facultative(entree.pertes) && facultative(entree.apres);
    }
    /**
    * Photo de l'armée lisible : jour AAAA-MM-JJ, et chaque lieu lisible ou absent.
    */
    static photoValide(jour, photo)
    {
        return /^\d{4}-\d{2}-\d{2}$/.test(jour) && !!photo && typeof photo === "object" && !Array.isArray(photo)
            && ["terrain", "dome", "loge", "chasse", "attaque", "colonie"].every((lieu) => photo[lieu] == null || Donnees.armeeValide(photo[lieu]));
    }
    /**
    * Rassemble les données à sauvegarder : les historiques de tous les serveurs et les préférences du serveur courant.
    *
    * @return {Promise<Object>} contenu du fichier d'export
    */
    static async exporter()
    {
        const tout = Donnees._extensionDisponible() ? await chrome.storage.local.get(null) : {}, historiques = {};
        for(const cle of Object.keys(tout)){
            const nom = cle.startsWith(Donnees.PREFIXE) ? cle.slice(Donnees.PREFIXE.length) : "";
            if(Donnees.MOTIF_HISTORIQUE.test(nom)) historiques[nom] = tout[cle];
        }
        const preferences = localStorage.getItem(Donnees.PREFIXE + "parametre");
        return {
            format : Donnees.FORMAT,
            version : Donnees.VERSION_FORMAT,
            date : new Date().toISOString(),
            historiques,
            preferences : preferences ? {[Donnees.serveur] : preferences} : {}
        };
    }
    /**
    * Enregistre l'export dans un fichier, par le téléchargement du navigateur.
    *
    * @return {Promise<Object>} contenu exporté
    */
    static async telecharger()
    {
        const contenu = await Donnees.exporter(),
            url = URL.createObjectURL(new Blob([JSON.stringify(contenu)], {type : "application/json"})),
            lien = document.createElement("a");
        lien.href = url;
        lien.download = "allianzzz-donnees-" + contenu.date.slice(0, 10) + ".json";
        document.body.appendChild(lien);
        lien.click();
        lien.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        return contenu;
    }
    /**
    * Ajoute le contenu d'un fichier d'export aux données enregistrées. Rien n'est remplacé : seules les entrées
    * absentes sont ajoutées, et les préférences ne sont reprises que si aucune n'est enregistrée sur ce serveur.
    * Les textes importés sont neutralisés (le fichier a pu être modifié).
    *
    * @param {Object} contenu contenu d'un fichier produit par exporter()
    * @return {Promise<Object>} {serveurs : {S4 : entrées ajoutées}, preferences : true si reprises}
    */
    static async importer(contenu)
    {
        if(!contenu || contenu.format !== Donnees.FORMAT || typeof contenu.historiques !== "object" || !contenu.historiques)
            throw new Error("ce fichier n'est pas un export d'Allianzzz");
        if(typeof contenu.version === "number" && contenu.version > Donnees.VERSION_FORMAT)
            throw new Error("cet export vient d'une version plus récente d'Allianzzz");
        if(contenu.version !== Donnees.VERSION_FORMAT) throw new Error("ce fichier d'export est d'un format inconnu ou abîmé");
        if(!Donnees._extensionDisponible()) throw new Error("le stockage de l'extension est indisponible");
        const noms = Object.keys(contenu.historiques).filter((nom) => Donnees.MOTIF_HISTORIQUE.test(nom)), serveurs = {};
        // lecture, fusion et écriture sous verrou : un autre onglet n'enregistre pas ces historiques entre-temps
        await Donnees.avecVerrou(noms.map((nom) => Donnees.PREFIXE + nom), async () => {
            const actuelles = await chrome.storage.local.get(noms.map((nom) => Donnees.PREFIXE + nom)), aEcrire = {};
            for(const nom of noms){
                const fusion = Donnees.fusionner(nom, Texte.neutraliser(contenu.historiques[nom]), actuelles[Donnees.PREFIXE + nom]), serveur = nom.split("_")[1];
                serveurs[serveur] = (serveurs[serveur] || 0) + fusion.ajouts;
                if(fusion.ajouts) aEcrire[Donnees.PREFIXE + nom] = fusion.valeur;
            }
            if(Object.keys(aEcrire).length) await chrome.storage.local.set(aEcrire);
        });
        // préférences : celles du serveur courant, si aucune n'est enregistrée, et seulement si c'est bien un objet JSON
        // (chaque valeur est contrôlée à la lecture : Joueur.getParametre)
        let preferences = false;
        const importees = contenu.preferences && contenu.preferences[Donnees.serveur], cle = Donnees.PREFIXE + "parametre";
        if(typeof importees === "string" && localStorage.getItem(cle) === null){
            try{
                const lues = JSON.parse(importees);
                if(lues && typeof lues === "object" && !Array.isArray(lues)){
                    localStorage.setItem(cle, JSON.stringify(Texte.neutraliser(lues)));
                    preferences = true;
                }
            }catch(erreur){ /* préférences illisibles : ignorées */ }
        }
        return {serveurs, preferences};
    }
}
Donnees.PREFIXE = "allianzzz_";
// historiques rangés dans le stockage de l'extension (nom suivi de « _ » et du serveur)
Donnees.MOTIF_HISTORIQUE = /^(historique|armee)_[A-Z0-9]+$/;
Donnees.FORMAT = "allianzzz-donnees";
Donnees.VERSION_FORMAT = 1;
// identifiant d'installation (stockage de l'extension et stockage du site), voir verifierInstallation
Donnees.CLE_INSTALLATION = "allianzzz_installation";
// marques du stockage du site liées au contenu du stockage de l'extension (lues à l'appel : AnalyseMessagerie est chargée après)
Donnees.MARQUES_INSTALLATION = () => [STOCKAGE.HISTORIQUE_CONVERSATIONS, STOCKAGE.HISTORIQUE_ANALYSE, AnalyseMessagerie.CLE_RELECTURE_ARMEE];

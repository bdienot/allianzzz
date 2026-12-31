/*
 * service/ApiFourmizzz.js
 * Client de l'API des exports publics de Fourmizzz (https://www.fourmizzz.fr/developer.php)
 **********************************************************************/

/**
* Accès aux exports publics (joueurs, alliances) publiés chaque heure par Fourmizzz.
*
* - Les fichiers sont mis en cache dans IndexedDB (un fichier joueurs pèse ~8 Mo, sans compression) :
*   on ne retélécharge que lorsqu'une nouvelle version est publiée, et on ne vérifie qu'une fois
*   toutes les 15 minutes au plus (les exports ne changent qu'une fois par heure).
* - Une simple vérification (verifier) ne lit que les métadonnées : le fichier n'est relu que si on en a besoin.
* - Les joueurs du dernier export sont aussi rangés par paquets (store "indexJoueurs", répartis par id et par pseudo) :
*   joueur() et joueurParId() lisent un ou deux petits enregistrements au lieu de tout l'export.
* - Les téléchargements sont sérialisés entre onglets par un verrou Web Locks.
* - Si IndexedDB est indisponible, l'API reste utilisable (sans cache).
*
* @class ApiFourmizzz
*/
class ApiFourmizzz
{
    /**
    * URL d'une route de l'API (le "/" final évite une redirection 301).
    */
    static url(type = "", version = null)
    {
        return `${location.origin}/api/exports/${type ? type + "/" : ""}${version ? "?version=" + version : ""}`;
    }
    /**
    * Requête JSON sur l'API, avec délai maximal ; les erreurs sont toujours un objet {"error": "..."}.
    */
    static async _requete(url, delai = 60000, sansCache = false)
    {
        const controleur = new AbortController(), minuteur = setTimeout(() => controleur.abort(), delai);
        try{
            const reponse = await fetch(url, {credentials : "omit", cache : sansCache ? "no-store" : "default", signal : controleur.signal});
            if(!reponse.ok){
                let message = "HTTP " + reponse.status;
                try{ message += " : " + (await reponse.json()).error; }catch(e){}
                throw new Error(`API Fourmizzz ${url} - ${message}`);
            }
            return await reponse.json();
        }catch(erreur){
            if(erreur.name === "AbortError") throw new Error(`API Fourmizzz ${url} - délai dépassé`);
            throw erreur;
        }finally{
            clearTimeout(minuteur);
        }
    }

    /* ------------------------------------------------------------------
    * Stockage IndexedDB (propre à l'origine, donc à chaque serveur)
    * ------------------------------------------------------------------ */
    static _base()
    {
        if(!ApiFourmizzz._promesseBase){
            const promesse = new Promise((resolve, reject) => ApiFourmizzz._ouvrir(ApiFourmizzz.VERSION_BASE, resolve, reject, () => promesse));
            ApiFourmizzz._promesseBase = promesse;
            promesse.catch(() => {if(ApiFourmizzz._promesseBase === promesse) ApiFourmizzz._promesseBase = null;});
        }
        return ApiFourmizzz._promesseBase;
    }
    /**
    * Ouvre la base. Si elle est déjà dans une version plus récente (autre version de l'extension, onglet resté sur
    * un autre code), elle est ouverte telle quelle : les magasins utilisés ici y existent déjà.
    *
    * @private
    * @param {Integer|null} version version demandée, null pour la version actuelle de la base
    * @param {Function} promesse renvoie la promesse de _base (pour l'oublier quand la connexion est fermée)
    */
    static _ouvrir(version, resolve, reject, promesse)
    {
        const requete = version ? indexedDB.open("allianzzz_api", version) : indexedDB.open("allianzzz_api");
        let attente = null;
        requete.onupgradeneeded = () => {
            const db = requete.result;
            // "cache" : exports et métadonnées ; "indexJoueurs" : joueurs par paquets (voir _ecrireIndexJoueurs)
            for(const store of ["cache", "indexJoueurs"])
                if(!db.objectStoreNames.contains(store)) db.createObjectStore(store);
        };
        requete.onsuccess = () => {
            clearTimeout(attente);
            const db = requete.result;
            // connexion fermée (données du site effacées, autre version...) : on rouvrira au prochain accès
            db.onclose = db.onversionchange = () => {
                try{ db.close(); }catch(e){}
                if(ApiFourmizzz._promesseBase === promesse()) ApiFourmizzz._promesseBase = null;
            };
            resolve(db);
        };
        requete.onerror = (evenement) => {
            clearTimeout(attente);
            if(version && requete.error && requete.error.name === "VersionError"){
                evenement.preventDefault();
                ApiFourmizzz._ouvrir(null, resolve, reject, promesse);
            }else reject(requete.error);
        };
        // un autre onglet garde l'ancienne version ouverte : il la ferme d'habitude aussitôt (onversionchange)
        requete.onblocked = () => {
            attente = setTimeout(() => reject(new Error("mise à niveau de la base bloquée par un autre onglet du jeu (rechargez-le)")), ApiFourmizzz.ATTENTE_BLOCAGE);
        };
    }
    /**
    * Nom et message d'une erreur (une DOMException s'affiche sinon « [object DOMException] » dans la page des extensions).
    */
    static texteErreur(erreur)
    {
        if(!erreur) return "erreur inconnue";
        if(erreur.name === "QuotaExceededError") return "espace de stockage du navigateur plein (" + erreur.message + ")";
        return (erreur.name ? erreur.name + " : " : "") + (erreur.message || String(erreur));
    }
    /**
    * Exécute action(objectStore, transaction) dans une transaction et renvoie le résultat de la requête renvoyée.
    */
    static async _operation(store, mode, action)
    {
        const db = await ApiFourmizzz._base();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(store, mode), requete = action(transaction.objectStore(store), transaction);
            transaction.oncomplete = () => resolve(requete ? requete.result : undefined);
            transaction.onerror = () => reject(transaction.error);
            transaction.onabort = () => reject(transaction.error || new Error("transaction annulée"));
        });
    }
    static lire(store, cle)
    {
        return ApiFourmizzz._operation(store, "readonly", (s) => s.get(cle));
    }
    static ecrire(store, cle, valeur)
    {
        return ApiFourmizzz._operation(store, "readwrite", (s) => s.put(valeur, cle));
    }
    /**
    * Variantes qui ne lèvent jamais d'erreur : le cache est une optimisation, pas une nécessité.
    */
    static async _lireSur(store, cle)
    {
        try{
            return await ApiFourmizzz.lire(store, cle);
        }catch(erreur){
            console.warn("Allianzzz : lecture du cache impossible (" + store + "/" + cle + ") : " + ApiFourmizzz.texteErreur(erreur));
            return undefined;
        }
    }
    static async _existeSur(store, cle)
    {
        try{
            return (await ApiFourmizzz._operation(store, "readonly", (s) => s.count(cle))) > 0;
        }catch(erreur){
            return false;
        }
    }
    static async _ecrireSur(store, cle, valeur)
    {
        try{
            await ApiFourmizzz.ecrire(store, cle, valeur);
            return true;
        }catch(erreur){
            console.warn("Allianzzz : écriture du cache impossible (" + store + "/" + cle + ") : " + ApiFourmizzz.texteErreur(erreur));
            return false;
        }
    }
    /* ------------------------------------------------------------------
    * Verrou inter-onglets (Web Locks)
    * ------------------------------------------------------------------ */
    static _avecVerrou(nom, action)
    {
        return Donnees.verrouiller("allianzzz_api_" + nom, action);
    }

    /* ------------------------------------------------------------------
    * Versions et derniers exports
    * ------------------------------------------------------------------ */
    /**
    * Liste des versions disponibles {players : [...], alliances : [...]}, de la plus récente à la plus ancienne.
    */
    static versions()
    {
        const memo = ApiFourmizzz._memoVersions;
        if(!memo || Date.now() - memo.le > ApiFourmizzz.DELAI_VERIFICATION){
            const promesse = ApiFourmizzz._requete(ApiFourmizzz.url(), 15000, true);
            ApiFourmizzz._memoVersions = {le : Date.now(), promesse : promesse};
            promesse.catch(() => {if(ApiFourmizzz._memoVersions && ApiFourmizzz._memoVersions.promesse === promesse) ApiFourmizzz._memoVersions = null;});
        }
        return ApiFourmizzz._memoVersions.promesse;
    }
    /**
    * Version la plus récente publiée pour un type.
    */
    static async derniereVersionPubliee(type)
    {
        const versions = (await ApiFourmizzz.versions())[type] || [];
        return versions.length ? versions.reduce((max, v) => v > max ? v : max) : null;
    }
    /**
    * Dernier export d'un type, depuis le cache si possible.
    *
    * @return {Promise<Array>}
    */
    static derniere(type)
    {
        const memo = ApiFourmizzz._memo[type];
        if(!memo || Date.now() - memo.le > ApiFourmizzz.DELAI_VERIFICATION){
            const promesse = ApiFourmizzz._charger(type, true);
            ApiFourmizzz._memo[type] = {le : Date.now(), promesse : promesse};
            promesse.catch(() => {if(ApiFourmizzz._memo[type] && ApiFourmizzz._memo[type].promesse === promesse) delete ApiFourmizzz._memo[type];});
        }
        return ApiFourmizzz._memo[type].promesse;
    }
    /**
    * Vérifie si une nouvelle version est publiée et la télécharge si besoin, sans relire le fichier en cache.
    */
    static verifier(type)
    {
        // si les données sont déjà en mémoire dans cet onglet, derniere() fait le même travail sans coût
        if(ApiFourmizzz._memo[type]) return ApiFourmizzz.derniere(type).then(() => undefined);
        return ApiFourmizzz._charger(type, false).then(() => undefined);
    }
    static joueurs()
    {
        return ApiFourmizzz.derniere("players");
    }
    static alliances()
    {
        return ApiFourmizzz.derniere("alliances");
    }
    /**
    * @param {Boolean} avecDonnees si faux, on ne relit pas le fichier en cache (renvoie undefined dans ce cas)
    */
    static async _charger(type, avecDonnees)
    {
        let meta = await ApiFourmizzz._lireSur("cache", "meta:" + type);
        const lireCache = async () => {
            const cache = meta ? await ApiFourmizzz._lireSur("cache", "data:" + type) : undefined;
            if(cache) ApiFourmizzz._versionsDonnees.set(cache, meta.version);
            return cache;
        };
        // vérification récente : rien à demander au serveur
        // (ou téléchargement échoué il y a peu : le cache sert en attendant, sans nouvel essai à chaque appel)
        if(meta && (Date.now() - meta.verifieLe < ApiFourmizzz.DELAI_VERIFICATION || Math.abs(Date.now() - (meta.echecLe || 0)) < ApiFourmizzz.PAUSE_ECHEC)){
            if(!avecDonnees) return undefined;
            const cache = await lireCache();
            if(cache) return cache;
            meta = null;
        }
        // on regarde si une nouvelle version est publiée
        let derniereVersion = null;
        try{
            derniereVersion = await ApiFourmizzz.derniereVersionPubliee(type);
            if(!derniereVersion) throw new Error("Aucun export " + type + " disponible sur ce serveur.");
        }catch(erreur){
            const cache = avecDonnees ? await lireCache() : undefined;
            if(cache || (!avecDonnees && meta)){
                console.warn("Allianzzz : API injoignable, utilisation du cache.", erreur);
                return cache;
            }
            throw erreur;
        }
        if(meta && String(meta.version) === String(derniereVersion)){
            meta.verifieLe = Date.now();
            await ApiFourmizzz._ecrireSur("cache", "meta:" + type, meta);
            if(!avecDonnees) return undefined;
            const cache = await lireCache();
            if(cache) return cache;
        }
        // téléchargement, un seul onglet à la fois
        return ApiFourmizzz._avecVerrou(type, () => ApiFourmizzz._telecharger(type, derniereVersion, avecDonnees));
    }
    static async _telecharger(type, version, avecDonnees = true)
    {
        // un autre onglet a pu télécharger cette version pendant qu'on attendait le verrou
        const meta = await ApiFourmizzz._lireSur("cache", "meta:" + type), lireAncien = async () => {
            const ancien = meta ? await ApiFourmizzz._lireSur("cache", "data:" + type) : undefined;
            if(ancien) ApiFourmizzz._versionsDonnees.set(ancien, meta.version);
            return ancien;
        };
        if(meta && String(meta.version) === String(version)){
            if(avecDonnees){
                const cache = await lireAncien();
                if(cache) return cache;
            }else if(await ApiFourmizzz._existeSur("cache", "data:" + type)) return undefined;
        }
        // l'ancien export (~8 Mo) n'est relu que pour le repli si le téléchargement échoue
        let ancien, donnees;
        try{
            donnees = await ApiFourmizzz._requete(ApiFourmizzz.url(type, version));
        }catch(erreur){
            if(avecDonnees && !ancien) ancien = await lireAncien();
            if(ancien || (!avecDonnees && meta && await ApiFourmizzz._existeSur("cache", "data:" + type))){
                console.warn("Allianzzz : téléchargement de l'export impossible, utilisation du cache.", erreur);
                await ApiFourmizzz._ecrireSur("cache", "meta:" + type, {...meta, echecLe : Date.now()});
                return avecDonnees ? ancien : undefined;
            }
            throw erreur;
        }
        ApiFourmizzz._versionsDonnees.set(donnees, version);
        // écritures indépendantes : un échec (quota...) ne fait pas perdre les données téléchargées
        if(await ApiFourmizzz._ecrireSur("cache", "data:" + type, donnees)
            && await ApiFourmizzz._ecrireSur("cache", "meta:" + type, {version : version, verifieLe : Date.now()})
            && type === "players"){
            try{
                await ApiFourmizzz._ecrireIndexJoueurs(version, donnees);
            }catch(erreur){
                console.warn("Allianzzz : écriture de l'index des joueurs impossible.", erreur);
            }
        }
        return donnees;
    }
    /* ------------------------------------------------------------------
    * Recherches
    * ------------------------------------------------------------------ */
    /**
    * Index construit sur le dernier export ; reconstruit quand derniere() renvoie un nouvel export.
    */
    static _indexer(type, construire)
    {
        const source = ApiFourmizzz.derniere(type), index = ApiFourmizzz._index[type];
        if(!index || index.source !== source){
            const promesse = source.then(construire);
            ApiFourmizzz._index[type] = {source : source, promesse : promesse};
            promesse.catch(() => {if(ApiFourmizzz._index[type] && ApiFourmizzz._index[type].promesse === promesse) delete ApiFourmizzz._index[type];});
        }
        return ApiFourmizzz._index[type].promesse;
    }
    static _indexJoueurs()
    {
        return ApiFourmizzz._indexer("players", (joueurs) => {
            const index = {parPseudo : new Map(), parId : new Map(), parAlliance : new Map(), liste : joueurs};
            for(const joueur of joueurs){
                index.parPseudo.set(joueur.pseudo.toLowerCase(), joueur);
                index.parId.set(joueur.id, joueur);
                if(joueur.alliance){
                    const tag = joueur.alliance.toLowerCase();
                    if(!index.parAlliance.has(tag)) index.parAlliance.set(tag, []);
                    index.parAlliance.get(tag).push(joueur);
                }
            }
            return index;
        });
    }
    static _indexAlliances()
    {
        return ApiFourmizzz._indexer("alliances", (alliances) => {
            const index = {parTag : new Map(), liste : alliances};
            for(const alliance of alliances) index.parTag.set(alliance.tag.toLowerCase(), alliance);
            return index;
        });
    }
    /**
    * Clé de recherche : décodée si elle vient d'une URL, sans espaces autour, en minuscules.
    */
    static cle(texte)
    {
        texte = String(texte == null ? "" : texte);
        try{ texte = decodeURIComponent(texte.replace(/\+/g, " ")); }catch(e){}
        return texte.trim().toLowerCase();
    }
    /**
    * @return {Promise<Object|null>} le joueur de l'export ({id, pseudo, alliance, x, y, field, ...}).
    */
    static async joueur(pseudo)
    {
        const cle = ApiFourmizzz.cle(pseudo);
        return ApiFourmizzz._joueurIndexe("cle", cle, (index) => index.parPseudo.get(cle) || null);
    }
    static async joueurParId(id)
    {
        id = parseInt(id);
        return ApiFourmizzz._joueurIndexe(Number.isNaN(id) ? null : "id", id, (index) => index.parId.get(id) || null);
    }

    /* ------------------------------------------------------------------
    * Index persistant des joueurs (store "indexJoueurs")
    * ------------------------------------------------------------------ */
    /**
    * Cherche un joueur dans l'index persistant ; si l'index est absent, d'une autre version que l'export en cache
    * ou illisible, ou si l'export est déjà en mémoire dans cet onglet, passe par l'index en mémoire (chemin complet).
    *
    * @param {String} champ "cle" (pseudo en minuscules) ou "id" ; null pour forcer le chemin complet
    * @param {Function} chercher recherche dans l'index en mémoire (_indexJoueurs)
    */
    static async _joueurIndexe(champ, valeur, chercher)
    {
        if(champ && !ApiFourmizzz._memo.players){
            let disponible = true;
            try{ await ApiFourmizzz._base(); }catch(erreur){ disponible = false; }
            if(disponible){
                // même fréquence de vérification que derniere() (les erreurs sont propagées de la même façon)
                await ApiFourmizzz._verifierRecent("players");
                try{
                    const resultat = await ApiFourmizzz._lireIndexJoueurs(champ, valeur);
                    if(resultat !== undefined) return resultat;
                }catch(erreur){
                    console.warn("Allianzzz : lecture de l'index des joueurs impossible.", erreur);
                }
                const index = await ApiFourmizzz._indexJoueurs();
                ApiFourmizzz._reconstruireIndexJoueurs(index.liste);
                return chercher(index);
            }
        }
        return chercher(await ApiFourmizzz._indexJoueurs());
    }
    /**
    * Vérification de l'export au plus toutes les DELAI_VERIFICATION dans cet onglet (sans relire le fichier).
    */
    static _verifierRecent(type)
    {
        const memo = ApiFourmizzz._memoVerif[type];
        if(!memo || Date.now() - memo.le > ApiFourmizzz.DELAI_VERIFICATION){
            const promesse = ApiFourmizzz.verifier(type);
            ApiFourmizzz._memoVerif[type] = {le : Date.now(), promesse : promesse};
            promesse.catch(() => {if(ApiFourmizzz._memoVerif[type] && ApiFourmizzz._memoVerif[type].promesse === promesse) delete ApiFourmizzz._memoVerif[type];});
        }
        return ApiFourmizzz._memoVerif[type].promesse;
    }
    /**
    * Numéro de paquet d'une clé (FNV-1a sur le texte).
    */
    static _seau(texte)
    {
        let h = 0x811c9dc5;
        for(let i = 0 ; i < texte.length ; i++) h = Math.imul(h ^ texte.charCodeAt(i), 0x01000193);
        return (h >>> 0) % ApiFourmizzz.SEAUX_INDEX;
    }
    /**
    * Lit un joueur dans l'index persistant, dans la même transaction que la version de l'export en cache.
    *
    * @param {String} champ "cle" (pseudo en minuscules) ou "id"
    * @return {Promise<Object|null|undefined>} le joueur, null s'il est absent, undefined si l'index n'est pas utilisable
    */
    static async _lireIndexJoueurs(champ, valeur)
    {
        const db = await ApiFourmizzz._base();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(["cache", "indexJoueurs"], "readonly"), store = transaction.objectStore("indexJoueurs");
            const meta = transaction.objectStore("cache").get("meta:players"), version = store.get("version");
            let joueur = null;
            const lireParId = (id) => {
                const requete = store.get("i:" + ApiFourmizzz._seau(String(id)));
                requete.onsuccess = () => {joueur = (requete.result || []).find((j) => j.id === id) || null;};
            };
            if(champ === "cle"){
                const requete = store.get("p:" + ApiFourmizzz._seau(valeur));
                requete.onsuccess = () => {
                    const entree = (requete.result || []).find((e) => e[0] === valeur);
                    if(entree && entree.length > 2) joueur = entree[2];
                    else if(entree) lireParId(entree[1]);
                };
            }else if(champ === "colonies"){
                // nombre de colonies par colonisateur ; index écrit avant ce compte : inutilisable pour lui
                const requete = store.get("colonies");
                requete.onsuccess = () => {joueur = requete.result ? requete.result[valeur] || 0 : undefined;};
            }else lireParId(valeur);
            transaction.oncomplete = () => {
                const v = version.result ? version.result.v : null;
                resolve(v && meta.result && String(meta.result.version) === String(v) ? joueur : undefined);
            };
            transaction.onerror = () => reject(transaction.error);
            transaction.onabort = () => reject(transaction.error || new Error("transaction annulée"));
        });
    }
    /**
    * Remplace l'index des joueurs par celui d'une version de l'export, en une seule transaction (vidé puis rempli) :
    * en cas d'échec, l'ancien index reste intact. Mêmes règles que _indexJoueurs (le dernier joueur d'un pseudo ou d'un id l'emporte).
    *
    * Les joueurs sont rangés par paquets (quelques centaines d'écritures au lieu d'une par joueur, bien plus rapide) :
    * "colonies" → {id du colonisateur : nombre de colonies}, "i:n" → [joueur, ...] (paquet de l'id), "p:n" → [[pseudo en minuscules, id], ...] (paquet du pseudo ;
    * le joueur est recopié en 3e position si son id est aussi porté par un autre joueur), "version" → {v}.
    */
    static _ecrireIndexJoueurs(version, joueurs)
    {
        const parId = new Map(), parPseudo = new Map(), seaux = new Map();
        for(const joueur of joueurs){
            parId.set(joueur.id, joueur);
            parPseudo.set(joueur.pseudo.toLowerCase(), joueur);
        }
        const ajouter = (cle, element) => {
            if(!seaux.has(cle)) seaux.set(cle, []);
            seaux.get(cle).push(element);
        };
        const colonies = {};
        for(const joueur of parId.values()){
            ajouter("i:" + ApiFourmizzz._seau(String(joueur.id)), joueur);
            if(joueur.masterPlayerId) colonies[joueur.masterPlayerId] = (colonies[joueur.masterPlayerId] || 0) + 1;
        }
        for(const [cle, joueur] of parPseudo) ajouter("p:" + ApiFourmizzz._seau(cle), parId.get(joueur.id) === joueur ? [cle, joueur.id] : [cle, joueur.id, joueur]);
        return ApiFourmizzz._operation("indexJoueurs", "readwrite", (s, transaction) => {
            try{
                s.clear();
                for(const [cle, seau] of seaux) s.put(seau, cle);
                s.put(colonies, "colonies");
                s.put({v : version}, "version");
            }catch(erreur){
                transaction.abort();
                throw erreur;
            }
            return null;
        });
    }
    /**
    * Construit l'index persistant à partir de l'export lu par le chemin complet (cas d'un export déjà en cache
    * avant la création de l'index) : une fois par onglet, sous le verrou des téléchargements, si personne ne l'a fait.
    */
    static _reconstruireIndexJoueurs(joueurs)
    {
        const version = ApiFourmizzz._versionsDonnees.get(joueurs);
        if(!version || ApiFourmizzz._indexReconstruit) return;
        ApiFourmizzz._indexReconstruit = true;
        ApiFourmizzz._avecVerrou("players", async () => {
            const meta = await ApiFourmizzz._lireSur("cache", "meta:players"), actuel = await ApiFourmizzz._lireSur("indexJoueurs", "version");
            if(meta && String(meta.version) === String(version) && (!actuel || String(actuel.v) !== String(version)))
                await ApiFourmizzz._ecrireIndexJoueurs(version, joueurs);
        }).catch((erreur) => console.warn("Allianzzz : écriture de l'index des joueurs impossible.", erreur));
    }
    /**
    * @return {Promise<Array>} les joueurs membres de l'alliance, triés par terrain décroissant.
    */
    static async membres(tag)
    {
        const membres = (await ApiFourmizzz._indexJoueurs()).parAlliance.get(ApiFourmizzz.cle(tag)) || [];
        return membres.slice().sort((a, b) => b.field - a.field);
    }
    static async alliance(tag)
    {
        return (await ApiFourmizzz._indexAlliances()).parTag.get(ApiFourmizzz.cle(tag)) || null;
    }
    /**
    * Nombre de colonies d'un joueur (joueurs dont il est le colonisateur).
    */
    static async nombreColonies(id)
    {
        // compte gardé dans l'index persistant : sans relire tout l'export des joueurs (plusieurs Mo)
        if(!ApiFourmizzz._memo.players){
            try{
                const nombre = await ApiFourmizzz._lireIndexJoueurs("colonies", String(id));
                if(Number.isFinite(nombre)) return nombre;
            }catch(erreur){ /* index illisible : chemin complet */ }
        }
        return (await ApiFourmizzz._indexJoueurs()).liste.filter((joueur) => String(joueur.masterPlayerId) === String(id)).length;
    }
    /**
    * Recherche de joueurs et d'alliances : ceux qui commencent par le terme d'abord, puis ceux qui le contiennent.
    *
    * @return {Promise<Object>} {api : true, joueurs : [...], alliances : [...]} (vide si l'API est indisponible)
    */
    static async rechercher(terme, limite = 6, joueurs = true, alliances = true)
    {
        const t = String(terme || "").trim().toLowerCase(), resultat = {api : true, joueurs : [], alliances : []};
        if(!t) return resultat;
        const trier = (liste, cle) => {
            const debut = [], contient = [];
            for(const elt of liste){
                const valeurs = cle(elt);
                if(valeurs.some((v) => v.startsWith(t))) debut.push(elt);
                else if(valeurs.some((v) => v.includes(t))) contient.push(elt);
                if(debut.length >= limite) break;
            }
            return debut.concat(contient).slice(0, limite);
        };
        try{
            if(joueurs)
                resultat.joueurs = trier((await ApiFourmizzz._indexJoueurs()).liste, (j) => [j.pseudo.toLowerCase()]);
            if(alliances)
                resultat.alliances = trier((await ApiFourmizzz._indexAlliances()).liste, (a) => [a.tag.toLowerCase(), a.name.toLowerCase()]);
        }catch(erreur){
            console.warn("Allianzzz : recherche impossible, API Fourmizzz indisponible.", erreur);
        }
        return resultat;
    }
}
// v2 : index des joueurs (une base déjà en v3, créée par une version de test, est ouverte telle quelle)
ApiFourmizzz.VERSION_BASE = 2;
ApiFourmizzz.ATTENTE_BLOCAGE = 10000;
ApiFourmizzz.DELAI_VERIFICATION = 60 * 60 * 1000;
// après un téléchargement échoué, délai avant un nouvel essai (ms)
ApiFourmizzz.PAUSE_ECHEC = 10 * 60 * 1000;
ApiFourmizzz._memo = {};
ApiFourmizzz._memoVerif = {};
// paquets de l'index des joueurs (~160 joueurs, ~35 Ko par paquet pour 40 000 joueurs)
ApiFourmizzz.SEAUX_INDEX = 256;
ApiFourmizzz._versionsDonnees = new WeakMap();
ApiFourmizzz._indexReconstruit = false;
ApiFourmizzz._index = {};
ApiFourmizzz._memoVersions = null;
ApiFourmizzz._promesseBase = null;

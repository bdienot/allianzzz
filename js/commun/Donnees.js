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
            // historique TDC : entrées rangées par identifiant de message
            const valeur = {...ajout, ...existant};
            return {valeur, ajouts : Object.keys(valeur).length - Object.keys(existant).length};
        }
        const journal = Array.isArray(existant.journal) ? [...existant.journal] : [],
            signature = (e) => e && e.id ? "s" + e.type + "/" + e.id : e && e.rapport ? "r" + e.rapport : JSON.stringify(e),
            connues = new Set(journal.map(signature)), avant = journal.length;
        for(const entree of Array.isArray(ajout.journal) ? ajout.journal : []){
            if(!entree || typeof entree !== "object" || connues.has(signature(entree))) continue;
            connues.add(signature(entree));
            journal.push(entree);
        }
        const photos = {...objet(ajout.photos), ...objet(existant.photos)};
        return {
            valeur : {...ajout, ...existant, journal, photos},
            ajouts : journal.length - avant + Object.keys(photos).length - Object.keys(objet(existant.photos)).length
        };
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
        if(contenu.version !== Donnees.VERSION_FORMAT) throw new Error("cet export vient d'une version plus récente d'Allianzzz");
        if(!Donnees._extensionDisponible()) throw new Error("le stockage de l'extension est indisponible");
        const noms = Object.keys(contenu.historiques).filter((nom) => Donnees.MOTIF_HISTORIQUE.test(nom)),
            actuelles = await chrome.storage.local.get(noms.map((nom) => Donnees.PREFIXE + nom)), aEcrire = {}, serveurs = {};
        for(const nom of noms){
            const fusion = Donnees.fusionner(nom, Texte.neutraliser(contenu.historiques[nom]), actuelles[Donnees.PREFIXE + nom]), serveur = nom.split("_")[1];
            serveurs[serveur] = (serveurs[serveur] || 0) + fusion.ajouts;
            if(fusion.ajouts) aEcrire[Donnees.PREFIXE + nom] = fusion.valeur;
        }
        if(Object.keys(aEcrire).length) await chrome.storage.local.set(aEcrire);
        // préférences : celles du serveur courant, si aucune n'est enregistrée, et seulement si c'est bien du JSON
        let preferences = false;
        const importees = contenu.preferences && contenu.preferences[Donnees.serveur], cle = Donnees.PREFIXE + "parametre";
        if(typeof importees === "string" && localStorage.getItem(cle) === null){
            try{
                localStorage.setItem(cle, JSON.stringify(Texte.neutraliser(JSON.parse(importees))));
                preferences = true;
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

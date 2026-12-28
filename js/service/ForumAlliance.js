/*
 * service/ForumAlliance.js
 * Client du forum d'alliance (requêtes xajax) : sections, sujets et messages.
 * Extrait de page/Forum.js (Hraesvelg).
 **********************************************************************/

/**
 * Client du forum d'alliance, sans interface : crée et consulte les sections, crée, modifie et consulte les sujets.
 * Une instance globale (window.forumGlobal) est partagée par les pages.
 *
 * @class ForumAlliance
 * @constructor
 */
class ForumAlliance
{
    constructor({priorite = false} = {})
    {
        this._priorite = priorite;
    }
    // ========================================
    // LECTURE DES RÉPONSES XAJAX
    // ========================================

    /**
     * Texte (HTML) d'une commande d'une réponse xajax (par défaut la seconde, cmd:eq(1)).
     * La réponse est du XML (<xjx><cmd ...><![CDATA[...]]></cmd>...) : sa lecture ne charge rien.
     *
     * @static
     * @method texteReponse
     * @param {Document|String} data - Réponse xajax
     * @param {Number} indice - Rang de la commande
     * @return {String} Contenu de la commande, ou "" si absente
     */
    static texteReponse(data, indice = 1)
    {
        let doc = data;
        if (typeof data === "string") {
            doc = new DOMParser().parseFromString(data, "text/xml");
        }
        const cmd = doc && doc.getElementsByTagName ? doc.getElementsByTagName("cmd")[indice] : null;
        return cmd ? cmd.textContent : "";
    }

    /**
     * Contenu HTML d'une réponse xajax, analysé dans un document inerte (aucune image ni script chargé).
     *
     * @static
     * @method contenuReponse
     * @param {Document|String} data - Réponse xajax
     * @param {Number} indice - Rang de la commande
     * @return {jQuery} Document analysé
     */
    static contenuReponse(data, indice = 1)
    {
        return Dom.parseHtml(ForumAlliance.texteReponse(data, indice));
    }

    /**
     * Le jeu répond "Vous n'avez pas accès à ce forum." pour une section absente ou interdite.
     * Seul le texte du jeu compte : une réponse qui contient une liste de sujets ou des messages n'est pas un refus,
     * et la phrase écrite par un joueur (titre de sujet, message) est ignorée.
     *
     * @static
     * @method accesRefuse
     * @param {String|jQuery} contenu - HTML d'une réponse (texteReponse) ou réponse analysée (contenuReponse)
     * @return {Boolean}
     */
    static accesRefuse(contenu)
    {
        const racine = typeof contenu === "string" ? Dom.parseHtml(contenu) : contenu;
        if (racine.find("#form_cat, .auteurForum").length) return false;
        const copie = racine.clone();
        copie.find(ForumAlliance.ECRIT_PAR_JOUEUR).remove();
        return copie.text().includes("Vous n'avez pas accès à ce forum.");
    }

    /**
     * Vérifie la réponse du forum à une lecture : une réponse xajax (XML <xjx>). Une page de connexion (session
     * expirée) ou une page d'erreur lèvent une erreur, au lieu d'être lues comme une section ou un sujet vides.
     *
     * @static
     * @method verifierLecture
     * @param {Document|String} data - Réponse xajax
     * @return {Document|String} la réponse
     */
    static verifierLecture(data)
    {
        const doc = typeof data === "string" ? new DOMParser().parseFromString(data, "text/xml") : data,
            racine = doc && doc.documentElement;
        if (!racine || racine.nodeName !== "xjx" || doc.getElementsByTagName("parsererror").length) {
            throw new Error("Le forum n'a pas répondu comme prévu (session expirée ?).");
        }
        return data;
    }

    /**
     * Vérifie la réponse du forum à une écriture : réponse xajax, sans alerte ni refus d'accès.
     *
     * @static
     * @method verifierEcriture
     * @param {Document|String} data - Réponse xajax
     * @return {Document|String} la réponse
     */
    static verifierEcriture(data)
    {
        const doc = typeof data === "string" ? new DOMParser().parseFromString(data, "text/xml") : data,
            racine = doc && doc.documentElement;
        if (!racine || racine.nodeName !== "xjx" || doc.getElementsByTagName("parsererror").length) {
            throw new Error("Le forum n'a pas répondu comme prévu (session expirée ?) : rien n'a été enregistré.");
        }
        const alerte = [...racine.getElementsByTagName("cmd")].find((cmd) => cmd.getAttribute("n") === "al");
        if (alerte) {
            throw new Error(`Le forum a refusé l'envoi : ${alerte.textContent.trim() || "sans explication"}.`);
        }
        if ([...racine.getElementsByTagName("cmd")].some((cmd) => ForumAlliance.accesRefuse(cmd.textContent))) {
            throw new Error("Le forum a refusé l'envoi : accès refusé.");
        }
        return data;
    }

    // ========================================
    // REQUÊTES XAJAX
    // ========================================

    /**
     * Envoie une requête xajax au forum de l'alliance.
     *
     * @private
     * @method _xajax
     * @param {String} action - Fonction xajax du jeu
     * @param {String} [args] - Argument xajaxargs[] (omis s'il est absent)
     * @return {Promise} Requête AJAX
     */
    _xajax(action, args)
    {
        const data = { "xajax": action };
        if (args !== undefined) {
            data["xajaxargs[]"] = args;
        }
        data["xajaxr"] = moment().valueOf();
        return RequeteJeu.fetch({
            type: "post",
            url: `${location.origin}/alliance.php?forum_menu`,
            data: data,
            priorite: this._priorite
        });
    }

    /**
     * Envoie une écriture au forum (section, sujet, message, modification) : une seule à la fois pour tous les onglets
     * (Web Locks), au moins PAUSE_ECRITURE entre deux écritures, et réponse vérifiée (verifierEcriture).
     *
     * @private
     * @method _ecrire
     * @param {String} action - Fonction xajax du jeu
     * @param {String} args - Argument xajaxargs[]
     * @return {Promise} réponse du forum, rejetée en cas d'erreur réseau ou de refus
     */
    _ecrire(action, args)
    {
        const envoyer = async () => {
            const derniere = Number(localStorage.getItem(ForumAlliance.CLE_DERNIERE_ECRITURE)) || 0,
                attente = Math.min(ForumAlliance.PAUSE_ECRITURE, derniere + ForumAlliance.PAUSE_ECRITURE - Date.now());
            if (attente > 0) {
                await new Promise((r) => setTimeout(r, attente));
            }
            try {
                return ForumAlliance.verifierEcriture(await this._xajax(action, args));
            } finally {
                localStorage.setItem(ForumAlliance.CLE_DERNIERE_ECRITURE, String(Date.now()));
            }
        };
        const verrou = () => typeof navigator !== "undefined" && navigator.locks && navigator.locks.request
            ? navigator.locks.request("allianzzz_forum_ecriture", envoyer) : envoyer();
        const tour = ForumAlliance._file.then(verrou);
        ForumAlliance._file = tour.catch(() => {});
        return tour;
    }

    /**
     * Crée une nouvelle section dans le forum
     *
     * @method creerSection
     * @param {String} nomSection - Nom de la section à créer
     * @return {Promise} Requête AJAX
     */
    creerSection(nomSection)
    {
        return this._ecrire("ajoutCategorie", `<xjxquery><q>nom=${encodeURIComponent(nomSection)}</q></xjxquery>`);
    }

    /**
     * Consulte une section du forum
     *
     * @method consulterSection
     * @param {String} id - ID de la section à consulter
     * @return {Promise} Requête AJAX
     */
    consulterSection(id)
    {
        return Promise.resolve(this._xajax("callGetForum", id)).then(ForumAlliance.verifierLecture);
    }

    /**
     * Crée un nouveau sujet dans une section
     *
     * @method creerSujet
     * @param {String} nomSujet - Nom du sujet
     * @param {String} contenu - Contenu du sujet
     * @param {String} id - ID de la section
     * @param {String} type - Type de sujet : « normal », ou « important » (étoile, reste en haut de la liste)
     * @param {Boolean} modifiable - Premier message modifiable par tous
     * @return {Promise} Requête AJAX
     */
    creerSujet(nomSujet, contenu, id, type = "normal", modifiable = true)
    {
        return this._ecrire("envoiNouveauSujet", `<xjxquery><q>cat=${id}&sujet=${encodeURIComponent(nomSujet)}&message=${encodeURIComponent(contenu)}&type=${type}${modifiable ? "&modifiable=envoyer" : ""}&send=Envoyer&question=&reponse[]=&reponse[]=&reponse[]=</q></xjxquery>`);
    }

    /**
     * Modifie un sujet existant
     *
     * @method modifierSujet
     * @param {String} nomSujet - Nouveau nom du sujet
     * @param {String} contenu - Nouveau contenu
     * @param {String} id - ID du sujet à modifier
     * @param {Object} [options] - important (étoile, reste en haut de la liste), modifiable (premier message modifiable par tous)
     * @return {Promise} Requête AJAX
     */
    modifierSujet(nomSujet, contenu, id, {important = false, modifiable = true} = {})
    {
        return this._ecrire("envoiEditTopic", `<xjxquery><q>IDTopic=${id}&sujet=${encodeURIComponent(nomSujet)}&message=${encodeURIComponent(contenu)}${important ? "&important=on" : ""}${modifiable ? "&modifiable=envoyer" : ""}&send=Envoyer</q></xjxquery>`);
    }

    /**
     * Modifie un de ses messages (pas le premier d'un sujet : modifierSujet)
     *
     * @method modifierMessage
     * @param {String} id - ID du message
     * @param {String} contenu - Nouveau contenu
     * @return {Promise} Requête AJAX
     */
    modifierMessage(id, contenu)
    {
        return this._ecrire("envoiEditMessage", `<xjxquery><q>IDMessage=${id}&message=${encodeURIComponent(contenu)}&send=Envoyer</q></xjxquery>`);
    }

    /**
     * Consulte un sujet du forum
     *
     * @method consulterSujet
     * @param {String} id - ID du sujet à consulter
     * @return {Promise} Requête AJAX
     */
    consulterSujet(id)
    {
        return Promise.resolve(this._xajax("callGetTopic", id)).then(ForumAlliance.verifierLecture);
    }

    /**
     * Envoie un message dans un sujet
     *
     * @method envoyerMessage
     * @param {String} id - ID du sujet
     * @param {String} message - Contenu du message
     * @return {Promise} Requête AJAX
     */
    envoyerMessage(id, message)
    {
        return this._ecrire("envoiNouveauMessage", `<xjxquery><q>topic=${id}&message=${encodeURIComponent(message)}&send=Envoyer</q></xjxquery>`);
    }
}
// écritures du forum : une à la fois, au moins 2 secondes entre deux (tous onglets confondus)
ForumAlliance.PAUSE_ECRITURE = 2000;
ForumAlliance.CLE_DERNIERE_ECRITURE = "allianzzz_forumDerniereEcriture";
ForumAlliance._file = Promise.resolve();
// parties d'une réponse écrites par les joueurs (titres de sujets, messages) : ignorées pour détecter un refus d'accès
ForumAlliance.ECRIT_PAR_JOUEUR = "a.topic_forum, .messageForum, div[id^='editTopic'], div[id^='editMessage']";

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
     *
     * @static
     * @method accesRefuse
     * @param {String} texte - Texte d'une réponse (texteReponse)
     * @return {Boolean}
     */
    static accesRefuse(texte)
    {
        return texte.includes("Vous n'avez pas accès à ce forum.");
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
        return $.ajax({
            type: "post",
            url: `${location.origin}/alliance.php?forum_menu`,
            data: data
        });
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
        return this._xajax("ajoutCategorie", `<xjxquery><q>nom=${encodeURIComponent(nomSection)}</q></xjxquery>`);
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
        return this._xajax("callGetForum", id);
    }

    /**
     * Crée un nouveau sujet dans une section
     *
     * @method creerSujet
     * @param {String} nomSujet - Nom du sujet
     * @param {String} contenu - Contenu du sujet
     * @param {String} id - ID de la section
     * @param {String} type - Type de sujet (défaut: "normal")
     * @return {Promise} Requête AJAX
     */
    creerSujet(nomSujet, contenu, id, type = "normal")
    {
        return this._xajax("envoiNouveauSujet", `<xjxquery><q>cat=${id}&sujet=${encodeURIComponent(nomSujet)}&message=${encodeURIComponent(contenu)}&type=${type}&modifiable=envoyer&send=Envoyer&question=&reponse[]=&reponse[]=&reponse[]=</q></xjxquery>`);
    }

    /**
     * Modifie un sujet existant
     *
     * @method modifierSujet
     * @param {String} nomSujet - Nouveau nom du sujet
     * @param {String} contenu - Nouveau contenu
     * @param {String} id - ID du sujet à modifier
     * @return {Promise} Requête AJAX
     */
    modifierSujet(nomSujet, contenu, id)
    {
        return this._xajax("envoiEditTopic", `<xjxquery><q>IDTopic=${id}&sujet=${encodeURIComponent(nomSujet)}&message=${encodeURIComponent(contenu)}&modifiable=envoyer&send=Envoyer</q></xjxquery>`);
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
        return this._xajax("callGetTopic", id);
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
        return this._xajax("envoiNouveauMessage", `<xjxquery><q>topic=${id}&message=${encodeURIComponent(message)}&send=Envoyer</q></xjxquery>`);
    }
}

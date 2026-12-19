/*
 * page/Forum.js
 * Page alliance.php?forum_menu : section des demandes de convois.
 * Hraesvelg ; client du forum déplacé dans service/ForumAlliance.js.
 **********************************************************************/

/**
 * Enrichissement de la page du forum d'alliance. Les requêtes au forum viennent de ForumAlliance :
 * new PageForum() et PageForum.texteReponse(...) restent utilisables partout.
 *
 * @class PageForum
 * @extends ForumAlliance
 * @constructor
 */
class PageForum extends ForumAlliance
{
    // ========================================
    // INITIALISATION ET OBSERVATION
    // ========================================

    /**
     * Initialise l'observateur du forum et lance le traitement
     *
     * @method executer
     * @return {PageForum} Instance de la classe pour le chaînage
     */
    executer()
    {
        // Si le forum est déjà chargé, lance le traitement
        if ($("#cat_forum").length) {
            this.traitementSection("#alliance");
        }
        // un seul traitement par élément pour un lot de mutations rapprochées
        const aTraiter = new Set();
        let minuteur = null;
        const observer = new MutationObserver((mutationsList) => {
            mutationsList.forEach((mutation) => aTraiter.add(mutation.target));
            clearTimeout(minuteur);
            minuteur = setTimeout(() => {
                const elements = [...aTraiter];
                aTraiter.clear();
                elements.forEach((element) => this.traitementSection(element));
            }, 50);
        });
        observer.observe($("#alliance")[0], { childList: true });
        return this;
    }

    /**
     * Traite les sections du forum et ajoute les fonctionnalités Allianzzz
     *
     * @method traitementSection
     * @param {jQuery|String} element - Élément à traiter
     * @return {PageForum} Instance de la classe pour le chaînage
     */
    traitementSection(element)
    {
        // section des demandes de convois : retenue si elle existe, créée par un administrateur sinon
        if ($("#cat_forum").length && typeof ForumConvois !== "undefined") {
            new ForumConvois(this).preparer();
        }
        return this;
    }
}

/*
 * page/Forum.js
 * Page alliance.php?forum_menu : section des demandes de convois.
 * Hraesvelg ; client du forum déplacé dans service/ForumAlliance.js.
 **********************************************************************/

/**
 * Page du forum d'alliance : à chaque affichage de la liste des sections, la section des demandes de convois est
 * retenue (ou créée par un administrateur). La page sert de client du forum (ForumAlliance) à ForumConvois.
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
            this.traitementSection();
        }
        // un seul traitement pour un lot de mutations rapprochées
        let minuteur = null;
        const observer = new MutationObserver(() => {
            clearTimeout(minuteur);
            minuteur = setTimeout(() => this.traitementSection(), 50);
        });
        // conteneur du forum absent (page inattendue) : rien à observer
        if ($("#alliance").length) observer.observe($("#alliance")[0], { childList: true });
        return this;
    }

    /**
     * Section des demandes de convois, quand la liste des sections est affichée
     *
     * @method traitementSection
     * @return {PageForum} Instance de la classe pour le chaînage
     */
    traitementSection()
    {
        // section des demandes de convois : retenue si elle existe, créée par un administrateur sinon
        if ($("#cat_forum").length && typeof ForumConvois !== "undefined") {
            new ForumConvois(this).preparer();
        }
        return this;
    }
}

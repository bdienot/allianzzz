/*
 * vue/MenuSynthese.js
 * Entrée « Synthèse » ajoutée au menu Fourmilière du jeu : lien vers la synthèse de la fourmilière.
 **********************************************************************/

/**
* Ajoute l'entrée « Synthèse » au menu Fourmilière, sans modifier les entrées du jeu.
*
* @class MenuSynthese
*/
class MenuSynthese
{
    /**
    * Ajoute l'entrée à la fin du menu, une seule fois.
    *
    * @static
    * @method afficher
    */
    static afficher()
    {
        if($("#o_menuSynthese").length) return;
        // même présentation que les entrées du jeu (icône de « Ma Fourmilière »)
        $("#menuFourmiliere").append(`<li id="o_menuSynthese"><a class="boutonMaFourmiliere" href="fourmiliere.php#o_synthese" title="Synthèse de la fourmilière (Allianzzz)"><span></span>Synthèse</a></li>`);
    }
}

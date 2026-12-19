/*
 * page/Description.js
 * Page classementAlliance.php?alliance= : tableau des membres d'une alliance.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /classementAlliance.php?alliance=?.
*
* @class PageDescription
* @constructor
*/
class PageDescription
{
    constructor()
    {
        /**
        * Creation de la classe modele d'une alliance
        */
        this._alliance = new Alliance({tag : Dom.extractUrlParams()["alliance"]});
    }
    /**
    *
    * @private
    * @method executer
    * @return
    */
    executer()
    {
        // Suppression du cadre classement
        $("#centre center:first").remove();
        // construction de l'alliance
        this._alliance.lireTableauMembres(2);

        $("#tabMembresAlliance tr:first").remove();
        $("#tabMembresAlliance")
            .append(`<tfoot><tr class='o_gras o_centre'><td colspan='8'>Terrain : <span id='o_totalTerrain'>${numeral(this._alliance.calculTerrain()).format()}</span> cm² | Fourmilière : ${numeral(this._alliance.calculFourmiliere()).format()} | Technologie : ${numeral(this._alliance.calculTechnologie()).format()}.</td></tr></tfoot>`)
            .addClass("o_tableauAlliance")
            .wrap("<div class='simulateur'>")
            .css({"border" : "0px", "width" : "100%", "padding" : "0px"})
            .prepend(`<thead><tr class='alt'><th></th><th>Rang</th><th>Pseudo</th><th></th><th>Terrain</th><th></th><th><span style='padding-right:10px'>Technologie</span></th><th><span style='padding-right:10px'>Fourmiliere</span></th></tr></thead>`);
        this.tableau();
        return this;
    }
    /**
    * Ajoute le tri sur le tableau des membres.
    *
    * @private
    * @method tableau
    */
    tableau()
    {
        $("#tabMembresAlliance").DataTable(Dom.optionsDataTable("Aucun joueur trouvé", {
            columnDefs : [
                {type : "quantite-grade", targets : 4},
                {sortable : false, targets : [0, 3, 5]}
            ]
        }));
        return this;
    }
}

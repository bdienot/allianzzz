/*
 * boite/Convois.js
 * Boîte Convois du bandeau : demandes de convois de l'alliance depuis n'importe quelle page.
 **********************************************************************/

/**
* Part du jour et chaîne de l'alliance (Livrer, Demander ma part, Clore), comme sur la page Commerce (CommerceConvois).
* « Livrer » ouvre la page Commerce, où le formulaire du jeu est rempli : le convoi doit y être lancé pour être compté.
* Sur la page Commerce, l'icône mène au bloc des demandes de la page.
*
* @class BoiteConvois
* @extends Boite
* @constructor
*/
class BoiteConvois extends Boite
{
    constructor()
    {
        super("o_boiteConvois", "Demandes de convois", `<div class="o_boiteConvoisContenu"><div id="o_convoisEtat"></div><div id="o_convoisListes"></div></div>`);
    }
    /**
    * Affiche la boîte et relit les demandes sur le forum à chaque ouverture.
    *
    * @method afficher
    */
    afficher()
    {
        if($("#o_convois").length){
            $("#o_convois")[0].scrollIntoView({block : "start", behavior : "smooth"});
            return false;
        }
        const cree = super.afficher();
        // croix de fermeture, branchée à la création
        if(cree) this.event();
        $("#o_convoisEtat").text("Chargement des demandes…");
        new CommerceConvois([], null, {horsCommerce : true}).charger();
        return cree;
    }
}

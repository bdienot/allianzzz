/*
 * page/Alliance.js
 * Page alliance.php?Membres : effectifs et totaux de l'alliance.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /alliance.php.
*
* Le tableau des membres (#tabMembresAlliance) garde sa structure : d'autres outils le lisent par position de colonne
* et y ajoute ses propres colonnes (temps de trajet, chaîne de TDC). Allianzzz n'y insère ni ne masque aucune
* colonne, et ne le trie pas : les totaux sont affichés dessous.
*
* @class PageAlliance
* @constructor
*/
class PageAlliance
{
    constructor()
    {
        /**
        * Creation du modele Alliance
        */
        this._alliance = new Alliance({tag : Jeu.alliance});
    }
    executer()
    {
        // si les membres sont deja chargé on peux executé la fonction sinon on observe
        if($("#tabMembresAlliance").length)
            this.traitementMembre();
        else{
            // Ajout des infos sur le tableau des membres
            let observer = new MutationObserver((mutationsList) => {
                this.traitementMembre();
                observer.disconnect();
            });
            observer.observe($("#alliance")[0], {childList : true});
        }
        return this;
    }
    /**
    * Effectifs par état et totaux de l'alliance sous le tableau.
    *
    * @private
    * @method traitementMembre
    */
    traitementMembre()
    {
        $(".simulateur table[class='ligne_paire'] tr:eq(0) td:eq(1)").append(` (${$("img[alt='Actif']").length})`);
        $(".simulateur table[class='ligne_paire'] tr:eq(0) td:eq(3)").append(` (${$("img[alt='Vacances']").length})`);
        $(".simulateur table[class='ligne_paire'] tr:eq(1) td:eq(1)").append(` (${$("img[alt='Inactif depuis 3 jours']").length})`);
        $(".simulateur table[class='ligne_paire'] tr:eq(1) td:eq(3)").append(` (${$("img[alt='Bannie']").length})`);
        $(".simulateur table[class='ligne_paire'] tr:eq(2) td:eq(1)").append(` (${$("img[alt='Inactif depuis 10 jours']").length})`);
        $(".simulateur table[class='ligne_paire'] tr:eq(2) td:eq(3)").append(` (${$("img[alt='Colonisé']").length})`);
        // membres lus dans le tableau du jeu, totaux affichés sous le tableau (pas dans le tableau, lu par d'autres outils)
        this._alliance.lireTableauMembres(3);
        $("#tabMembresAlliance").after(`<p id='o_totauxAlliance' class='o_gras o_centre'>Terrain : <span id='o_totalTerrain'>${numeral(this._alliance.calculTerrain()).format()}</span> cm² | Fourmilière : ${numeral(this._alliance.calculFourmiliere()).format()} | Technologie : ${numeral(this._alliance.calculTechnologie()).format()}.</p>`);
        return this;
    }
}

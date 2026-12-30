/*
 * page/Ressource.js
 * Page Ressources.php : chasses en cours enregistrées pour la boîte Compte+.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /Ressources.php.
*
* @class PageRessource
* @constructor
*/
class PageRessource
{
    constructor(boiteComptePlus)
    {
        /**
        * Accés à la boite compte+
        */
        this._boiteComptePlus = boiteComptePlus;
    }
    executer()
    {
        if(!Jeu.comptePlus) this.plus();
        return this;
    }
    /**
    * Sauvegarde les chasses en cours (surface et fin) dans la boîte Compte+.
    *
    * @private
    * @method plus
    */
    plus()
    {
        const listeChasse = [];
        $("span[id^=chasse_]").each((i, elt) => {
            const ligne = $(elt).parent().text(), reste = $(elt).parent().next().text();
            if(!ligne.includes("conquérir") || !reste.includes("reste(")) return;
            listeChasse.push({quantite : numeral(ligne.split("conquérir")[1].split("cm²")[0]).value(), exp : moment().add(reste.split("reste(")[1].split(",")[0], 's')});
        });
        // liste vide enregistrée aussi (chasse annulée ou finie), si la page est bien celle du terrain
        if(listeChasse.length || $("#boite_tdc").length) this._boiteComptePlus.enregistrer("chasse", listeChasse, "quantite");
        return this;
    }
}

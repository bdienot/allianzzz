/*
 * page/Reine.js
 * Page Reine.php : pontes en cours enregistrées pour la boîte Compte+.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /reine.php.
*
* @class PageReine
* @constructor
*/
class PageReine
{
    constructor(boiteComptePlus)
    {
        /**
        * Accés à la boite compte+
        */
        this._boiteComptePlus = boiteComptePlus;
    }
    /**
    * Point d'entrée de la page : suivi de la ponte dans la boîte Compte+ (inutile avec un vrai Compte+).
    *
    * @method executer
    */
    executer()
    {
        if(!Jeu.comptePlus) this.plus();
        return this;
    }
    /**
    * Sauvegarde les pontes en cours (tableau du jeu : unité et nombre, durée restante) dans la boîte Compte+.
    *
    * @method plus
    */
    plus()
    {
        const listePonte = [];
        for(let i = 1, l = $(".tableau_leger:eq(0) tr").length ; i < l ; i++){
            const cellule = $(".tableau_leger:eq(0) tr:eq(" + i + ") td:eq(0)").text(),
                unite = cellule.replace(/[0-9]+/g, '').trim(),
                nombre = parseInt(cellule.replace(/\D+/g, '')),
                temps = Temps.timeToInt($(".tableau_leger:eq(0) tr:eq(" + i + ") td:eq(3)").text());
            listePonte.push({"unite" : unite.substr(0,1).toUpperCase() + unite.substr(1), "nombre" : nombre, "exp" : moment().add(temps, 's')});
        }
        // liste vide enregistrée aussi (dernière ponte terminée ou annulée), si la page est bien celle de la reine (formulaire de ponte)
        if(listePonte.length || $("form[action='Reine.php']").length) this._boiteComptePlus.enregistrer("ponte", listePonte);
        return this;
    }
}

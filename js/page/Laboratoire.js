/*
 * page/Laboratoire.js
 * Page laboratoire.php : fin et suivi des recherches.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /laboratoire.php.
*
* @class PageLaboratoire
* @constructor
*/
class PageLaboratoire
{
    constructor(boiteComptePlus)
    {
        /**
        * Accés à la boite compte+
        */
        this._boiteComptePlus = boiteComptePlus;
        /**
        * Armée du joueur pour calculer le rentabilité Armes et Bouclier
        */
        this._armee = new Armee();
    }
    executer()
    {
        // verification des niveaux
        monProfil.majNiveauxPage("niveauRecherche", 10);
        // ajout title evolution
        this._armee.getArmee().then((data) => {
            this._armee.chargeData(data);
            // Affichage de la rentabilité du bouclier et de la rentabilité de l'armes
            this.titleBouclier().titleArmes();
        });
        // Sauvegarde recherche
        if(!Jeu.comptePlus) this.plus();
        return this;
    }
    /**
    * Ajoute un title detaillé pour connaitre la rentabilité du niveau bouclier.
    *
    * @private
    * @method titleBouclier
    */
    titleBouclier()
    {
        let vieAB = this._armee.getBaseVie() + this._armee.getBonusVie(monProfil.niveauRecherche[RECH.BOUCLIER]);
        let tOuv = numeral($(".ligneAmelioration:eq(1)").find(".ouvriere").text()).value() * (TEMPS_UNITE[0] * Math.pow(0.9, monProfil.getTDP()));
        let apportPonte = Math.round(parseInt(tOuv / (TEMPS_UNITE[1] * Math.pow(0.9, monProfil.getTDP()))) * (8 + 8 * monProfil.niveauRecherche[RECH.BOUCLIER] / 10));
        let vieABSupp = this._armee.getBaseVie() + this._armee.getBonusVie(monProfil.niveauRecherche[RECH.BOUCLIER] + 1);
        let bLigneGras = vieAB + apportPonte >= vieABSupp ? true : false;
        let title = `<table>
            <tr><td>Vie AB actuelle</td><td class='o_right'>${numeral(vieAB).format()}</td></tr>
            <tr${(bLigneGras ? " class='o_gras' " : "")}><td>Vie AB + ponte JSN</td><td class='o_right o_ecartG'>${numeral(vieAB + apportPonte).format()} (+ ${numeral(apportPonte).format()})</td></tr>
            <tr${(!bLigneGras ? " class='o_gras' " : "")}><td>Vie AB niveau ${(monProfil.niveauRecherche[RECH.BOUCLIER] + 1)}</td><td class='o_right'>${numeral(vieABSupp).format()} (+ ${numeral(vieABSupp - vieAB).format()})</td></tr>
            </table>`;
        $(".desciption_amelioration:eq(1) h2").attr("title", title).tooltip({
            position : {my : "left+5 top", at : "right top"},
            content : title,
            classes : {"ui-tooltip" : "ui-corner-all ui-widget-shadow ui-tooltip-brown ui-tooltip-lightBrown"}
        });
        return this;
    }
    /**
    * Ajoute un title detaillé pour connaitre la rentabilité du niveau d'armes.
    *
    * @private
    * @method titleArmes
    */
    titleArmes()
    {
        let attAB = this._armee.getTotalAtt(monProfil.niveauRecherche[RECH.ARMES]);
        let tOuv = numeral($(".ligneAmelioration:eq(2)").find(".ouvriere").text()).value() * (TEMPS_UNITE[0] * Math.pow(0.9, monProfil.getTDP()));
        let apportPonteJS = Math.round(parseInt(tOuv / (TEMPS_UNITE[4] * Math.pow(0.9, monProfil.getTDP()))) * (10 + 10 * monProfil.niveauRecherche[RECH.ARMES] / 10));
        let apportPonteTk = Math.round(parseInt(tOuv / (TEMPS_UNITE[11] * Math.pow(0.9, monProfil.getTDP()))) * (55 + 55 * monProfil.niveauRecherche[RECH.ARMES] / 10));
        let attABSupp = this._armee.getTotalAtt(monProfil.niveauRecherche[RECH.ARMES] + 1);
        let bLigneGrasJS = attAB + apportPonteJS >= attABSupp ? true : false;
        let bLigneGrasTk = attAB + apportPonteTk >= attABSupp ? true : false;

        let defAB = this._armee.getTotalDef(monProfil.niveauRecherche[RECH.ARMES]);
        let apportPonteTuE = Math.round(parseInt(tOuv / (TEMPS_UNITE[14] * Math.pow(0.9, monProfil.getTDP()))) * (55 + 55 * monProfil.niveauRecherche[RECH.ARMES] / 10));
        let defABSupp = this._armee.getTotalDef(monProfil.niveauRecherche[RECH.ARMES] + 1);
        let bLigneGrasTuE = defAB + apportPonteTuE >= defABSupp ? true : false;

        let title = `<table>
            <tr><td>Attaque AB actuelle</td><td class='o_right'>${numeral(attAB).format()}</td></tr>
            <tr${(bLigneGrasJS ? " class='o_gras' " : "")}><td>Attaque AB + ponte JS</td><td class='o_right o_ecartG'>${numeral(attAB + apportPonteJS).format()} (+ ${numeral(apportPonteJS).format()})</td></tr>
            <tr${(bLigneGrasTk ? " class='o_gras' " : "")}><td>Attaque AB + ponte Tank</td><td class='o_right o_ecartG'>${numeral(attAB + apportPonteTk).format()} (+ ${numeral(apportPonteTk).format()})</td></tr>
            <tr${(!bLigneGrasTk ? " class='o_gras' " : "")}><td>Attaque AB niveau ${(monProfil.niveauRecherche[RECH.ARMES] + 1)}</td><td class='o_right'>${numeral(attABSupp).format()} (+ ${numeral(attABSupp - attAB).format()})</td></tr></table><hr/><table>
            <tr><td>Défense AB actuelle</td><td class='o_right'>${numeral(defAB).format()}</td></tr>
            <tr${(bLigneGrasTuE ? " class='o_gras' " : "")}><td>Défense AB + ponte TuE</td><td class='o_right o_ecartG'>${numeral(defAB + apportPonteTuE).format()} (+ ${numeral(apportPonteTuE).format()})</td></tr>
            <tr${(!bLigneGrasTuE ? " class='o_gras' " : "")}><td>Défense AB niveau ${(monProfil.niveauRecherche[RECH.ARMES] + 1)}</td><td class='o_right'>${numeral(defABSupp).format()} (+ ${numeral(defABSupp - defAB).format()})</td></tr>
            </table>`;
        $(".desciption_amelioration:eq(2) h2").attr("title", title).tooltip({
            position : {my : "left+5 top", at : "right top"},
            content : title,
            classes : {"ui-tooltip" : "ui-corner-all ui-widget-shadow ui-tooltip-brown ui-tooltip-lightBrown"}
        });
        return this;
    }
    /**
    * Sauvegarde la recherche en cours.
    *
    * @private
    * @method plus
    */
    plus()
    {
        PageConstruction.suivreEvolution(this._boiteComptePlus, "Recherche", "#centre strong", "termin", "Je confirme");
        return this;
    }
}

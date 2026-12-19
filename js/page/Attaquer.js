/*
 * page/Attaquer.js
 * Page ennemie.php (attaque) : statistiques de l'armée, sonde, heure de retour et attaques en cours.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour les pages d'attaques.
*
* @class PageAttaquer
* @constructor
*/
class PageAttaquer
{
    constructor(boiteComptePlus)
    {
        /**
        * Accés à la boite compte+
        */
        this._boiteComptePlus = boiteComptePlus;
        this._cible = new Joueur({pseudo : $("input[name=pseudoCible]").val()});
        /**
        * Armee.
        */
        this._armee = null;
    }
    executer()
    {
        if($("#tabChoixArmee").length){
            // récupération de l'armée
            this._armee = new Armee({unite : this.extraitArmee()});
            this.majStatistique(this._armee);
            // ajoute event
            $("input[id^=unite]").on("input", (e) => {this.majStatistique();});
            // on recupére le profil du joueur pour les coordonnées
            this._cible.getProfil().then((data) => {
                this._cible.chargerProfil(data);
                // affichage des options avancées de lancement de l'armée
                this.ajouterOption();
            });
        }
        if(!Jeu.comptePlus) this.plus();
        return this;
    }
    extraitArmee()
    {
        let unites = {};
        $("input[id^='unite']").each((i, elt) => {unites[$(elt).parent().parent().find("td:first").text()] = numeral($(elt).val()).value();});
        return unites;
    }
    /**
    * Affiche les données de l'armée selectionné.
    *
    * @private
    * @method majStatistique
    */
    majStatistique(armee = null)
    {
        let tmp = armee ? armee : new Armee({unite : this.extraitArmee()}), html = `<table id="o_tableStatArmee" cellspacing=0>
            <tr class="o_gras o_centre"><td></td><td>HB</td><td>AB</td></tr>
            <tr><td>${IMG_VIE}</td><td>${numeral(tmp.getBaseVie()).format()}</td><td>${numeral(tmp.getTotalVie(monProfil.niveauRecherche[RECH.BOUCLIER])).format()}</td></tr>
            <tr><td>${IMG_ATT}</td><td>${numeral(tmp.getBaseAtt()).format()}</td><td>${numeral(tmp.getTotalAtt(monProfil.niveauRecherche[RECH.ARMES])).format()}</td></tr>
            <tr><td>${IMG_DEF}</td><td>${numeral(tmp.getBaseDef()).format()}</td><td>${numeral(tmp.getTotalDef(monProfil.niveauRecherche[RECH.ARMES])).format()}</td></tr>
            <tr><td><img alt="Nombre" src="images/icone/fourmi.png" height="18"/></td><td colspan="2" class="o_centre">${numeral(tmp.getSommeUnite()).format()}</td></tr>
            </table>`;
        $("#formulaireChoixArmee fieldset:eq(1)").tooltip({
            position : {my : "left+10", at : "right center"},
            content : html,
            items : "fieldset",
            hide : {effect: "fade", duration: 10},
            classes : {"ui-tooltip" : "ui-corner-all ui-widget-shadow ui-tooltip-right ui-tooltip-brown ui-tooltip-lightBrown"}
        }).tooltip("open");
        $("#formulaireChoixArmee fieldset:eq(1)").off("mouseout.o_stat focusout.o_stat").on("mouseout.o_stat focusout.o_stat", (e) => {e.stopImmediatePropagation();});
    }
    ajouterOption()
    {
        // on deplace le bouton standarf à droite
        $("input[name='ChoixArmee']").unwrap().wrap("<div id='o_btnLancer' class='o_right'></div>");
        // bouton Sonder et heure de retour (la synchronisation à la seconde n'est pas reprise ici)
        const nbSonde = monProfil.parametre["uniteSonde"].valeur,
            titreSonde = `Envoie ${Texte.echapper(nbSonde)} unité(s) de la première espèce disponible (réglable dans Préférences → Général).`;
        $("#o_btnLancer").before(`<div id="o_btnSonde"><button id='o_sonder' class="o_button o_f_error" title="${titreSonde}">Sonder</button></div>`).after(`<p class="o_centre o_reduce ligne_paire">Votre armée rentrera le <span id="o_retourArmee" class="o_gras">${moment().add(monProfil.getTempsParcours2(this._cible), 's').format("D MMM à HH[h]mm[m]ss[s]")}</span> (RC : <span id="o_retourArmeeRC" class="o_gras">${Temps.roundMinute(monProfil.getTempsParcours2(this._cible)).format("D MMM à HH[h]mm")}</span>).</p>`);
        // prépare le formulaire pour une sonde : première espèce disponible × paramètre « Sonde vers l'ennemi »
        const remplirSonde = () => {
            let premiereUnite = true;
            $("#lieu").val(3);
            for(let i = 1 ; i < 15 ; i++)
                if($("#unite" + i).length){
                    $("#unite" + i).val(premiereUnite ? monProfil.parametre["uniteSonde"].valeur : 0);
                    premiereUnite = false;
                }
        };
        // Sonde envoyée immédiatement, par le bouton du jeu
        $("#o_sonder").click((e) => {
            e.preventDefault();
            $("#o_btnSonde button").prop("disabled", true);
            remplirSonde();
            $("input[name='ChoixArmee']").click();
            return false;
        });
        $("#o_btnSonde button").tooltip({position : {my : "center bottom-10", at : "center top"}, hide : {effect : "fade", duration : 10}});
        Temps.incrementTime(monProfil.getTempsParcours2(this._cible), "o_retourArmee", "o_retourArmeeRC");
    }
    /**
    * Ajoute les fonctionnalités du compte+. Affiche les infos sur l'armée et les fléches dans le tableau des unités.
    *
    * @private
    * @method plus
    */
    plus()
    {
        // retour des attaques en cours, sauvegardées s'il y en a (même lecture que sur Armee.php)
        PageArmee.suivreAttaques(this._boiteComptePlus, false);
    }
}

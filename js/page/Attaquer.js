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
        // statistiques de l'armée choisie : bulle toujours ouverte à droite du formulaire, mise à jour à chaque saisie
        Infobulle.attacher("#formulaireChoixArmee fieldset:eq(1)", {position : "droite", contenu : html, claire : true, ouverte : true, fixe : true});
    }
    ajouterOption()
    {
        // on deplace le bouton standarf à droite
        $("input[name='ChoixArmee']").unwrap().wrap("<div id='o_btnLancer' class='o_right'></div>");
        // bouton Sonder et heure de retour (la synchronisation à la seconde n'est pas reprise ici)
        const nbSonde = PageAttaquer.nombreSonde(), coordonnees = this._cible.x >= 0 && this._cible.y >= 0,
            titreSonde = nbSonde ? `Prépare une sonde de ${nbSonde} unité(s) de la première espèce disponible vers la Loge Impériale, puis demande confirmation avant l'envoi (réglable dans Préférences → Général).`
                : "Réglez d'abord le nombre d'unités de la sonde dans Préférences → Général.";
        const retour = coordonnees
            ? `<p class="o_centre o_reduce ligne_paire">Votre armée rentrera le <span id="o_retourArmee" class="o_gras">${moment().add(monProfil.getTempsParcours2(this._cible), 's').format("D MMM à HH[h]mm[m]ss[s]")}</span> (RC : <span id="o_retourArmeeRC" class="o_gras">${Temps.roundMinute(monProfil.getTempsParcours2(this._cible)).format("D MMM à HH[h]mm")}</span>).</p>`
            : `<p id="o_retourInconnu" class="o_centre o_reduce ligne_paire">Heure de retour inconnue : coordonnées de la cible introuvables.</p>`;
        $("#o_btnLancer").before(`<div id="o_btnSonde"><button id='o_sonder' class="o_button o_f_error" title="${Texte.echapper(titreSonde)}">Sonder</button></div>`).after(retour);
        // Sonde : formulaire rempli puis envoyé par le bouton du jeu, seulement après confirmation du joueur
        $("#o_sonder").click((e) => {
            e.preventDefault();
            const sonde = PageAttaquer.preparerSonde();
            if(!sonde){
                Toast.afficher({...TOAST_WARNING, text : "Sonde impossible : réglez le nombre d'unités de la sonde dans Préférences → Général."});
                return false;
            }
            if(!confirm(`Envoyer une sonde de ${numeral(sonde.nombre).format()} ${sonde.unite} sur ${$("input[name=pseudoCible]").val()} (${sonde.lieu}) ?\nL'attaque part dès que vous confirmez.`)) return false;
            $("#o_btnSonde button").prop("disabled", true);
            PageAttaquer.remplirSonde(sonde);
            $("input[name='ChoixArmee']").click();
            return false;
        });
        Infobulle.attacher("#o_btnSonde button", {position : "dessus"});
        if(coordonnees) Temps.incrementTime(monProfil.getTempsParcours2(this._cible), "o_retourArmee", "o_retourArmeeRC");
    }
    /**
    * Nombre d'unités d'une sonde (préférence « Sonde vers l'ennemi »), 0 s'il n'est pas réglé.
    *
    * @static
    * @return {Integer}
    */
    static nombreSonde()
    {
        return Math.max(0, parseInt(monProfil.parametre["uniteSonde"].valeur) || 0);
    }
    /**
    * Sonde à envoyer : la première espèce du formulaire, le nombre de la préférence, vers la Loge Impériale.
    *
    * @static
    * @return {Object|null} {champ, nombre, unite, lieu}, null si le nombre n'est pas réglé ou s'il n'y a pas d'unité
    */
    static preparerSonde()
    {
        const nombre = PageAttaquer.nombreSonde(), champs = $("input[id^='unite']").filter((i, elt) => /^unite\d+$/.test(elt.id));
        if(!nombre || !champs.length) return null;
        const champ = champs.toArray().sort((a, b) => parseInt(a.id.slice(5)) - parseInt(b.id.slice(5)))[0];
        return {champ : champ.id, nombre, unite : $(champ).parent().parent().find("td:first").text().trim() || "unité(s)",
            lieu : $("#lieu option[value='3']").text().trim() || "Loge Impériale"};
    }
    /**
    * Remplit le formulaire du jeu pour une sonde : lieu 3 (Loge Impériale), la sonde dans son champ, 0 ailleurs.
    *
    * @static
    * @param {Object} sonde preparerSonde()
    */
    static remplirSonde(sonde)
    {
        $("#lieu").val(3);
        $("input[id^='unite']").filter((i, elt) => /^unite\d+$/.test(elt.id)).each((i, elt) => $(elt).val(elt.id === sonde.champ ? sonde.nombre : 0));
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

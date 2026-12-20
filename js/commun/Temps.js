/*
 * commun/Temps.js
 * Durées et dates : conversions, comptes à rebours, heures de fin.
 * Hraesvelg
 **********************************************************************/

/**
* Durées et dates : conversions, comptes à rebours, heures de fin.
*
* @class Temps
*/
class Temps
{
    /**
    * Compte à rebours affiché dans l'élément id. Le temps restant est recalculé depuis l'heure de fin
    * à chaque tic : un onglet en arrière-plan ou une mise en veille ne le font pas dériver.
    * Un seul intervalle sert tous les comptes ; relancer un compte sur le même id remplace le précédent.
    *
    * @param {Number} secondes
    * @param {String} id
    * @param {Object} options format(reste), chaqueSeconde(reste), aZero()
    */
    static compteARebours(secondes, id, options = {})
    {
        Temps._comptes = Temps._comptes || new Map();
        Temps._comptes.set(id, {fin : Date.now() + secondes * 1000, options, dejaFini : secondes <= 0});
        Temps._majComptes();
        if(!Temps._intervalleComptes && Temps._comptes.size)
            Temps._intervalleComptes = setInterval(() => Temps._majComptes(), 1000);
    }
    /**
    * @private
    */
    static _majComptes()
    {
        for(const [id, compte] of Temps._comptes){
            const element = document.getElementById(id);
            if(!element){
                Temps._comptes.delete(id);
                continue;
            }
            const reste = Math.max(0, Math.round((compte.fin - Date.now()) / 1000));
            element.textContent = compte.options.format ? compte.options.format(reste) : Temps.intToTime(reste);
            if(compte.options.chaqueSeconde) compte.options.chaqueSeconde(reste);
            if(reste === 0){
                Temps._comptes.delete(id);
                if(!compte.dejaFini && compte.options.aZero) compte.options.aZero();
            }
        }
        if(!Temps._comptes.size && Temps._intervalleComptes){
            clearInterval(Temps._intervalleComptes);
            Temps._intervalleComptes = null;
        }
    }
    /**
    * Arrête le compte à rebours d'un élément (son texte n'est plus réécrit chaque seconde).
    *
    * @param {String} id
    */
    static arreterCompte(id)
    {
        if(Temps._comptes) Temps._comptes.delete(id);
    }
    /**
    * Formate un nombre entier en temps.
    *
    * @static
    * @method intToTime
    * @param {Integer} val
    * @return {String} La chaine formatée.
    */
    static intToTime(val)
    {
        return val ? moment.duration(Math.floor(Math.abs(val)), 's').format("Y[A ]d[J ]h[h ]m[m ]s[s]").split(" ").filter((elt) => {return parseInt(elt);}).join(" ") : "0 sec";
    }
    /**
    * Convertit une durée écrite en nombre de secondes : somme de chaque « nombre + unité » du texte, où qu'il soit
    * (« 42A 4J 21H 27m 44s », « 2h30m », « 1.5 jour », « 1j 12h - Annuler »). Unités : A (an de 365 jours), J ou jour,
    * h ou heure, m ou min, s ou sec, sans casse ; nombres décimaux acceptés. Une unité suivie d'une lettre
    * (« 12 matériaux ») n'est pas une unité.
    *
    * @static
    * @method timeToInt
    * @param {String} val
    * @return {Integer} le nombre de seconde correspondant la chaine (0 si aucune durée n'est lue).
    */
    static timeToInt(val)
    {
        const SECONDES = {a : 31536000, j : 86400, h : 3600, m : 60, s : 1},
            regexp = /(\d+(?:[.,]\d+)?)\s*(ans?|jours?|heures?|minutes?|min|secondes?|sec|a|j|h|m|s)(?![a-zà-ÿ])/gi;
        let duree = 0;
        for(const [, nombre, unite] of String(val == null ? "" : val).matchAll(regexp))
            duree += parseFloat(nombre.replace(",", ".")) * SECONDES[unite[0].toLowerCase()];
        return Math.round(duree);
    }
    /**
    * Secondes restantes d'une évolution ou d'un mouvement du jeu : le texte de la ligne contient
    * « (secondes, ...) », par exemple dans le compte à rebours d'une construction ou d'une attaque.
    *
    * @static
    * @method secondesRestantes
    * @param {Object|String} elt élément (DOM ou jQuery) ou texte de la ligne
    * @return {Integer} secondes (NaN si la ligne n'en contient pas)
    */
    static secondesRestantes(elt)
    {
        return parseInt(String(typeof elt === "string" ? elt : $(elt).text()).split(",")[0].split("(")[1]);
    }
    /**
    * Arrondie un temps à la minute.
    *
    * @static
    * @method roundMinute
    * @param {Object} temps
    * @return {Object} temps à arrondi a la minute supérieur.
    */
    static roundMinute(temps)
    {
        return moment().add(temps, 's').add(1, "minute").startOf("minute");
    }
    /**
    * Decremente un chrono dynamique toutes les secondes.
    *
    * @static
    * @method decreaseTime
    * @param {Integer} time
    * @param {String} id
    * @return L'affichage du contenue de l'id est decrementé d'une seconde.
    */
    static decreaseTime(time, id)
    {
        // délègue au compte à rebours commun : un seul intervalle, recalculé depuis l'heure de fin
        // (ne dérive pas en arrière-plan) et un seul compte par élément même si on le relance
        Temps.compteARebours(time, id);
    }
    /**
    * Incremente un chrono dynamique toutes les secondes.
    *
    * @static
    * @method incrementTime
    * @param {Integer} time
    * @param {String} id
    * @param {String} idRound
    * @return L'affichage du contenue de l'id est incrementé d'une seconde.
    */
    static incrementTime(time, id, idRound = "")
    {
        let retour = moment().add(time, 's');
        $("#" + id).text(retour.format("D MMM à HH[h]mm[m]ss[s]"));
        if(idRound && retour.seconds() % 60 === 0) $("#" + idRound).text(Temps.roundMinute(time).format("D MMM à HH[h]mm"));
        setTimeout(() => {Temps.incrementTime(time, id, idRound);}, 1000);
    }
    /**
    * Réduit la taille d'une chaine de caractére qui représente une durée.
    *
    * @static
    * @method shortcutTime
    * @param {String} time
    * @return {String} La chaine coupée.
    */
    static shortcutTime(time)
    {
        let tmp = this.intToTime(time).split(" ");
        if(tmp.length > 4)
            return tmp.splice(0, tmp.length - 3).join(" ");
        else if(tmp.length > 3)
            return tmp.splice(0, tmp.length - 2).join(" ");
        else if(tmp.length > 2)
            return tmp.splice(0, tmp.length - 1).join(" ");
        else
            return tmp.join(" ");
    }
    /**
     * Formate une date ISO en format français avec nom du jour court
     *
     * @static
     * @method formaterDateFrancaise
     * @param {String} dateISO - Date au format ISO (ex: "2025-10-09T21:54+01:00")
     * @return {String} Date formatée (ex: "ven. 10 oct. 2025 21:54")
     */
    static formaterDateFrancaise(dateISO)
    {
        try {
            const date = moment(dateISO);

            // Vérifier que la date est valide
            if (!date.isValid()) {
                return "Date invalide";
            }

            // Formater avec moment.js en français
            return date.format("ddd D MMM YYYY HH:mm");
        } catch (error) {
            console.warn("Allianzzz : erreur lors du formatage de la date :", dateISO, error);
            return "Date invalide";
        }
    }
}

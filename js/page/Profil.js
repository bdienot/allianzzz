/*
 * page/Profil.js
 * Page Membre.php : temps de trajet et heure de retour vers un joueur.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /Membre.php?Pseudo=?.
*
* @class PageProfil
* @constructor
*/
class PageProfil
{
    constructor()
    {
        /**
        * Creation du modele profil
        */
        this._profil = null;
    }
    executer()
    {
        this._profil = new Joueur({pseudo : $("h2").text()});
        let regexp = new RegExp("x=(\\d*) et y=(\\d*)"), ligne  = $(".boite_membre").find("a[href^='carte2.php?']").text();
        const coordonnees = ligne.match(regexp);
        this._profil.x = coordonnees ? ~~coordonnees[1] : -1;
        this._profil.y = coordonnees ? ~~coordonnees[2] : -1;
        this._profil.mv = $(".boite_membre table:eq(0) tr:eq(0) td:eq(0)").text().includes("Joueur en vacances");
        this._profil.id = (($("a[href^='commerce.php?ID=']").attr("href") || "").match(/\d+/) || [this._profil.id])[0];
        this._profil.terrain = numeral($(".tableau_score tr:eq(1) td:eq(1)").text()).value();
        // si on consulte un profil différent du sien
        if(!this._profil.estJoueurCourant()){
            // si on a pas de compte+ on affiche le temps de trajet
            !Jeu.comptePlus && this.plus();
            // Affichage du retour dynamique
            $(".boite_membre:first div:first table").append(`<tr><td class='o_right'>Retour le :</td><td id='o_tempsRetour'>${moment().add(monProfil.getTempsParcours2(this._profil), 's').format("D MMM à HH[h]mm[m]ss[s]")}</td></tr><tr><td class='o_right'>Rapport :</td><td id='o_tempsRetourRapport'>${Temps.roundMinute(monProfil.getTempsParcours2(this._profil)).format("D MMM à HH[h]mm")}</td></tr>`);
            Temps.incrementTime(monProfil.getTempsParcours2(this._profil), "o_tempsRetour", "o_tempsRetourRapport");
        }
        return this;
    }
    plus()
    {
        // Affichage du temps de trajet
        $(".boite_membre:first div:first table").append(`<tr><td style='text-align:right'>Temps de trajet :</td><td>${Temps.intToTime(monProfil.getTempsParcours2(this._profil))}</td></tr>`);
        return this;
    }
}

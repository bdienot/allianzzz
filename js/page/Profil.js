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
        const coordonnees = PageProfil.lireCoordonnees($(".boite_membre"));
        this._profil.x = coordonnees ? coordonnees.x : -1;
        this._profil.y = coordonnees ? coordonnees.y : -1;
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
    /**
    * Coordonnées du joueur, lues dans le lien vers la carte (« carte.php?x=37&y=42 », texte « x=37 et y=42 »).
    *
    * @static
    * @param {jQuery} racine boîte du profil
    * @return {Object} {x, y}, ou null si aucun lien n'en donne
    */
    static lireCoordonnees(racine)
    {
        for(const lien of $(racine).find("a[href*='carte']").toArray()){
            const adresse = /[?&]x=(\d+)&(?:amp;)?y=(\d+)/.exec($(lien).attr("href") || "") || /x=(\d+) et y=(\d+)/.exec($(lien).text());
            if(adresse) return {x : parseInt(adresse[1]), y : parseInt(adresse[2])};
        }
        return null;
    }
    plus()
    {
        // Affichage du temps de trajet
        $(".boite_membre:first div:first table").append(`<tr><td style='text-align:right'>Temps de trajet :</td><td>${Temps.intToTime(monProfil.getTempsParcours2(this._profil))}</td></tr>`);
        return this;
    }
}

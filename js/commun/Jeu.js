/*
 * commun/Jeu.js
 * Lecture de la page du jeu : alliance, Compte+, terrain, ressources, mouvements, jeton des formulaires, navigation.
 * Hraesvelg
 **********************************************************************/

/**
* Lecture de la page du jeu : alliance, Compte+, terrain, ressources, mouvements, jeton des formulaires, navigation.
*
* @class Jeu
*/
class Jeu
{
    static get alliance()
    {
        return $("#tag_alliance").text();
    }
    /**
    * Navigue vers une page du jeu comme le ferait un clic sur un lien.
    * Fourmizzz complète les liens vers ses pages de données (Membre.php, alliance.php...) au moment du clic :
    * on passe donc par un vrai lien plutôt que par location.href ou window.open.
    */
    static naviguer(url, nouvelOnglet = false)
    {
        const lien = document.createElement("a");
        lien.href = url;
        if(nouvelOnglet) lien.target = "_blank";
        lien.style.display = "none";
        document.body.appendChild(lien);
        lien.dispatchEvent(new MouseEvent("mousedown", {bubbles : true}));
        lien.click();
        lien.remove();
    }
    /**
    * Renvoie si le joueur à du compte plus.
    *
    * @static
    * @method comptePlus
    * @return {Boolean} Vrai si le joueur a du compte plus, faux sinon.
    */
    static get comptePlus()
    {
        return $("#menuComptePlus a.boutonStatJoueur").length && $("#menuComptePlus a.boutonStatJoueur").text() === "Stat" ? true : false;
    }
    /**
    * Renvoie le terrain du joueur en cm².
    *
    * @static
    * @method terrain
    * @return {Integer} le de nombre de cm².
    */
    static get terrain()
    {
        return parseInt($("#quantite_tdc").text());
    }
    /**
    * Renvoie le nombre d'ouvrières.
    *
    * @static
    * @method ouvrieres
    * @return {Integer} le nombre d'ouvriére.
    */
    static get ouvrieres()
    {
        return parseInt($("#nb_ouvrieres").text());
    }
    /**
    * Renvoie le nombre de nourritures en stock dans l'entrepot.
    *
    * @static
    * @method nourriture
    * @return {Integer} le quantité de nourritures.
    */
    static get nourriture()
    {
        return parseInt($("#nb_nourriture").text());
    }
    /**
    * Renvoie le nombre de materiaux en stock dans l'entrepot.
    *
    * @static
    * @method materiaux
    * @return {Integer} le quantité de materiaux.
    */
    static get materiaux()
    {
        return parseInt($("#nb_materiaux").text());
    }
}

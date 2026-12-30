/*
 * commun/Jeu.js
 * Lecture de la page du jeu : alliance, Compte+, terrain, ressources, navigation.
 * Hraesvelg
 **********************************************************************/

/**
* Lecture de la page du jeu : alliance, Compte+, terrain, ressources, navigation.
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
    * Seules les pages du jeu (chemin relatif « page.php?… ») sont acceptées : ni autre site, ni « javascript: ».
    *
    * @return {Boolean} false si l'adresse a été refusée
    */
    static naviguer(url, nouvelOnglet = false)
    {
        if(!Jeu.estPageDuJeu(url)){
            console.warn("Allianzzz : adresse refusée :", url);
            return false;
        }
        const lien = document.createElement("a");
        lien.href = url;
        if(nouvelOnglet) lien.target = "_blank";
        lien.style.display = "none";
        document.body.appendChild(lien);
        lien.dispatchEvent(new MouseEvent("mousedown", {bubbles : true}));
        lien.click();
        lien.remove();
        return true;
    }
    /**
    * Adresse relative d'une page du jeu : « Membre.php?Pseudo=… », « alliance.php?Membres », « fourmiliere.php#o_armee ».
    */
    static estPageDuJeu(url)
    {
        return /^[A-Za-z][\w-]*\.php(\?[^#:]*)?(#[\w-]*)?$/.test(String(url == null ? "" : url));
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
        const bouton = $("#menuComptePlus a.boutonStatJoueur");
        return bouton.length > 0 && bouton.text() === "Stat";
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
    /**
    * Remplissage d'un entrepôt affiché par la jauge du jeu, en % (arrondi par le jeu) ; NaN s'il est absent.
    *
    * @param {String} ressource "nourriture" ou "materiaux"
    */
    static jauge(ressource)
    {
        const m = ($("#tableau_boite_info .jauge_" + ressource).first().attr("style") || "").match(/width\s*:\s*([\d.]+)%/);
        return m ? parseFloat(m[1]) : NaN;
    }
}

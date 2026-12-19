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
    * Jeton anti-rejeu d'un formulaire du jeu, tel que le jeu le fournit : "nom=valeur", ou null.
    * id="t" désigne à la fois la table principale et le champ caché du jeton ; "#t" ne renvoie que la
    * table (premier élément portant cet id) : on vise donc explicitement le dernier <input id="t">.
    *
    * @param {Object} page objet jQuery (page courante ou Dom.parseHtml)
    */
    static jetonFormulaire(page = $(document))
    {
        let input = page.find("input[id='t']").last();
        if(!input.length) input = page.find("input[name='t']").last();
        return input.length && input.attr("name") && input.attr("value") != null ? input.attr("name") + "=" + input.attr("value") : null;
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
    /**
    * Nombre de mouvements en cours lus dans le texte d'une page du jeu : attaques et renforts
    * (« - Vous allez attaquer », « - Des renforts arrivent ») ou chasses (« - Vos chasseuses vont conquérir »).
    *
    * @static
    * @method mouvementsEnCours
    * @param {String} type "attaque" ou "chasse"
    * @param {String} texte texte de la page (ou de la boîte qui liste les mouvements)
    * @return {Integer}
    */
    static mouvementsEnCours(type, texte)
    {
        const motif = type === "chasse" ? /- Vos chasseuses vont conquérir/g : /- Vous allez attaquer|- Des renforts arrivent/g;
        return String(texte || "").split(motif).length - 1;
    }
    /**
    * Places d'attaque ou de chasse restantes : niveau de vitesse d'attaque (ou de chasse) + 1, moins les mouvements en cours.
    *
    * @static
    * @method placesRestantes
    * @param {String} type "attaque" ou "chasse"
    * @param {String} texte texte de la page (ou de la boîte qui liste les mouvements)
    * @return {Integer}
    */
    static placesRestantes(type, texte)
    {
        return monProfil.niveauRecherche[type === "chasse" ? RECH.VITESSE_CHASSE : RECH.VITESSE_ATTAQUE] + 1 - Jeu.mouvementsEnCours(type, texte);
    }
    /**
    * Flèches « précédent » / « suivant » des listes d'émoticônes du jeu (chat, messagerie) :
    * remplace leur onclick par un gestionnaire qui fait tourner les listes en boucle.
    *
    * @static
    * @method flechesSmiley
    * @param {String|Integer} id suffixe des éléments du jeu (0 pour le formulaire principal)
    */
    static flechesSmiley(id)
    {
        const listes = "#tousLesSmiley" + id + " > div", afficher = (sens) => {
            const visible = $(listes + ":visible").hide(), voisine = sens < 0 ? visible.prev() : visible.next();
            (voisine.length ? voisine : $(listes)[sens < 0 ? "last" : "first"]()).show();
        };
        $("#smileyPrecedent" + id).html(`<img title='Précédent' class='o_cursor' src='images/bouton/fleche-champs-gauche.gif'/>`).removeAttr("onclick").click(() => afficher(-1));
        $("#smileySuivant" + id).html(`<img title='Suivant' class='o_cursor' src='images/bouton/fleche-champs-droite.gif'/>`).removeAttr("onclick").click(() => afficher(1));
    }
}

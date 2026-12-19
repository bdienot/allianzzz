/*
 * boite/Boite.js
 * Classe de base des boîtes (fenêtres) de l'outil : affichage, fermeture, thème et aides de saisie.
 * Hraesvelg
 **********************************************************************/

/**
 * Classe abstraite pour la creation de boite.
 * Les couleurs du thème sont des variables CSS (cf. appliquerTheme et css/allianzzz.css).
 *
 * @class Boite
 * @constructor
 */
class Boite
{
    constructor(idBoite, titre, content = "")
    {
        /**
        * id de la boite.
        *
        * @private
        * @property titre
        * @type string
        */
        this._id = idBoite;
        /**
        * titre de la boite.
        *
        * @private
        * @property titre
        * @type string
        */
        this._titre = titre;
        /**
        * Contenue html de la boite.
        *
        * @private
        * @property content
        * @type string
        */
        this._content = content;
    }
    /**
    * Affiche la boite, en fenêtre modale : centrée à l'écran, sur un fond assombri et flouté.
    * Elle reste centrée quand son contenu change de taille, tant qu'elle n'a pas été déplacée.
    *
    * @private
    * @method afficher
    * @return {Boolean} true si la boite vient d'être créée
    */
    afficher()
    {
        let bCreate = false;
        Boite.appliquerTheme();
        if(!$("#" + this._id).length){
            $("body").append(`<div id='${this._id}' class='o_content' role='dialog' aria-modal='true'><span class='o_titre'>${this._titre}</span><div id="${this._id}Close" class='o_close'><b></b><b></b><b></b><b></b></div>${this._content}</div>`);
            const boite = $("#" + this._id);
            // déplacée à la souris : elle garde sa place jusqu'à sa prochaine ouverture
            boite.draggable({handle : ".o_titre", stack : ".o_content", start : () => boite.data("deplacee", true)});
            if(window.ResizeObserver)
                new ResizeObserver(() => {
                    if(!boite.data("deplacee") && boite.is(":visible") && !boite.is(":animated")) Boite.centrer(boite);
                }).observe(boite[0]);
            bCreate = true;
        }
        const boite = $("#" + this._id).data("deplacee", false);
        Boite._ouvertes.add(this);
        Boite._fond().stop(true).fadeIn(200);
        Boite.centrer(boite);
        boite.show(EFFET[monProfil.parametre["boiteShow"].valeur].toLowerCase(), () => {
            if(!boite.data("deplacee")) Boite.centrer(boite);
        });
        return bCreate;
    }
    /**
    * Cache la boite (effet choisi dans les préférences) et, si c'était la dernière ouverte, le fond.
    *
    * @private
    * @method masquer
    */
    masquer()
    {
        $("#" + this._id).hide(EFFET[monProfil.parametre["boiteHide"].valeur].toLowerCase());
        Boite._ouvertes.delete(this);
        if(!Boite._ouvertes.size) Boite._fond().stop(true).fadeOut(200);
        return this;
    }
    /**
    * Place une boite au centre de la fenêtre du navigateur (jamais au-dessus du bord haut ou gauche).
    *
    * @method centrer
    * @param {jQuery} boite
    */
    static centrer(boite)
    {
        boite.css({left : Math.max(0, (window.innerWidth - boite.outerWidth()) / 2) + "px", top : Math.max(0, (window.innerHeight - boite.outerHeight()) / 2) + "px"});
    }
    /**
    * Fond des fenêtres modales, créé au premier usage : un clic dessus ou la touche Échap ferment les boites ouvertes.
    *
    * @private
    * @method _fond
    * @return {jQuery}
    */
    static _fond()
    {
        let fond = $("#o_fondModal");
        if(!fond.length){
            fond = $("<div id='o_fondModal'></div>").appendTo("body").on("click", () => Boite.fermerToutes());
            $(document).on("keydown.o_modal", (e) => {
                if(e.key === "Escape" && Boite._ouvertes.size) Boite.fermerToutes();
            });
            // fenêtre redimensionnée : les boites non déplacées restent centrées
            $(window).on("resize.o_modal", () => $(".o_content:visible").each((i, elt) => {
                if(!$(elt).data("deplacee")) Boite.centrer($(elt));
            }));
        }
        return fond;
    }
    /**
    * Ferme toutes les boites ouvertes.
    *
    * @method fermerToutes
    */
    static fermerToutes()
    {
        [...Boite._ouvertes].forEach((boite) => boite.masquer());
    }
    /**
    * Pose les couleurs du thème (préférences « Apparence ») en variables CSS sur la racine du document :
    * les règles de css/allianzzz.css (fond, bordure, titres, onglets, zébrage des tableaux…) les utilisent.
    * A rappeler quand une couleur change : l'aperçu est immédiat.
    *
    * @method appliquerTheme
    */
    static appliquerTheme()
    {
        for(const [variable, parametre] of Object.entries(Boite.VARIABLES_THEME)){
            const valeur = monProfil.parametre[parametre] ? monProfil.parametre[parametre].valeur : "";
            if(valeur) document.documentElement.style.setProperty(variable, valeur);
            else document.documentElement.style.removeProperty(variable);
        }
    }
    /**
    * Onglets jQuery UI d'une boite, sans le style « ui-widget » (police et couleurs du thème jQuery UI).
    *
    * @method creerOnglets
    * @param {String} selecteur
    * @param {Object} options options de tabs()
    */
    static creerOnglets(selecteur, options = {})
    {
        return $(selecteur).tabs(options).removeClass("ui-widget");
    }
    /**
    * Ajoute les evenements propres à la boite.
    *
    * @private
    * @method event
    */
    event()
    {
        $("#" + this._id + "Close").click((e) => {this.masquer();});
        return this;
    }
}
/**
* Boites ouvertes (le fond modal reste affiché tant qu'il en reste une).
*/
Boite._ouvertes = new Set();
/**
* Variables CSS du thème et paramètre de couleur correspondant.
*/
Boite.VARIABLES_THEME = {"--o-couleur1" : "couleur1", "--o-couleur2" : "couleur2", "--o-couleur3" : "couleur3", "--o-titre" : "couleurTitre", "--o-texte" : "couleurTexte"};

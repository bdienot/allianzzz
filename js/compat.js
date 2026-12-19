/*
 * compat.js
 * Petits remplacements de bibliothèques, chargés juste après jQuery UI et avant Chart.js.
 **********************************************************************/

// Chart.js appelle requestAnimationFrame sans son objet : dans un script d'extension, l'appel
// échoue (« Illegal invocation ») si la fonction n'est pas liée à window.
window.requestAnimationFrame = window.requestAnimationFrame.bind(window);

/**
* Thème jQuery UI limité aux éléments d'Allianzzz : la feuille css/jquery-ui/jquery-ui.min.css ne s'applique que sous
* la classe « o_ui » (cf. outils/limiter-css.js), pour ne pas restyler les éléments jQuery UI du jeu ni ceux des
* autres extensions. Chaque élément créé par le jQuery UI de l'extension reçoit donc cette classe :
* - la racine des widgets qui ont leur propre affichage (onglets, spinner, curseur, barre de progression, menu
*   d'autocomplétion…) ;
* - les infobulles, ajoutées à <body>, à leur création.
* Les widgets sans affichage propre (déplacement, infobulle posée sur un élément du jeu) ne marquent pas leur cible.
*/
(function($)
{
    if(!$.Widget) return;
    const SANS_AFFICHAGE = ["mouse", "draggable", "droppable", "resizable", "selectable", "sortable", "tooltip"];
    const creer = $.Widget.prototype._createWidget;
    $.Widget.prototype._createWidget = function()
    {
        const retour = creer.apply(this, arguments);
        if(!SANS_AFFICHAGE.includes(this.widgetName)) this.widget().addClass("o_ui");
        return retour;
    };
    if($.ui && $.ui.tooltip){
        const bulle = $.ui.tooltip.prototype._tooltip;
        $.ui.tooltip.prototype._tooltip = function()
        {
            const retour = bulle.apply(this, arguments);
            retour.tooltip.addClass("o_ui");
            return retour;
        };
    }
})(jQuery);

/**
* Format des spinners jQuery UI (option numberFormat), en remplacement de Globalize, avec le même résultat :
* - "i"  : séparateurs de milliers de la langue du navigateur (12 345) ;
* - "dN" : entier complété à N chiffres (07) ;
* à la lecture, les espaces et virgules de séparation sont ignorés.
*/
(function($)
{
    if(!$.ui || !$.ui.spinner) return;
    $.widget("ui.spinner", $.ui.spinner, {
        _parse : function(valeur)
        {
            if(typeof valeur === "string" && valeur !== "")
                valeur = this.options.numberFormat ? Number(valeur.replace(/[\s  ,]/g, "")) : +valeur;
            return valeur === "" || isNaN(valeur) ? null : valeur;
        },
        _format : function(valeur)
        {
            const format = this.options.numberFormat;
            if(valeur === "" || !format) return valeur;
            if(format === "i") return Number(valeur).toLocaleString();
            const chiffres = /^d(\d*)$/i.exec(format);
            if(!chiffres) return valeur;
            const entier = String(Math.trunc(Math.abs(valeur))).padStart(+chiffres[1] || 0, "0");
            return (valeur < 0 ? "-" : "") + entier;
        }
    });
})(jQuery);

/**
* Copie dans le presse-papiers au clic, en remplacement de Clipboard.js (même principe : un gestionnaire délégué).
* Un sélecteur déjà inscrit est mis à jour (pas de gestionnaire en double).
*
* @param {String} selecteur éléments déclencheurs
* @param {Function} texte renvoie le texte à copier (appelée au moment du clic)
* @param {String} succes message en cas de réussite
* @param {String} echec message en cas d'échec
*/
function copierAuClic(selecteur, texte, succes, echec = "La copie a échoué.")
{
    copierAuClic._cibles = copierAuClic._cibles || new Map();
    copierAuClic._cibles.set(selecteur, {texte, succes, echec});
    if(copierAuClic._actif) return;
    copierAuClic._actif = true;
    $(document).on("click", (e) => {
        for(const [sel, cible] of copierAuClic._cibles){
            if(!$(e.target).closest(sel).length) continue;
            e.preventDefault();
            copierTexte(String(cible.texte())).then(
                () => $.toast({...TOAST_SUCCESS, text : cible.succes}),
                () => $.toast({...TOAST_ERROR, text : cible.echec})
            );
            return;
        }
    });
}
/**
* Copie un texte : API du presse-papiers, ou à défaut l'ancienne méthode (zone de texte + execCommand).
*
* @return {Promise}
*/
function copierTexte(texte)
{
    const ancienne = () => {
        const zone = $("<textarea readonly style='position:fixed;top:-1000px;opacity:0'></textarea>").val(texte).appendTo("body");
        zone[0].select();
        const ok = document.execCommand("copy");
        zone.remove();
        return ok ? Promise.resolve() : Promise.reject(new Error("copie refusée"));
    };
    if(navigator.clipboard && navigator.clipboard.writeText)
        return navigator.clipboard.writeText(texte).catch(ancienne);
    try{ return ancienne(); }catch(erreur){ return Promise.reject(erreur); }
}

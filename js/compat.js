/*
 * compat.js
 * Petits remplacements de bibliothèques, chargés juste après jQuery et avant Chart.js.
 **********************************************************************/

// Chart.js appelle requestAnimationFrame sans son objet : dans un script d'extension, l'appel
// échoue (« Illegal invocation ») si la fonction n'est pas liée à window.
window.requestAnimationFrame = window.requestAnimationFrame.bind(window);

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
                () => Toast.afficher({...TOAST_SUCCESS, text : cible.succes}),
                () => Toast.afficher({...TOAST_ERROR, text : cible.echec})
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

/*
 * commun/Dom.js
 * Outils de page : analyse de HTML, traitement par lots, suggestions de la recherche de joueurs et d'alliances.
 * Hraesvelg
 **********************************************************************/

/**
* Outils de page : analyse de HTML, traitement par lots, suggestions de la recherche de joueurs et d'alliances.
*
* @class Dom
*/
class Dom
{
    /**
    * Analyse une page HTML dans un document inerte (aucun script exécuté, aucune image chargée)
    * et renvoie un objet jQuery sur ce document.
    */
    static parseHtml(html)
    {
        return $(new DOMParser().parseFromString(String(html == null ? "" : html), "text/html"));
    }
    /**
    * Exécute des tâches (fonctions renvoyant une promesse) avec au plus "simultanees" en parallèle.
    *
    * @return {Promise<Array>} les résultats dans l'ordre des tâches (false pour une tâche en erreur).
    */
    static async executerParLots(taches, simultanees = 3)
    {
        const resultats = new Array(taches.length);
        let suivante = 0;
        const travailleur = async () => {
            while(suivante < taches.length){
                const indice = suivante++;
                try{
                    resultats[indice] = await taches[indice]();
                }catch(erreur){
                    resultats[indice] = false;
                }
            }
        };
        await Promise.all(Array.from({length : Math.min(simultanees, taches.length)}, travailleur));
        return resultats;
    }
    /**
    * Suggestions de la recherche de la boîte Compte+ : 3 joueurs et 3 alliances au plus. Une alliance est affichée
    * avec son tag, pour la distinguer d'un joueur du même nom (texte affiché par l'autocomplétion, jamais du HTML).
    *
    * @param {Object} data résultat de ApiFourmizzz.rechercher (export public de l'API) ; toute autre donnée est ignorée
    * @return {Array} [{value, label, url}]
    */
    static extraitRecherche(data)
    {
        const element = [];
        if(!data || !data.api) return element;
        for(const j of data.joueurs.slice(0, 3))
            element.push({value : j.pseudo, url : "Membre.php?Pseudo=" + encodeURIComponent(j.pseudo)});
        for(const a of data.alliances.slice(0, 3))
            element.push({value : a.name, label : `[${a.tag}] ${a.name}`, url : "classementAlliance.php?alliance=" + encodeURIComponent(a.tag)});
        return element;
    }
}

/*
 * commun/Dom.js
 * Outils de page : analyse de HTML, traitement par lots, observation des ajouts, adresses, tableaux triables.
 * Hraesvelg
 **********************************************************************/

/**
* Outils de page : analyse de HTML, traitement par lots, observation des ajouts, adresses, tableaux triables.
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
    * Extrait les paramétres d'une URL.
    *
    * @static
    * @method extractUrlParams
    * @return {Array} La liste associatives des paramétres.
    */
    static extractUrlParams()
    {
        let f = new Array(), t = location.search.substring(1).split('&');
        if(t.join("&") !== ""){
            for(let elt of t){
                let x = elt.split('=');
                f["" + x[0]] = "" + x[1];
            }
        }
        return f;
    }
    static extraitRecherche(data, joueur = true, alliance = true)
    {
        let element = new Array(), cptJ = alliance ? 3 : 6, cptA = joueur ? 3 : 6;
        // résultat de ApiFourmizzz.rechercher (export public de l'API) ; toute autre donnée est ignorée
        if(!data || !data.api) return element;
        if(joueur)
            for(const j of data.joueurs.slice(0, cptJ))
                element.push({value : j.pseudo, value_avec_html : Texte.echapper(j.pseudo), url : "Membre.php?Pseudo=" + encodeURIComponent(j.pseudo)});
        if(alliance)
            for(const a of data.alliances.slice(0, cptA))
                element.push({value : a.name, value_avec_html : `<span class="o_nowrap"><strong>${Texte.echapper(a.tag)}</strong> ${Texte.echapper(a.name)}</span>`, tag : a.tag, url : "classementAlliance.php?alliance=" + encodeURIComponent(a.tag)});
        return element;
    }
}

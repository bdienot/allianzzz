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
    * Appelle callback({target : noeud}) pour chaque élément ajouté dans les éléments du sélecteur.
    * Remplace l'évènement "DOMNodeInserted", supprimé de Chrome.
    */
    static surAjout(selecteur, callback)
    {
        $(selecteur).each((i, conteneur) => {
            new MutationObserver((mutations) => {
                for(const mutation of mutations)
                    for(const noeud of mutation.addedNodes)
                        if(noeud.nodeType === Node.ELEMENT_NODE && noeud.isConnected){
                            try{
                                callback({target : noeud, currentTarget : conteneur});
                            }catch(erreur){
                                console.warn("Allianzzz : erreur en traitant un élément ajouté à la page", erreur);
                            }
                        }
            }).observe(conteneur, {childList : true, subtree : true});
        });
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
    /**
    * Options communes des tableaux DataTables d'Allianzzz (sans pagination ni ligne d'information,
    * boutons colonnes / copie / CSV / Excel, textes en français).
    *
    * @static
    * @method optionsDataTable
    * @param {String} aucunResultat texte affiché quand le filtre ne trouve rien
    * @param {Object} options options propres au tableau (columnDefs, order, stripeClasses...), prioritaires
    * @return {Object} options à passer à DataTable()
    */
    static optionsDataTable(aucunResultat, options = {})
    {
        return {
            bInfo : false,
            bPaginate : false,
            bAutoWidth : false,
            dom : "Bfrti",
            buttons : ["colvis", "copyHtml5", "csvHtml5", "excelHtml5"],
            order : [],
            responsive : true,
            language : {
                zeroRecords : aucunResultat,
                infoEmpty : "Aucun enregistrement",
                infoFiltered : "(Filtré par _MAX_ enregistrements)",
                search : "Rechercher : ",
                buttons : {colvis : "Colonnes", copy : "Copier", copyTitle : "Copié dans le presse-papiers", copySuccess : {_ : "%d lignes copiées", 1 : "1 ligne copiée"}}
            },
            ...options
        };
    }
}

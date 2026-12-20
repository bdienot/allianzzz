/*
 * service/Production.js
 * Adapté d'un code de GuiEpi (GPL-3.0).
 **********************************************************************/

/**
* Production de ressources : lecture, délais avant d'avoir assez de ressources, remplissage des entrepôts.
*
* @class Production
*/
class Production
{
    /**
    * Lignes du tableau de l'infobulle du terrain de la boîte d'infos, que le jeu écrit dans un script de la page.
    *
    * @return {jQuery|null} lignes (tr), null si l'infobulle est absente ou illisible
    */
    static lignesInfobulle()
    {
        const script = $("script").toArray().map((s) => s.textContent).find((t) => t.includes("#boite_info_tdc") && t.includes("Total par Jour")),
            contenu = script && script.match(/content:\s*"((?:[^"\\]|\\.)*)"/);
        if(!contenu) return null;
        try{ return Dom.parseHtml(JSON.parse(`"${contenu[1]}"`).replace(/<img\b[^>]*>/gi, "")).find("tr"); }catch(e){ return null; }
    }
    /**
    * Production par jour lue dans l'infobulle du terrain (ligne « Total par Jour »).
    *
    * @return {Object|null} {nourriture, materiaux, retour : null}
    */
    static productionParJour()
    {
        const lignes = Production.lignesInfobulle();
        if(!lignes) return null;
        const ligne = lignes.filter((i, tr) => $(tr).text().includes("Total par Jour")),
            valeur = (i) => parseInt(ligne.find(`td:eq(${i})`).text().replace(/[^\d-]/g, "")) || 0;
        return ligne.length ? {nourriture : valeur(1), materiaux : valeur(2), retour : null} : null;
    }
}

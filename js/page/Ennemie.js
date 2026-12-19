/*
 * page/Ennemie.js
 * Page ennemie.php (liste des ennemis) : temps de trajet jusqu'à chaque ennemi.
 * Hraesvelg
 **********************************************************************/

/**
* Ajoute une colonne « Temps » (durée d'une attaque, selon la vitesse d'attaque du joueur) à la liste des ennemis.
*
* @class PageEnnemie
* @constructor
*/
class PageEnnemie
{
    /**
    * Point d'entrée de la page.
    *
    * @method executer
    */
    executer()
    {
        const va = monProfil.niveauRecherche[RECH.VITESSE_ATTAQUE];
        $("#tabEnnemie tr:eq(0) th:eq(5)").after("<th class='o_centre'>Temps</th>");
        $("#tabEnnemie tr:gt(0)").each((i, ligne) => {
            const distance = parseInt($(ligne).find("td:eq(5)").text());
            $(ligne).find("td:eq(5)").after(`<td class='o_centre'>${Temps.intToTime(Trajet.tempsDistance(va, distance))}</td>`);
        });
        return this;
    }
}

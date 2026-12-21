/*
 * donnees/couts.js
 * Adapté d'un code de GuiEpi (GPL-3.0).
 *
 * Effets des constructions par niveau, pour la synthèse et les convois (relevés vérifiés sur les pages du jeu,
 * serveur s4, décembre 2026) :
 *  - Champignonnière : 72 × 1,7^niveau nourriture par jour (arrondi inférieur) ;
 *  - entrepôts : 500 + 1 200 × 2^niveau ;
 *  - Étable à pucerons : une ouvrière porte 10 + niveau / 2 ressources en convoi.
 **********************************************************************/

/**
* Effets par niveau des constructions.
*
* @class Couts
*/
class Couts
{
    /**
    * Capacité d'un entrepôt (nourriture ou matériaux) au niveau donné.
    */
    static capaciteEntrepot(niveau)
    {
        return 500 + 1200 * Math.pow(2, niveau);
    }
    /**
    * Production de nourriture par jour de la Champignonnière au niveau donné.
    */
    static productionChampignonniere(niveau)
    {
        // tronquée par le jeu (5 022 au niveau 8, pas 5 023)
        return niveau > 0 ? Math.floor(Couts.PROD_CHAMPIGNONNIERE * Math.pow(Couts.RATIO_PROD_CHAMPIGNONNIERE, niveau) + 1e-6) : 0;
    }
    /**
    * Ressources portées par une ouvrière en convoi selon le niveau d'Étable à pucerons : 10 + niveau / 2.
    * Seule implémentation de la formule (commerce, convois).
    *
    * @param {Integer} niveau niveau d'étable ; par défaut celui du joueur (0 s'il est inconnu)
    */
    static chargeOuvriere(niveau = parseInt(monProfil.niveauConstruction[CONSTR.ETABLE_PUCERONS]) || 0)
    {
        return 10 + niveau / 2;
    }
}
// production de base de la Champignonnière (nourriture par jour) et sa croissance par niveau
Couts.PROD_CHAMPIGNONNIERE = 72;
Couts.RATIO_PROD_CHAMPIGNONNIERE = 1.7;

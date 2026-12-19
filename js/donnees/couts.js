/*
 * donnees/couts.js
 * Adapté d'un code de GuiEpi (GPL-3.0).
 *
 * Coûts, temps et effets des constructions et recherches, par niveau.
 * Seules les valeurs du niveau 1 sont stockées, les niveaux suivants s'en déduisent
 * (relevés de GuiEpi, vérifiés et corrigés sur les pages du jeu, serveur s4, décembre 2026) :
 *  - temps hors bonus : × 1,6 par niveau pour une construction, × 1,7 pour une recherche, tant que le temps du
 *    niveau précédent est inférieur à 27 jours ; puis × 1,3 jusqu'à 270 jours ; puis × 1,2 (Couts.tempsBrut) ;
 *  - coûts : × 2 par niveau (× 1,85 pour les matériaux de la Champignonnière) ;
 *  - Architecture (recherche 3) : temps des constructions × 0,9 par niveau ;
 *  - Salle d'analyse (construction 6) : temps des recherches × 0,9 par niveau ;
 *  - Champignonnière : 72 × 1,7^niveau nourriture par jour (arrondi inférieur) ; son temps suit des paliers de
 *    niveau (× 1,3 dès le niveau 24, × 1,2 dès 32, × 1,12 dès 38), relevés par Axel Lavoie (licence MIT).
 * Vérifié à la seconde et à l'unité près sur 13 constructions et 10 recherches (niveaux 12 à 39).
 * Les indices suivent l'ordre des pages du jeu, comme CONSTRUCTION / RECHERCHE,
 * monProfil.niveauConstruction / niveauRecherche.
 **********************************************************************/

/**
* Constructions, ordre de construction.php.
* t : temps du niveau 1 (s), m : matériaux du niveau 1, max : niveau maximal,
* mR : rapport de coût propre (Champignonnière), prod : production de base (Champignonnière : prod × 1,7^niveau),
* paliers : niveaux à partir desquels le temps croît de × 1,3, × 1,2 puis × 1,12 (Champignonnière ; les autres
* suivent les seuils de temps de Couts.tempsBrut).
*/
const COUTS_CONSTRUCTIONS = [
    {nom : "Champignonnière", t : 120, m : 90, max : 50, mR : 1.85, prod : 72, paliers : [24, 32, 38]},
    {nom : "Entrepôt de Nourriture", t : 180, m : 600, max : 50},
    {nom : "Entrepôt de Matériaux", t : 180, m : 600, max : 50},
    {nom : "Couveuse", t : 180, m : 600, max : 50},
    {nom : "Solarium", t : 1000, m : 2000, max : 50},
    {nom : "Laboratoire", t : 300, m : 1400, max : 50},
    {nom : "Salle d'analyse", t : 300, m : 1400, max : 50},
    {nom : "Salle de combat", t : 120, m : 300, max : 50},
    {nom : "Caserne", t : 200, m : 800, max : 50},
    {nom : "Dôme", t : 400, m : 3500, max : 50},
    {nom : "Loge Impériale", t : 500, m : 5000, max : 50},
    {nom : "Étable à pucerons", t : 500, m : 1500, max : 50},
    {nom : "Étable à cochenilles", t : 150, m : 10000, max : 36}
];
/**
* Recherches, ordre de laboratoire.php.
* t : temps du niveau 1 (s), o : ouvrières du niveau 1 (absent : aucune), p : nourriture, m : matériaux.
*/
const COUTS_RECHERCHES = [
    {nom : "Technique de ponte", t : 120, p : 120, m : 120, max : 50},
    {nom : "Bouclier Thoracique", t : 120, o : 80, p : 200, m : 300, max : 50},
    {nom : "Armes", t : 120, o : 80, p : 300, m : 200, max : 50},
    {nom : "Architecture", t : 200, p : 100, m : 200, max : 50},
    {nom : "Communication avec les animaux", t : 120, o : 80, p : 200, m : 500, max : 50},
    {nom : "Vitesse de chasse", t : 200, o : 50, p : 4000, m : 2500, max : 50},
    {nom : "Vitesse d'attaque", t : 200, p : 3000, m : 1000, max : 50},
    {nom : "Génétique", t : 180, o : 1000, p : 3000, m : 10000, max : 50},
    {nom : "Acide", t : 10000, o : 5000, p : 100000, m : 300000, max : 30},
    {nom : "Poison", t : 50000, o : 250000, p : 40000000, m : 15000000, max : 20}
];

/**
* Calculs de coûts et de temps par niveau.
*
* @class Couts
*/
class Couts
{
    /**
    * Temps (s) pour monter une construction au niveau donné.
    *
    * @param {Integer} indice construction
    * @param {Integer} niveau niveau visé (1 = première construction)
    * @param {Integer} architecture niveau d'Architecture
    */
    static tempsConstruction(indice, niveau, architecture = 0)
    {
        const item = COUTS_CONSTRUCTIONS[indice];
        return Math.round(Couts.tempsBrut(item.t, Couts.RATIO_TEMPS_CONSTRUCTION, niveau, item.paliers) * Math.pow(Couts.RATIO_BONUS, Math.max(0, architecture)));
    }
    /**
    * Temps hors bonus (s) du niveau donné : le temps du niveau 1 est multiplié à chaque niveau par le rapport
    * de départ tant qu'il est inférieur à 27 jours, puis par 1,3 jusqu'à 270 jours, puis par 1,2.
    * Avec des paliers de niveau [a, b, c] : × 1,3 pour atteindre les niveaux a à b - 1, × 1,2 de b à c - 1, × 1,12 ensuite.
    *
    * @param {Number} temps temps du niveau 1
    * @param {Number} rapport rapport de départ (1,6 construction, 1,7 recherche)
    * @param {Integer} niveau niveau visé
    * @param {Array} paliers paliers de niveau (Champignonnière), sinon seuils de temps
    */
    static tempsBrut(temps, rapport, niveau, paliers = null)
    {
        for(let n = 2 ; n <= niveau ; n++){
            if(paliers)
                temps *= n >= paliers[2] ? Couts.RATIO_PALIER_3 : (n >= paliers[1] ? Couts.RATIO_TEMPS_3 : (n >= paliers[0] ? Couts.RATIO_TEMPS_2 : rapport));
            else
                temps *= temps < Couts.SEUIL_TEMPS_1 ? rapport : (temps < Couts.SEUIL_TEMPS_2 ? Couts.RATIO_TEMPS_2 : Couts.RATIO_TEMPS_3);
        }
        return temps;
    }
    /**
    * Temps (s) pour monter une recherche au niveau donné.
    *
    * @param {Integer} salleAnalyse niveau de la Salle d'analyse
    */
    static tempsRecherche(indice, niveau, salleAnalyse = 0)
    {
        return Math.round(Couts.tempsBrut(COUTS_RECHERCHES[indice].t, Couts.RATIO_TEMPS_RECHERCHE, niveau) * Math.pow(Couts.RATIO_BONUS, Math.max(0, salleAnalyse)));
    }
    /**
    * Matériaux pour monter une construction ou une recherche au niveau donné.
    *
    * @param {Boolean} recherche
    */
    static materiaux(recherche, indice, niveau)
    {
        const item = recherche ? COUTS_RECHERCHES[indice] : COUTS_CONSTRUCTIONS[indice];
        // les coûts en ×2 sont entiers ; celui de la Champignonnière (×1,85) est tronqué par le jeu
        return Math.floor(item.m * Math.pow(item.mR || Couts.RATIO_COUT, niveau - 1) + 1e-6);
    }
    /**
    * Nourriture pour monter une recherche au niveau donné (les constructions n'en coûtent pas).
    */
    static nourriture(indice, niveau)
    {
        return Math.round(COUTS_RECHERCHES[indice].p * Math.pow(Couts.RATIO_COUT, niveau - 1));
    }
    /**
    * Ouvrières pour monter une recherche au niveau donné (0 si elle n'en coûte pas).
    */
    static ouvrieres(indice, niveau)
    {
        const item = COUTS_RECHERCHES[indice];
        return item.o ? Math.round(item.o * Math.pow(Couts.RATIO_COUT, niveau - 1)) : 0;
    }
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
        return niveau > 0 ? Math.floor(COUTS_CONSTRUCTIONS[0].prod * Math.pow(Couts.RATIO_PROD_CHAMPIGNONNIERE, niveau) + 1e-6) : 0;
    }
    /**
    * Ressources portées par une ouvrière en convoi selon le niveau d'Étable à pucerons : 10 + niveau / 2.
    * Seule implémentation de la formule (commerce, rentabilité de l'étable, troupes dehors).
    *
    * @param {Integer} niveau niveau d'étable ; par défaut celui du joueur (0 s'il est inconnu)
    */
    static chargeOuvriere(niveau = parseInt(monProfil.niveauConstruction[CONSTR.ETABLE_PUCERONS]) || 0)
    {
        return 10 + niveau / 2;
    }
    /**
    * Valeurs par niveau d'une construction ou d'une recherche, sur une plage de niveaux.
    *
    * @param {Boolean} recherche
    * @param {Integer} indice
    * @param {Integer} min premier niveau
    * @param {Integer} max dernier niveau (borné au niveau maximal)
    * @param {Integer} bonus niveau d'Architecture (construction) ou de Salle d'analyse (recherche)
    * @return {Object} {niveaux, temps, materiaux, nourriture, ouvrieres, effet : {nom, donnees} | null, total}
    */
    static serie(recherche, indice, min, max, bonus = 0)
    {
        const item = recherche ? COUTS_RECHERCHES[indice] : COUTS_CONSTRUCTIONS[indice],
            res = {niveaux : [], temps : [], materiaux : [], nourriture : [], ouvrieres : [], effet : null, total : {temps : 0, materiaux : 0, nourriture : 0, ouvrieres : 0}};
        if(!item) return res;
        const effets = {0 : "Production / jour", 1 : "Capacité", 2 : "Capacité", 11 : "Charge par ouvrière"};
        if(!recherche && effets[indice]) res.effet = {nom : effets[indice], donnees : []};
        for(let n = Math.max(1, min), fin = Math.min(max, item.max) ; n <= fin ; n++){
            res.niveaux.push(n);
            res.temps.push(recherche ? Couts.tempsRecherche(indice, n, bonus) : Couts.tempsConstruction(indice, n, bonus));
            res.materiaux.push(Couts.materiaux(recherche, indice, n));
            if(recherche){
                res.nourriture.push(Couts.nourriture(indice, n));
                if(item.o) res.ouvrieres.push(Couts.ouvrieres(indice, n));
            }
            if(res.effet)
                res.effet.donnees.push(indice === 0 ? Couts.productionChampignonniere(n) : (indice === 11 ? Couts.chargeOuvriere(n) : Couts.capaciteEntrepot(n)));
        }
        ["temps", "materiaux", "nourriture", "ouvrieres"].forEach((cle) => {res.total[cle] = res[cle].reduce((s, v) => s + v, 0);});
        return res;
    }
}
Couts.RATIO_TEMPS_CONSTRUCTION = 1.6;
Couts.RATIO_TEMPS_RECHERCHE = 1.7;
// au-delà de 27 jours hors bonus, le temps ne croît plus que de × 1,3 par niveau ; au-delà de 270 jours, de × 1,2
Couts.SEUIL_TEMPS_1 = 27 * 86400;
Couts.SEUIL_TEMPS_2 = 270 * 86400;
Couts.RATIO_TEMPS_2 = 1.3;
Couts.RATIO_TEMPS_3 = 1.2;
Couts.RATIO_PALIER_3 = 1.12;
Couts.RATIO_COUT = 2;
Couts.RATIO_PROD_CHAMPIGNONNIERE = 1.7;
Couts.RATIO_BONUS = 0.9;

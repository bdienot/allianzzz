/*
 * modele/Trajet.js
 * Calculs de temps de trajet entre deux positions de la carte (profil d'un joueur, liste des ennemis).
 * Adapté d'un code de GuiEpi (GPL-3.0).
 **********************************************************************/

/**
* Fonctions de calcul de trajets (sans accès au DOM ni au réseau).
*
* @class Trajet
*/
class Trajet
{
    /**
    * Distance entre deux positions de la carte.
    *
    * @static
    * @method distance
    */
    static distance(x1, y1, x2, y2)
    {
        return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
    }
    /**
    * Part du temps de trajet maximal (637 200 s sans vitesse d'attaque) parcourue sur une distance :
    * formule du jeu, 1 - e^(-distance / 350).
    *
    * @static
    * @method facteurDistance
    */
    static facteurDistance(distance)
    {
        return 1 - Math.exp(-distance / 350);
    }
    /**
    * Temps de trajet (s) pour une distance et une vitesse d'attaque : 0,9^VA × 637 200 × (1 - e^(-d / 350)).
    * Seule implémentation de la formule du jeu (Joueur.getTempsParcours, page ennemie.php).
    *
    * @static
    * @method tempsDistance
    */
    static tempsDistance(va, distance)
    {
        // tronqué par le jeu (relevé sur les pages ennemie.php)
        return Math.floor(Math.pow(0.9, va) * 637200 * Trajet.facteurDistance(distance) + 1e-6);
    }
    /**
    * Temps de trajet (s) entre deux positions pour une vitesse d'attaque.
    *
    * @static
    * @method temps
    */
    static temps(va, x1, y1, x2, y2)
    {
        return Trajet.tempsDistance(va, Trajet.distance(x1, y1, x2, y2));
    }
}

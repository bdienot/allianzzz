/*
 * page/Laboratoire.js
 * Page laboratoire.php : niveaux des recherches relus, recherche en cours suivie dans la boîte Compte+.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /laboratoire.php.
*
* @class PageLaboratoire
* @constructor
*/
class PageLaboratoire
{
    constructor(boiteComptePlus)
    {
        /**
        * Accés à la boite compte+
        */
        this._boiteComptePlus = boiteComptePlus;
    }
    executer()
    {
        // niveaux des recherches (synthèse)
        monProfil.majNiveauxPage("niveauRecherche", 10);
        // recherche en cours, pour la boîte Compte+
        if(!Jeu.comptePlus) PageConstruction.suivreEvolution(this._boiteComptePlus, "Recherche", "#centre strong", "termin", "Je confirme");
        return this;
    }
}

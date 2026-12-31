/*
 * page/Construction.js
 * Page construction.php : niveaux des constructions relus, construction en cours suivie dans la boîte Compte+.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /construction.php.
*
* @class PageConstruction
* @constructor
*/
class PageConstruction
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
        // niveaux des constructions (synthèse)
        monProfil.majNiveauxPage("niveauConstruction", 13);
        // construction en cours, pour la boîte Compte+
        if(!Jeu.comptePlus) PageConstruction.suivreEvolution(this._boiteComptePlus, "Construction", "#centre > strong", "se termine", "Annuler");
        return this;
    }
    /**
    * Évolution en cours sur construction.php ou laboratoire.php (sans Compte+) : l'enregistre dans la boîte Compte+
    * (propriétés construction / expConstruction / startConstruction et majConstruction(), ou leurs équivalents
    * « Recherche ») et l'efface si on l'annule.
    *
    * @static
    * @method suivreEvolution
    * @param {Object} boite boîte Compte+
    * @param {String} type "Construction" ou "Recherche"
    * @param {String} selecteur ligne de l'évolution en cours (nom et secondes restantes)
    * @param {String} finNom texte du jeu qui suit le nom de l'évolution
    * @param {String} lienAnnuler texte du lien d'annulation du jeu
    */
    static suivreEvolution(boite, type, selecteur, finNom, lienAnnuler)
    {
        const nom = type.toLowerCase(), exp = "exp" + type, start = "start" + type;
        // Sauvegarde de l'évolution en cours
        const ligne = $(selecteur).text(), fin = ligne.indexOf(finNom), evolution = fin > 2 ? ligne.substring(2, fin - 1) : "";
        if(evolution && $("#boiteComptePlus").length){
            const libelle = evolution.substr(0,1).toUpperCase() + evolution.substr(1), fin = moment().add(Temps.secondesRestantes(ligne), 's'),
                memeEvolution = boite[nom] === libelle;
            // la page fait foi : une évolution différente (l'ancienne annulée ailleurs) ou une autre échéance remplace
            // celle retenue, qui sinon ajouterait à son échéance un niveau faux au profil
            if(!memeEvolution || !boite[exp] || Math.abs(moment(boite[exp]).diff(fin, 's')) > PageConstruction.ECART_ECHEANCE){
                boite[nom] = libelle;
                boite[exp] = fin;
                if(!memeEvolution || !boite[start]) boite[start] = moment();
                boite.sauvegarder()["maj" + type]();
            }
        }else if(!evolution && boite[nom] && $(".ligneAmelioration").length && $("#boiteComptePlus").length){
            // la page (bien lue : elle liste ses améliorations) ne montre plus rien en cours : évolution annulée depuis un
            // autre appareil, oubliée avant qu'elle n'ajoute un niveau faux à son échéance
            boite[nom] = "";
            boite[exp] = 0;
            boite[start] = 0;
            boite.sauvegarder()["maj" + type]();
        }
        // Suppression de l'évolution en cours si on annule
        $(`a:contains('${lienAnnuler}')`).click(() => {
            boite[exp] = 0;
            boite[nom] = "";
            boite[start] = 0;
            boite.sauvegarder();
        });
    }
}
// écart toléré (s) entre l'échéance retenue et celle relue sur la page (secondes arrondies par le jeu)
PageConstruction.ECART_ECHEANCE = 60;

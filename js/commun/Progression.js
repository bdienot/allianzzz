/*
 * commun/Progression.js
 * Avancement réel d'un chargement : requêtes prévues et terminées, affichées dans une fenêtre de l'extension.
 **********************************************************************/

/**
* Chaque service déclare les requêtes qu'il va faire (prevoir) puis chacune de celles qui sont terminées (avancer) :
* aucune estimation de durée. Le total augmente quand une lecture en révèle d'autres (sujets d'une liste, rapports).
* Un chargement servi par le cache ne prévoit rien : rien n'est affiché.
*
* @class Progression
*/
class Progression
{
    constructor()
    {
        this._abonnes = new Map();
        this._remettre();
    }
    _remettre()
    {
        this.fait = 0;
        this.total = 0;
        this.libelle = "";
        this.devant = 0;
    }
    /**
    * Un chargement est-il en cours ?
    */
    get actif()
    {
        return this.total > 0;
    }
    /**
    * Annonce des requêtes à venir.
    *
    * @param {Number} nombre
    * @param {String} libelle ce qui est chargé
    */
    prevoir(nombre, libelle)
    {
        if(!(nombre > 0)) return this;
        this.total += nombre;
        return this.etape(libelle);
    }
    etape(libelle)
    {
        this.libelle = libelle;
        return this._signaler();
    }
    /**
    * Une requête prévue est terminée, réussie ou non.
    */
    avancer()
    {
        this.fait = Math.min(this.total, this.fait + 1);
        this.devant = 0;
        return this._signaler();
    }
    /**
    * Nombre d'autres requêtes qui passent avant dans la file d'attente (RequeteJeu).
    */
    attente(devant)
    {
        if(devant === this.devant) return this;
        this.devant = devant;
        return this._signaler();
    }
    /**
    * Fin du chargement, réussi ou non : l'affichage est retiré et la progression peut resservir.
    */
    terminer()
    {
        if(!this.actif) return this;
        this._remettre();
        for(const abonne of [...this._abonnes.values()]) abonne(true);
        return this;
    }
    _signaler()
    {
        if(this.actif) for(const abonne of [...this._abonnes.values()]) abonne(false);
        return this;
    }
    texte()
    {
        const attente = this.devant ? `, en attente de ${this.devant} autre${this.devant > 1 ? "s" : ""} lecture${this.devant > 1 ? "s" : ""} du jeu` : "";
        return `${this.libelle} : ${this.fait} sur ${this.total}${attente}`;
    }
    /**
    * Affiche une progression dans un conteneur, dès qu'un chargement est en cours et jusqu'à sa fin. Elle y remplace le
    * texte d'attente ; à la fin, seule la barre est retirée (un message d'erreur écrit entre-temps reste).
    *
    * @param {Progression} progression
    * @param {String} conteneur sélecteur ; une nouvelle progression y remplace la précédente
    * @param {Function} fin appelée à la fin d'un chargement affiché
    */
    static afficher(progression, conteneur, fin = null)
    {
        const precedente = Progression._affichees.get(conteneur);
        if(precedente && precedente !== progression) precedente._abonnes.delete(conteneur);
        Progression._affichees.set(conteneur, progression);
        const dessiner = (terminee) => {
            const zone = $(conteneur);
            if(terminee){
                zone.children(".o_progression").remove();
                if(fin) fin();
                return;
            }
            let bloc = zone.children(".o_progression");
            if(!bloc.length){
                bloc = $(`<div class="o_progression"><div class="o_progressionBarre" role="progressbar" aria-label="Chargement" aria-valuemin="0"><div></div></div><div class="o_progressionTexte"></div></div>`);
                zone.empty().append(bloc);
            }
            bloc.children(".o_progressionBarre").attr({"aria-valuenow" : progression.fait, "aria-valuemax" : progression.total, "aria-valuetext" : progression.texte()})
                .children().css("width", 100 * progression.fait / progression.total + "%");
            bloc.children(".o_progressionTexte").text(progression.texte());
        };
        progression._abonnes.set(conteneur, dessiner);
        if(progression.actif) dessiner(false);
        else $(conteneur).children(".o_progression").remove();
    }
}
// progression affichée dans chaque conteneur
Progression._affichees = new Map();

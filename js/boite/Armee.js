/*
 * boite/Armee.js
 * Boîte Armée du bandeau : armée complète (garnison par lieu, chasses, attaques) et sorties en cours.
 **********************************************************************/

/**
* Résumé de l'armée suivie par l'extension (TroupesDehors, VueArmee), depuis n'importe quelle page. Le journal des
* sorties et l'évolution restent dans l'onglet Armée de la synthèse.
*
* @class BoiteArmee
* @extends Boite
* @constructor
*/
class BoiteArmee extends Boite
{
    constructor()
    {
        super("o_boiteArmee", "Armée", `<div id="o_boiteArmeeProgression"></div><div id="o_boiteArmeeContenu" class="o_ar_bloc"></div>`);
    }
    /**
    * Affiche la boîte et relit l'armée à chaque ouverture.
    *
    * @method afficher
    */
    afficher()
    {
        const cree = super.afficher();
        // croix de fermeture, branchée à la création
        if(cree) this.event();
        this.charger();
        return cree;
    }
    /**
    * Armée complète et sorties en cours : la dernière armée connue s'affiche tout de suite, puis est corrigée sur place une
    * fois les pages du jeu lues.
    *
    * @param {Boolean} forcer relire les pages Armée et Ressources du jeu
    */
    async charger(forcer = false)
    {
        const zone = $("#o_boiteArmeeContenu"), tour = this._tour = (this._tour || 0) + 1, progression = new Progression();
        let fini = false, compte = null;
        if(!zone.children().length) zone.html("<p class='o_ar_vide'>Lecture de l'armée…</p>");
        Progression.afficher(progression, "#o_boiteArmeeProgression");
        const apercu = TroupesDehors.apercu().then((connue) => {
            if(connue && !fini && tour === this._tour) this._dessiner(connue, "mise à jour en cours…");
            return connue;
        }).catch((erreur) => {
            console.warn("Allianzzz : dernière armée connue non affichée", erreur);
            return null;
        });
        try{
            compte = await TroupesDehors.compter(forcer, progression);
        }catch(erreur){
            console.warn("Allianzzz : boîte Armée non affichée", erreur);
        }finally{
            fini = true;
            progression.terminer();
        }
        const connue = compte && compte.garnison ? null : await apercu;
        // une autre lecture a été lancée entre-temps : c'est elle qui s'affiche
        if(tour !== this._tour) return;
        if(compte && compte.garnison) this._dessiner(compte);
        else if(connue) this._dessiner(connue, "l'armée n'a pas pu être lue, réessayez plus tard");
        else zone.html("<p class='o_ar_vide'>L'armée n'a pas pu être lue. Réessayez plus tard.</p>");
    }
    /**
    * @param {Object} compte TroupesDehors.compter ou apercu
    * @param {String} etat "" pour une armée à jour, sinon ce qu'il en est de la mise à jour
    */
    _dessiner(compte, etat = "")
    {
        const zone = $("#o_boiteArmeeContenu"), enCours = /en cours/.test(etat);
        zone.html(`${VueArmee.tableau(compte)}
            <h3>Sorties en cours</h3>${VueArmee.sorties(compte.sorties, compte.colonies)}
            <p class="o_ar_pied">${compte.lu ? `Lue ${moment(compte.lu).fromNow()}` : "Lecture incomplète"}${etat ? ", " + etat : ""} · <button type="button" id="o_boiteArmeeActualiser" class="o_button">Actualiser</button>
                · <a href="fourmiliere.php#o_armee">Journal et évolution</a> · <a href="Armee.php">Page Armée</a></p>`);
        VueArmee.animer(zone, () => this.charger());
        // une saisie commencée maintenant serait effacée par la mise à jour
        zone.find(".o_ar_saisir, #o_boiteArmeeActualiser").prop("disabled", enCours);
        $("#o_boiteArmeeActualiser").click(() => this.charger(true));
    }
}

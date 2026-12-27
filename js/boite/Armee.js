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
    * Armée complète et sorties en cours.
    *
    * @param {Boolean} forcer relire les pages Armée et Ressources du jeu
    */
    charger(forcer = false)
    {
        const zone = $("#o_boiteArmeeContenu");
        if(!zone.children().length) zone.html("<p class='o_ar_vide'>Lecture de l'armée…</p>");
        const progression = new Progression();
        Progression.afficher(progression, "#o_boiteArmeeProgression");
        return TroupesDehors.compter(forcer, progression).then((compte) => {
            zone.html(`${VueArmee.tableau(compte)}
                <h3>Sorties en cours</h3>${VueArmee.sorties(compte.sorties, compte.colonies)}
                <p class="o_ar_pied">${compte.lu ? `Lue ${moment(compte.lu).fromNow()}` : "Lecture incomplète"} · <button type="button" id="o_boiteArmeeActualiser" class="o_button">Actualiser</button>
                    · <a href="fourmiliere.php#o_armee">Journal et évolution</a> · <a href="Armee.php">Page Armée</a></p>`);
            VueArmee.animer(zone, () => this.charger());
            $("#o_boiteArmeeActualiser").click(() => this.charger(true));
        }).catch((erreur) => {
            console.warn("Allianzzz : boîte Armée non affichée", erreur);
            zone.html("<p class='o_ar_vide'>L'armée n'a pas pu être lue. Réessayez plus tard.</p>");
        }).finally(() => progression.terminer());
    }
}

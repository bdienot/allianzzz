/*
 * modele/Combat.js
 * Rapport de combat : pertes et expérience d'une armée, lues dans le texte du rapport.
 * Hraesvelg
 **********************************************************************/

/**
* Lecture d'un rapport de combat pour le journal de l'armée (AnalyseMessagerie.rapportsArmee) : armée après les pertes,
* puis avec l'expérience gagnée. L'analyse et la simulation des combats ne font pas partie de l'extension.
*
* @class Combat
*/
class Combat
{
    /**
    * Armée moins les unités perdues d'après le rapport : somme des nombres qui suivent le séparateur
    * (« et en tue » pour vos pertes, « et tuez » pour celles de l'ennemi).
    *
    * @static
    * @method retirerPertes
    * @param {String} rc texte du rapport
    * @param {Object} armee armée avant le combat
    * @param {String} separateur
    * @return {Object} nouvelle armée
    */
    static retirerPertes(rc, armee, separateur)
    {
        let res = new Armee(), total = 0, morceaux = rc.split(separateur);
        res.unite = armee.unite.slice(0);
        // pertes de tous les tours additionnées (espaces insécables comprises) ; un tour illisible est ignoré
        for(let i = 1 ; i < morceaux.length ; i++)
            total += parseInt(morceaux[i].split(".")[0].replace(/\D/g, "")) || 0;
        return res.retirerPerte(total);
    }
    /**
    * Armée avec l'XP du rapport (« - 3 Jeunes Soldates Naines sont devenues Soldates Naines »).
    *
    * @static
    * @method ajouterXP
    * @param {String} rc texte du rapport
    * @param {Object} armee
    * @return {Object} nouvelle armée
    */
    static ajouterXP(rc, armee)
    {
        let res = new Armee();
        res.unite = armee.unite.slice(0);
        // Pour chaques types d'unitées qui ont XP.
        for(let i = 1, tmp = rc.split("- "), tableXP = [-1, 1, 2, -1, 4, 9, 6, -1, 8, -1, -1, 11, -1, 13, -1] ; i < tmp.length ; i++){
            let uniteXP = indiceNomUnite(tmp[i].replace(/[0-9]/g, '').split("sont")[0]), qteXP = parseInt(tmp[i].replace(/[\s\u00a0\u202f]/g, '')); // séparateurs de milliers : espaces, insécables compris
            if(uniteXP < 1 || tableXP[uniteXP] < 0 || !qteXP) continue;
            res.unite[uniteXP - 1] -= qteXP;
            res.unite[tableXP[uniteXP]] += qteXP;
        }
        return res;
    }
}

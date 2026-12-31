/*
 * modele/Armee.js
 * Modèle d'une armée : unités, statistiques et ordres d'unités.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de gestion de l'armée.
*
* @class Armee
* @constructor
*/
class Armee
{
    constructor(parametres = {})
    {
        /**
        * Tableau du nombre des unités.
        *
        * @private
        * @property unite
        * @type array
        */
        this._unite = new Array(NB_UNITES).fill(0);
        // clés : libellés d'unités du jeu (orthographe variable, cf. indiceNomUnite)
        if(parametres.hasOwnProperty("unite"))
            for(const libelle in parametres.unite){
                const i = indiceNomUnite(libelle) - 1;
                if(i >= 0) this._unite[i] = parametres.unite[libelle];
            }
    }
    get unite() { return this._unite; }
    set unite(newUnite) { this._unite = newUnite; }
    /**
    * Convertie une armée sous forme de chaine de caractére en l'objet Armee.
    *
    * @private
    * @method parseArmee
    * @param {String} armee au format string.
    */
    parseArmee(texte)
    {
        const {RE_CHIFFRES, UNITES, RE_INTERDIT, RE_KILO, RE_MEGA, RE_GIGA, RE_TERA, ORDRE} = Armee;
        this._unite = new Array(NB_UNITES).fill(0);
        texte = texte.replace(RE_INTERDIT, "");
        for(let i = 0 ; i < UNITES.length ; i++)
            texte = texte.replace(UNITES[ORDRE[i]], "{separateur}unite" + ORDRE[i] + "{separateur}");
        texte = texte.replace(RE_KILO, "$1 000");
        texte = texte.replace(RE_MEGA, "$1 000 000");
        texte = texte.replace(RE_GIGA, "$1 000 000 000");
        texte = texte.replace(RE_TERA, "$1 000 000 000 000");

        let texteSplit = texte.split("{separateur}");
        let decalage = texteSplit[0].replace(RE_CHIFFRES, '').length > 0 ? -1 : 1;

        let temp = "";
        for(let i = 0 ; i < texteSplit.length ; i++){
            for(let j = UNITES.length - 1 ; j >= 0 ; j--){
                if(texteSplit[i].indexOf("unite" + j) >= 0){
                    if(texteSplit[i + decalage].indexOf('\t') < 0){
                        temp = parseInt(texteSplit[i + decalage].replace(RE_CHIFFRES, ''));
                        if(isNaN(temp)) temp = 0;
                        this._unite[j] += temp;
                    }else{
                        let splitQuantite = texteSplit[i + decalage].split('\t');
                        for(let k = 0 ; k < splitQuantite.length ; k++){
                            temp = parseInt(splitQuantite[k].replace(RE_CHIFFRES, ''), 10);
                            if(isNaN(temp)) temp = 0;
                            this._unite[j] += temp;
                        }
                    }
                    break;
                }
            }
        }
        return this;
    }
    /**
    * calcul le nombre d'unité de l'armee.
    *
    * @private
    * @method getSommeUnite
    * @return {Integer} la somme des unités
    */
    getSommeUnite()
    {
        return this._unite.reduce((acc, val) => {return acc + Math.ceil(val);}, 0);
    }
    /**
    * calcul le temps de ponte de l'armée en fonction de la vitesse de ponte.
    *
    * @private
    * @method getTemps
    * @param {Integer} vitesse de ponte
    * @return {Integer} nombre de secondes
    */
    getTemps(tdp)
    {
        return this._unite.reduce((acc, val, i) => {return acc + (val * TEMPS_UNITE[i + 1] * Math.pow(0.9, tdp))}, 0);
    }
    /**
    * Somme d'une caractéristique sur les unités de l'armée, toutes ou seulement celles d'une liste.
    *
    * @private
    * @param {Array} table VIE_UNITE, ATT_UNITE ou DEF_UNITE (indicées comme NOM_UNITE)
    * @param {Array} filtre numéros de NOM_UNITE à compter, ou null pour toutes
    * @return {Number}
    */
    _somme(table, filtre = null)
    {
        return this._unite.reduce((acc, val, i) => !filtre || filtre.includes(i + 1) ? acc + val * table[i + 1] : acc, 0);
    }
    /**
    * Bonus d'une recherche (Bouclier, Armes) : 10 % de la base par niveau, arrondi.
    *
    * @private
    */
    _bonus(base, niveau)
    {
        // niveau jamais lu (-1) : aucun bonus, plutôt qu'un malus
        return Math.round(base * Math.max(0, Number(niveau) || 0) / 10);
    }
    /**
    * Points de vie hors bonus.
    */
    getBaseVie() { return this._somme(VIE_UNITE); }
    /**
    * Points de vie apportés par le Bouclier.
    */
    getBonusVie(bonus) { return this._bonus(this.getBaseVie(), bonus); }
    /**
    * Points de vie totaux : base et Bouclier.
    */
    getTotalVie(bonus) { return this.getBaseVie() + this.getBonusVie(bonus); }
    /**
    * Points d'attaque : base, bonus Armes, total.
    */
    getBaseAtt() { return this._somme(ATT_UNITE); }
    getBonusAtt(bonus) { return this._bonus(this.getBaseAtt(), bonus); }
    getTotalAtt(bonus) { return this.getBaseAtt() + this.getBonusAtt(bonus); }
    /**
    * Points de défense : base, bonus Armes, total.
    */
    getBaseDef() { return this._somme(DEF_UNITE); }
    getBonusDef(bonus) { return this._bonus(this.getBaseDef(), bonus); }
    getTotalDef(bonus) { return this.getBaseDef() + this.getBonusDef(bonus); }
    /**
    * calcul la consommation en nourriture de l'armée.
    *
    * @private
    * @method getConsommation
    * @param {Integer} lieu
    * @return {Integer} Consommation de l'armée.
    */
    getConsommation(lieu)
    {
        return this._unite.reduce((acc, val, i) => {return acc + (val * COUT_UNITE[i + 1] * 0.05 * lieu)}, 0);
    }

    /* ------------------------------------------------------------------ */
    /* ---- Méthode pour les combats ------------------------------------ */
    /* ------------------------------------------------------------------ */

    retirerPerte(nbUnite)
    {
        // Tant que le total n'est pas 0 on retire les unites
        this._unite.every((elt, ind) => {
            if(elt >= nbUnite){
                this._unite[ind] -= nbUnite;
                return false;
            }else{
                nbUnite -= elt;
                this._unite[ind] = 0;
                return true;
            }
        });
        return this;
    }
}
Armee.RE_CHIFFRES = /[^0-9]/g;
Armee.UNITES = [
    /(\bgs\b)|(Goules? Sauvages?)|(\bjsn\b)|(Jeunes? Soldates? Naines?)|(Young dwarf)|(Young dwarves)/gi,
    /(\bg\b)|(Goules?)|(\bsn\b)|(Soldates? Naines?)|(Dwarf)|(Dwarves)/gi,
    /(\bcd?g\b)|(Chefs? des Goules?)|(\bne\b)|(Naines? d['’] ?[ée]lites?)|(Naines? d['’])|(Top dwarf)|(Top dwarves)/gi,
    /(\bmer?\b)|(Mercenaires?)|(\bjs\b)|(Jeunes? Soldates?)|(Young soldiers?)/gi,
    /(\bpil?\b)|(Pillards?)|(\bs\b)|(Soldates?)|(Soldiers?)/gi,
    /(\bpro?\b)|(Protectrons?)|(\bc\b)|(Concierges?)|(doorkeepers?)/gi,
    /(\bce\b)|(Concierges? d['’] ?[ée]lites?)|(Concierges? d['’])|(Top doorkeepers?)/gi,
    /(\bmut?\b)|(Mutants?)|(\ba\b)|(Artilleuses?)|(Fire ants?)/gi,
    /(\bsm\b)|(\bsmut?\b)|(Supers? Mutants?)|(\bae\b)|(Artilleuses? d['’] ?[ée]lites?)|(Artilleuses? d['’])|(Top fire ants?)/gi,
    /(\bcom?\b)|(Commandos?)|(\bse\b)|(Soldates? d['’] ?[ée]lites?)|(Soldates? d['’])|(Top soldiers?)/gi,
    /(\bnu?\b)|(Nucleotrons?)|(\bta\b)|(\btk\b)|(Tanks?)/gi,
    /(\btae\b)|(\btke\b)|(Tanks? d['’] ?[ée]lites?)|(Tanks? d['’])|(Top tanks?)/gi,
    /(\bche?\b)|(Chevaliers?)|(\btu\b)|(\bt\b)|(Tueuses?)|(Killers?)/gi,
    /(\bpa?\b)|(Paladins?)|(\btue\b)|(\bte\b)|(Tueuses? d['’] ?[ée]lites?)|(Tueuses? d['’]?)|(Top killers?)/gi
];
Armee.RE_INTERDIT = /(Vos raiders.*secondes?)|(Vos chasseuses.*secondes?)|(Vous allez attaquer.*secondes?)|(inflige.*\.)|(Arriv.*[0-9]{2}h[0-9]{2})|(\(s\))/gi;
Armee.RE_KILO = /([0-9]+)k\b|(kilos?)/gi;
Armee.RE_MEGA = /([0-9]+)m\b|(megas?)/gi;
Armee.RE_GIGA = /([0-9]+)g\b|(gigas?)/gi;
Armee.RE_TERA = /([0-9]+)t\b|(teras?)/gi;
Armee.ORDRE = [0, 2, 1, 3, 9, 4, 8, 7, 6, 5, 11, 10, 13, 12];

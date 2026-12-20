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
    * Récupére l'armée du joueur via un appel ajax.
    *
    * @private
    * @method getArmee
    */
    getArmee()
    {
        return $.ajax({url : location.origin + "/Armee.php"});
    }
    chargeData(html)
    {
        // page HTML (analysée sans charger ses images) ou document déjà analysé
        (typeof html === "string" ? Dom.parseHtml(html) : $(html)).find(`.simulateur tr[align='center']:lt(${NB_UNITES})`).each((i, elt) => {
            const indice = indiceNomUnite($(elt).find(".pas_sur_telephone").text()) - 1;
            if(indice >= 0)
                $(elt).find("td span").each((i2, elt2) => {this._unite[indice] += parseInt($(elt2).text().replace(/[^0-9]/g, '')) || 0;});
        });
        return this;
    }
    /**
    * Donne le compte rendu de l'armée.
    *
    * @private
    * @method toString
    * @return {String} description
    */
    toString()
    {
        let s = "";
        this._unite.forEach((elt, ind) => {return s += (elt ? numeral(elt).format() + " " + (elt > 1 ? NOM_UNITES[ind + 1] : NOM_UNITE[ind + 1]) + ", " : "");});
        return s.slice(0, -2) + ".";
    }
    /**
    * Convertie une armée sous forme de chaine de caractére en l'objet Armee.
    *
    * @private
    * @method parseArmee
    * @param {String} armee au format string.
    */
    parseArmee(texte)
    {
        let RegExpToutSaufChiffre = new RegExp("[^0-9]", "g"); //Capture tout sauf les chiffres
        let unite0 = new RegExp("(\\bgs\\b)|(Goules? Sauvages?)|(\\bjsn\\b)|(Jeunes? Soldates? Naines?)|(Young dwarf)|(Young dwarves)", "gi");
        let unite1 = new RegExp("(\\bg\\b)|(Goules?)|(\\bsn\\b)|(Soldates? Naines?)|(Dwarf)|(Dwarves)", "gi");
        let unite2 = new RegExp("(\\bcd?g\\b)|(Chefs? des Goules?)|(\\bne\\b)|(Naines? d')|(Naines? d’)|(Top dwarf)|(Top dwarves)", "gi");
        let unite3 = new RegExp("(\\bmer?\\b)|(Mercenaires?)|(\\bjs\\b)|(Jeunes? Soldates?)|(Young soldiers?)", "gi");
        let unite4 = new RegExp("(\\bpil?\\b)|(Pillards?)|(\\bs\\b)|(Soldates?)|(Soldiers?)", "gi");
        let unite5 = new RegExp("(\\bpro?\\b)|(Protectrons?)|(\\bc\\b)|(Concierges?)|(doorkeepers?)", "gi");
        let unite6 = new RegExp("(\\bce\\b)|(Concierges? d')|(Concierges? d’)|(Top doorkeepers?)", "gi");
        let unite7 = new RegExp("(\\bmut?\\b)|(Mutants?)|(\\ba\\b)|(Artilleuses?)|(Fire ants?)", "gi");
        let unite8 = new RegExp("(\\bsm\\b)|(\\bsmut?\\b)|(Supers? Mutants?)|(\\bae\\b)|(Artilleuses? d')|(Artilleuses? d’)|(Top fire ants?)", "gi");
        let unite9 = new RegExp("(\\bcom?\\b)|(Commandos?)|(\\bse\\b)|(Soldates? d')|(Soldates? d’)|(Top soldiers?)", "gi");
        let unite10 = new RegExp("(\\bnu?\\b)|(Nucleotrons?)|(\\bta\\b)|(\\btk\\b)|(Tanks?)", "gi");
        let unite11 = new RegExp("(\\btae\\b)|(\\btke\\b)|(Tanks? d')|(Tanks? d’)|(Top tanks?)", "gi");
        let unite12 = new RegExp("(\\bche?\\b)|(Chevaliers?)|(\\btu\\b)|(Tueuses?)|(Killers?)", "gi");
        let unite13 = new RegExp("(\\bpa?\\b)|(Paladins?)|(\\btue\\b)|(Tueuses? d'?)|(Tueuses? d’?)|(Top killers?)", "gi");
        let unite = new Array (unite0, unite1, unite2, unite3, unite4, unite5, unite6, unite7, unite8, unite9, unite10, unite11, unite12, unite13);
        let interdit = new RegExp("(Vos raiders.*secondes?)|(Vos chasseuses.*secondes?)|(Vous allez attaquer.*secondes?)|(inflige.*\.)|(Arriv.*[0-9]{2}h[0-9]{2})|(\\(s\\))", "gi");
        let kilo = new RegExp("([0-9]+)k\\b|(kilos?)", "gi");
        let mega = new RegExp("([0-9]+)m\\b|(megas?)", "gi");
        let giga = new RegExp("([0-9]+)g\\b|(gigas?)", "gi");
        let tera = new RegExp("([0-9]+)t\\b|(teras?)", "gi");
        // L'ordre est important car sans lui ça va remplacer Top soldiers par Top unite5 qui est le soldier.
        let ordre = new Array (0, 2, 1, 3, 9, 4, 8, 7, 6, 5, 11, 10, 13, 12);
        // initialistion du nombre d'unité
        this._unite = new Array(NB_UNITES).fill(0);
        // on match le texte d'entrée
        texte = texte.replace(interdit, "");
        for(let i = 0 ; i < unite.length ; i++)
            texte = texte.replace(unite[ordre[i]], "{separateur}unite" + ordre[i] + "{separateur}");
        texte = texte.replace(kilo, "$1 000");
        texte = texte.replace(mega, "$1 000 000");
        texte = texte.replace(giga, "$1 000 000 000");
        texte = texte.replace(tera, "$1 000 000 000 000");

        let texteSplit = texte.split("{separateur}");
        // On regarde si il y a des chiffres dans le premier split
        let decalage = texteSplit[0].replace(RegExpToutSaufChiffre, '').length > 0 ? -1 : 1;

        let temp = "";
        for(let i = 0 ; i < texteSplit.length ; i++){
            for(let j = unite.length - 1 ; j >= 0 ; j--){
                if(texteSplit[i].indexOf("unite" + j) >= 0){
                    if(texteSplit[i + decalage].indexOf('\t') < 0){
                        temp = parseInt(texteSplit[i + decalage].replace(RegExpToutSaufChiffre, ''));
                        if(isNaN(temp)) temp = 0;
                        this._unite[j] += temp;
                    }else{
                        let splitQuantite = texteSplit[i + decalage].split('\t');
                        for(let k = 0 ; k < splitQuantite.length ; k++){
                            temp = parseInt(splitQuantite[k].replace(RegExpToutSaufChiffre, ''), 10);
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
    * Unités « non XP » (numéros de NOM_UNITE) : JSN et unités de base, avant leur passage en élite.
    */
    static get UNITES_NON_XP()
    {
        return [1, 2, 4, 5, 6, 8, 11, 13];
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
        return Math.round(base * niveau / 10);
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
    * Points de vie apportés par le dôme ou la loge.
    *
    * @param {Integer} bonus niveau du dôme ou de la loge
    * @param {Integer} lieu LIEU.DOME ou LIEU.LOGE (0 sinon)
    */
    getBonusLieuVie(bonus, lieu)
    {
        if(Number(lieu) === LIEU.DOME)
            return Math.round(this.getBaseVie() * ((bonus + 2) / 20));
        if(Number(lieu) === LIEU.LOGE)
            return Math.round(this.getBaseVie() * (((bonus + 2) * 3) / 20));
        return 0;
    }
    /**
    * Points de vie totaux : base, Bouclier, et dôme ou loge.
    */
    getTotalVie(bonus, lieu = LIEU.TERRAIN, bonusLieu = 0) { return this.getBaseVie() + this.getBonusVie(bonus) + this.getBonusLieuVie(bonusLieu, lieu); }
    getNonXpBaseVie() { return this._somme(VIE_UNITE, Armee.UNITES_NON_XP); }
    getNonXPBonusVie(bonus) { return this._bonus(this.getNonXpBaseVie(), bonus); }
    getNonXpTotalVie(bonus) { return this.getNonXpBaseVie() + this.getNonXPBonusVie(bonus); }
    /**
    * Points d'attaque : base, bonus Armes, total ; puis les mêmes pour les unités non XP.
    */
    getBaseAtt() { return this._somme(ATT_UNITE); }
    getBonusAtt(bonus) { return this._bonus(this.getBaseAtt(), bonus); }
    getTotalAtt(bonus) { return this.getBaseAtt() + this.getBonusAtt(bonus); }
    getNonXpBaseAtt() { return this._somme(ATT_UNITE, Armee.UNITES_NON_XP); }
    getNonXPBonusAtt(bonus) { return this._bonus(this.getNonXpBaseAtt(), bonus); }
    getNonXpTotalAtt(bonus) { return this.getNonXpBaseAtt() + this.getNonXPBonusAtt(bonus); }
    /**
    * Points de défense : base, bonus Armes, total ; puis les mêmes pour les unités non XP.
    */
    getBaseDef() { return this._somme(DEF_UNITE); }
    getBonusDef(bonus) { return this._bonus(this.getBaseDef(), bonus); }
    getTotalDef(bonus) { return this.getBaseDef() + this.getBonusDef(bonus); }
    getNonXpBaseDef() { return this._somme(DEF_UNITE, Armee.UNITES_NON_XP); }
    getNonXPBonusDef(bonus) { return this._bonus(this.getNonXpBaseDef(), bonus); }
    getNonXpTotalDef(bonus) { return this.getNonXpBaseDef() + this.getNonXPBonusDef(bonus); }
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

/*
 * modele/Parametre.js
 * Un paramètre de l'extension : valeur, sauvegarde et champ de saisie de la boîte Préférences.
 * Hraesvelg
 **********************************************************************/

/**
* Classe permettant la gestion de parametre
*
* @class Parametre
*/
class Parametre
{
    constructor(id, libelle, type = "", valeur = "", valeurPossible = [])
    {
        /**
        * id du parametre
        */
        this._id = id;
        /**
        * nom du parametre
        */
        this._libelle = libelle;
        /**
        * type du parametre : input ou select
        */
        this._type = type;
        /**
        * valeur du parametre
        */
        this._valeur = valeur;
        /**
        * dans le cas d'un select les valeurs possibles
        */
        this._valeurPossible = valeurPossible;
        /**
        * valeur d'origine (bouton « Couleurs par défaut » des préférences)
        */
        this._defaut = valeur;
    }
    get id() { return this._id; }
    get defaut() { return this._defaut; }
    get libelle() { return this._libelle; }
    get type() { return this._type; }
    get valeur() { return this._valeur; }
    set valeur(newValeur) { this._valeur = newValeur; }
    /**
    * Valeur enregistrée (ou importée) ramenée au type du paramètre, ou undefined si elle n'est pas valable :
    * indice existant d'une liste, booléen, couleur #rrggbb.
    *
    * @param {*} valeur
    * @return {*} valeur utilisable, undefined sinon (la valeur par défaut est alors gardée)
    */
    normaliser(valeur)
    {
        switch(this._type){
            case "select" : {
                const indice = typeof valeur === "string" && valeur.trim() !== "" ? Number(valeur) : valeur;
                return Number.isInteger(indice) && indice >= 0 && indice < this._valeurPossible.length ? indice : undefined;
            }
            case "checkbox" :
                return typeof valeur === "boolean" ? valeur : valeur === "true" ? true : valeur === "false" ? false : undefined;
            case "color" :
                return Parametre.couleur(valeur);
            default :
                return typeof valeur === "string" ? valeur : undefined;
        }
    }
    /**
    * Couleur saisie (« #a1b2c3 », « #abc », sans « # » aussi) au format #rrggbb, ou undefined si ce n'en est pas une.
    *
    * @static
    */
    static couleur(valeur)
    {
        const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(valeur == null ? "" : valeur).trim());
        if(!m) return undefined;
        const hex = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
        return "#" + hex.toLowerCase();
    }
    /**
    * override JSON
    */
    toJSON()
    {
        return this._valeur;
    }
    sauvegarde()
    {
        Donnees.ecrireStockage(STOCKAGE.PARAMETRE, monProfil.parametre);
        return this;
    }
    /**
    * Ligne du réglage dans la boîte Préférences : libellé à gauche, réglage à droite.
    * Les id (`id`, et `idPicker` pour une couleur) sont ceux qu'utilise ajouterEvent.
    *
    * @return {String} HTML
    */
    getForm()
    {
        let champ = "";
        switch(this._type){
            case "color" :
                champ = `<input id="${this._id}Picker" class="o_prefCouleur" type="color" value="${Texte.echapper(this._valeur)}" title="Choisir la couleur"/>`
                    + `<input id="${this._id}" class="o_prefTexte" type="text" maxlength="7" spellcheck="false" value="${Texte.echapper(this._valeur)}" title="Code de la couleur (#rrggbb)"/>`;
                break;
            case "checkbox" :
                champ = `<span class="o_prefInterrupteur"><input id="${this._id}" type="checkbox" ${this._valeur ? "checked" : ""}/><span aria-hidden="true"></span></span>`;
                break;
            case "select" :
                champ = `<select id="${this._id}" class="o_prefSelect">`
                    + this._valeurPossible.map((item, index) => `<option value="${index}" ${String(index) === String(this._valeur) ? "selected" : ""}>${Texte.echapper(item)}</option>`).join("")
                    + `</select>`;
                break;
            default :
                break;
        }
        return `<div class="o_prefLigne"><label class="o_prefLibelle" for="${this._id}">${Texte.echapper(this._libelle)}</label><div class="o_prefChamp">${champ}</div></div>`;
    }
    ajouterEvent()
    {
        switch(this._type){
            case "color" :
                // aperçu immédiat : les couleurs des boites sont des variables CSS (Boite.appliquerTheme)
                $("#" + this._id).on("input", (e) => {
                    // couleur incomplète pendant la saisie : rien n'est enregistré (« #fff » vaut « #ffffff »)
                    const couleur = Parametre.couleur(e.currentTarget.value);
                    if(!couleur) return;
                    this._valeur = couleur;
                    $("#" + this._id + "Picker").val(this._valeur);
                    this.sauvegarde();
                    Boite.appliquerTheme();
                });
                $("#" + this._id + "Picker").on("input change", (e) => {
                    this._valeur = e.currentTarget.value;
                    $("#" + this._id).val(this._valeur);
                    this.sauvegarde();
                    Boite.appliquerTheme();
                });
                break;
            case "checkbox" :
                $("#" + this._id).on("change", (e) => {
                    this._valeur = e.currentTarget.checked;
                    this.sauvegarde();
                });
                break;
            default :
                $("#" + this._id).on("input", (e) => {
                    this._valeur = e.currentTarget.value;
                    this.sauvegarde();
                });
                break;
        }
        return this;
    }
}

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
    set libelle(newLibelle) { this._libelle = newLibelle; }
    get type() { return this._type; }
    set type(newType) { this._type = newType; }
    get valeur() { return this._valeur; }
    set valeur(newValeur) { this._valeur = newValeur; }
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
    getForm()
    {
        let html = `<div class="o_group">`;
        switch(this._type){
            case "color" :
                html += `<input id="${this._id}" class="o_input" type="text" value="${Texte.echapper(this._valeur)}" required/><input id="${this._id}Picker" class="o_inputColor" type="color" value="${Texte.echapper(this._valeur)}"/>`;
                break;
            case "number" :
                html += `<input class="o_input" type="text" value="0" style="display:none;" required/><input id="${this._id}" value="${Texte.echapper(this._valeur)}" />`;
                break;
            case "input" :
                html += `<input id="${this._id}" class="o_input" type="text" value="${Texte.echapper(this._valeur)}" required/>`;
                break;
            case "checkbox" :
                return `<div class="o_group o_left"><label for="${this._id}">${this._libelle}</label><input id="${this._id}" class="o_checkbox" type="checkbox" ${this._valeur ? "checked" : ""}/></div>`;
                break;
            case "select" :
                html += `<select id="${this._id}" class="o_input" required>`;
                this._valeurPossible.forEach((item, index, array) => {html += `<option value="${index}" ${String(index) === String(this._valeur) ? "selected" : ""}>${item}</option>`;});
                html += `</select>`;
                break;
            default :
                break;
        }
        html += `<span class="o_inputHighlight"></span><span class="o_inputBar"></span><label class='o_label'>${this._libelle}</label></div>`;
        return html;
    }
    ajouterEvent()
    {
        switch(this._type){
            case "number" :
                if(this._id === "ratioRecolte"){
                    $("#" + this._id).spinner({
                        min : 0,
                        max : 100,
                        classes : {"ui-spinner" : "o_number ui-corner-all"},
                        numberFormat: "i",
                        stop : (event, ui) => {
                            this._valeur = numeral(event.target.value).value();
                            this.sauvegarde();
                        }
                    });
                }else{
                    $("#" + this._id).spinner({
                        min : 0,
                        classes : {"ui-spinner" : "o_number ui-corner-all"},
                        numberFormat: "i",
                        stop : (event, ui) => {
                            this._valeur = numeral(event.target.value).value();
                            this.sauvegarde();
                        }
                    });
                }
                $("#" + this._id).on("input", (e, ui) => {
                    this._valeur = numeral(e.currentTarget.value).value();
                    $(e.currentTarget).spinner("value", this._valeur);
                    this.sauvegarde();
                });
                break;
            case "color" :
                // aperçu immédiat : les couleurs des boites sont des variables CSS (Boite.appliquerTheme)
                $("#" + this._id).on("input", (e) => {
                    this._valeur = e.currentTarget.value.padEnd(7, "0");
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

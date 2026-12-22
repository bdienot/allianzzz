/*
 * boite/Parametres.js
 * Boîte Préférences : réglages de l'extension.
 * Hraesvelg
 **********************************************************************/

/**
* Classe permettant de choisir ses préférences.
*
* @class BoiteParametre
* @constructor
* @extends Boite
*/
class BoiteParametre extends Boite
{
    constructor()
    {
        super("o_boiteParametre", "Préférences", `<div id='o_tabsParametre'><ul><li><a href='#o_tabsParametre2'>Alliance</a></li><li><a href='#o_tabsParametre3'>Apparence</a></li><li><a href='#o_tabsParametre4'>Mes données</a></li></ul>
                <div id='o_tabsParametre2'></div><div id='o_tabsParametre3'></div>
                <div id='o_tabsParametre4'>
                    <section class="o_prefSection"><h4>Sauvegarde</h4>
                        <p class="o_prefNote">Historique TDC et historique de l'armée de tous les serveurs, préférences de ce serveur.
                        Pour garder vos données en changeant d'ordinateur ou de navigateur, ou après une réinstallation.</p>
                        <div class="o_prefLigne"><span class="o_prefLibelle">Enregistrer dans un fichier</span><div class="o_prefChamp"><button type="button" id="o_prefExporter" class="o_button">Exporter</button></div></div>
                        <div class="o_prefLigne"><span class="o_prefLibelle">Reprendre un fichier exporté<small>ajoute ce qui manque, ne remplace rien</small></span><div class="o_prefChamp"><button type="button" id="o_prefImporter" class="o_button">Importer…</button></div></div>
                        <input type="file" id="o_prefFichier" accept=".json,application/json" hidden/>
                    </section>
                </div></div>
            <p class="o_prefPied">Allianzzz v${Texte.echapper(VERSION)}</p>`);
        this._paramCouleurs = ["couleurTitre", "couleur1", "couleur2", "couleur3", "couleurTexte"];
        this._paramStyle = [...this._paramCouleurs, "dockPosition", "dockVisible", "boiteShow", "boiteHide"];
        this._paramUtilitaire = ["rappelConvois", "preremplirConvoi"];
    }
    /**
    * Affiche la boite.
    *
    * @private
    * @method afficher
    */
    afficher()
    {
        if(super.afficher()){
            Onglets.creer("#o_tabsParametre", 0);
            this.parametreStyle().parametreUtilitaire().event();
        }
        this.etatConvois();
    }
    /**
    * Ajoute les evenements propres à la boite.
    *
    * @private
    * @method event
    */
    event()
    {
        super.event();
        for(let param of this._paramStyle) monProfil.parametre[param].ajouterEvent();
        for(let param of this._paramUtilitaire) monProfil.parametre[param].ajouterEvent();
        // la position de la barre d'outils s'applique sans recharger la page
        $("#dockPosition").on("change input", () => Dock.appliquerPosition());
        // le rappel des convois apparaît ou disparaît sans recharger la page
        $("#rappelConvois").on("change", () => {
            if(typeof CommerceConvois !== "undefined") CommerceConvois.dessinerResume(Donnees.lireStockage(CommerceConvois.CLE_RESUME));
        });
        $("#o_prefCouleursDefaut").click(() => this.couleursParDefaut());
        $("#o_prefChercherConvois").click(() => this.chercherSectionConvois());
        $("#o_prefExporter").click(() => this.exporter());
        $("#o_prefImporter").click(() => $("#o_prefFichier").trigger("click"));
        $("#o_prefFichier").change((e) => {
            const fichier = e.currentTarget.files[0];
            e.currentTarget.value = ""; // le même fichier peut être choisi une seconde fois
            if(fichier) this.importer(fichier);
        });
        return this;
    }
    /**
    * Enregistre les données de l'extension dans un fichier.
    *
    * @return {Promise}
    */
    async exporter()
    {
        try{
            const contenu = await Donnees.telecharger(), serveurs = [...new Set(Object.keys(contenu.historiques).map((nom) => nom.split("_")[1]))].sort();
            Toast.afficher({...TOAST_SUCCESS, text : serveurs.length ? "Données exportées (" + Texte.echapper(serveurs.join(", ")) + ")." : "Fichier exporté : aucun historique n'est encore enregistré."});
        }catch(erreur){
            console.warn("Allianzzz : export impossible", erreur);
            Toast.afficher({...TOAST_ERROR, text : "Export impossible : " + Texte.echapper(erreur.message || String(erreur))});
        }
    }
    /**
    * Ajoute aux données enregistrées celles d'un fichier d'export.
    *
    * @param {Blob} fichier fichier choisi
    * @return {Promise}
    */
    async importer(fichier)
    {
        try{
            if(fichier.size > BoiteParametre.TAILLE_MAX_IMPORT) throw new Error("fichier trop volumineux");
            let contenu;
            try{
                contenu = JSON.parse(await fichier.text());
            }catch(erreur){
                throw new Error("ce fichier n'est pas un export d'Allianzzz");
            }
            const bilan = await Donnees.importer(contenu), serveurs = Object.keys(bilan.serveurs).sort(),
                details = serveurs.map((serveur) => `${serveur} : ${bilan.serveurs[serveur]} entrée(s) ajoutée(s)`);
            if(bilan.preferences) details.push("préférences reprises (rechargez la page)");
            Toast.afficher({...TOAST_SUCCESS, hideAfter : 8000, text : details.length ? details.map((d) => Texte.echapper(d)) : "Ce fichier ne contient aucun historique."});
        }catch(erreur){
            console.warn("Allianzzz : import impossible", erreur);
            Toast.afficher({...TOAST_ERROR, text : "Import impossible : " + Texte.echapper(erreur.message || String(erreur))});
        }
    }
    parametreStyle()
    {
        const champ = BoiteParametre.champ;
        $("#o_tabsParametre3").append(`<form>
            <section class="o_prefSection"><h4>Couleurs des fenêtres <button type="button" id="o_prefCouleursDefaut" class="o_button o_prefBoutonTitre">Couleurs par défaut</button></h4>
                ${this._paramCouleurs.map(champ).join("")}</section>
            <section class="o_prefSection"><h4>Bandeau d'icônes</h4>${champ("dockPosition")}${champ("dockVisible")}</section>
            <section class="o_prefSection"><h4>Animations</h4>${champ("boiteShow")}${champ("boiteHide")}</section>
        </form>`);
        return this;
    }
    parametreUtilitaire()
    {
        const champ = BoiteParametre.champ;
        $("#o_tabsParametre2").append(`<form>
            <section class="o_prefSection"><h4>Section du forum</h4>
                <p class="o_prefNote" id="o_prefConvoisEtat"></p>
                <div class="o_prefLigne"><span class="o_prefLibelle">Relire la liste des sections du forum</span><div class="o_prefChamp"><button type="button" id="o_prefChercherConvois" class="o_button">Rechercher</button></div></div>
            </section>
            <section class="o_prefSection"><h4>Demandes de convois</h4>${champ("rappelConvois")}${champ("preremplirConvoi")}</section>
        </form>`);
        return this;
    }
    /**
    * État de la section des demandes de convois (retenue ou non).
    */
    etatConvois()
    {
        if(typeof ForumConvois === "undefined") return this;
        const trouvee = !!localStorage.getItem(ForumConvois.CLE_SECTION);
        $("#o_prefConvoisEtat").toggleClass("o_prefOk", trouvee).toggleClass("o_prefAttente", !trouvee).text(trouvee
            ? `Section « ${ForumConvois.NOM_SECTION} » trouvée sur le forum de l'alliance.`
            : `Section « ${ForumConvois.NOM_SECTION} » pas encore trouvée : elle est créée quand un administrateur du forum ouvre le forum avec Allianzzz.`);
        return this;
    }
    /**
    * Cherche à nouveau la section des demandes de convois dans la liste des sections du forum.
    */
    async chercherSectionConvois()
    {
        const bouton = $("#o_prefChercherConvois").prop("disabled", true);
        try{
            await new ForumConvois().section(true);
        }catch(erreur){
            Toast.afficher({...TOAST_ERROR, text : "Une erreur réseau a empêché de lire le forum de l'alliance."});
        }
        bouton.prop("disabled", false);
        return this.etatConvois();
    }
    /**
    * Remet les couleurs des boîtes d'origine, avec un aperçu immédiat.
    */
    couleursParDefaut()
    {
        for(const nom of this._paramCouleurs){
            const parametre = monProfil.parametre[nom];
            parametre.valeur = parametre.defaut;
            $("#" + nom + ", #" + nom + "Picker").val(parametre.defaut);
        }
        monProfil.parametre[this._paramCouleurs[0]].sauvegarde();
        Boite.appliquerTheme();
        return this;
    }
    /**
    * Champ de saisie d'un paramètre, par son nom.
    *
    * @method champ
    * @param {String} nom clé de monProfil.parametre
    */
    static champ(nom)
    {
        return monProfil.parametre[nom].getForm();
    }
}
// taille maximale (octets) d'un fichier importé
BoiteParametre.TAILLE_MAX_IMPORT = 200 * 1024 * 1024;

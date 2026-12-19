/*
 * page/Commerce.js
 * Page commerce.php : convois en cours et demandes de convois de l'alliance.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /commerce.php.
*
* @class PageCommerce
* @constructor
*/
class PageCommerce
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
        // convois en cours (pour la boîte Compte+), lus avant toute modification de la page
        this._convois = PageCommerce.lireConvois();
        // ajout d'information
        const capacite = Couts.chargeOuvriere(), ouvrieres = PageCommerce.ouvrieresDisponibles(),
            dispo = ouvrieres ? `<br/>Ouvrières disponibles : <strong>${numeral(ouvrieres.disponibles).format()}</strong> (${numeral(ouvrieres.total).format()} − ${numeral(ouvrieres.terrain).format()} sur le terrain de chasse), soit <strong>${numeral(Math.floor(ouvrieres.disponibles * capacite)).format()}</strong> ressources transportables.` : "";
        $("form table").append(`<tr class='o_centre'><td colspan=6>Info : Niveau d'étable <strong>${monProfil.niveauConstruction[CONSTR.ETABLE_PUCERONS]}</strong>, 1 ouvrière peut transporter : <strong>${numeral(capacite).format("0[.]0")}</strong> ressources.${dispo}</td></tr>`);
        // ajout des boutons pour arrondir les quantités (nourriture ou matériaux), puis mise à jour des ouvrières
        const arrondir = (champ, autre) => {
            const valeur = Texte.arrondiQuantite(Math.floor($("#" + champ).val())), nbOuvrieres = Math.ceil((valeur + Math.floor($("#" + autre).val())) / capacite); // comme le jeu : une ouvrière entamée compte
            $("#input_" + champ).val(numeral(valeur).format());
            $("#" + champ).val(valeur);
            $("#input_nbOuvriere").val(numeral(nbOuvrieres).format());
            $("#nbOuvriere").val(nbOuvrieres);
            return false;
        };
        $("#bouton_nourriture_max").html(`Nourriture donnée <span id="o_arrondirNou" class="o_gras o_small">arrondir...</span>`);
        $("#o_arrondirNou").click(() => arrondir("nbNourriture", "nbMateriaux"));
        $("#bouton_materiaux_max").html(`Matériaux donnés <span id="o_arrondirMat" class="o_gras o_small">arrondir...</span>`);
        $("#o_arrondirMat").click(() => arrondir("nbMateriaux", "nbNourriture"));
        // option c+
        if(!Jeu.comptePlus) this.plus();
        // demandes de convois de l'alliance (forum)
        new CommerceConvois(this._convois).executer();
        return this;
    }
    /**
    * Affiche les retours, et sauvegarde les convois en cours pour la boite compte plus.
    *
    * @private
    * @method plus
    */
    plus()
    {
        // autocomplete sur le champs pseudo
        $("#pseudo_convoi").autocomplete({
            source : (request, response) => {
                // requete pour autocomplete
                Joueur.rechercher(request.term).then((data) => {response(Dom.extraitRecherche(data, true, false));});
            },
            position : {my : "left top-5", at : "left bottom"},
            delay : 0,
            minLength : 3
        });
        // sauvegarde des convois pour la boîte Compte+
        const listeConvoi = this._convois.map((c) => ({cible : c.joueur, sens : c.sens, nou : c.nourriture, mat : c.materiaux, exp : c.fin}));
        listeConvoi.sort((a, b) => moment(a.exp).diff(moment(b.exp)));
        // une liste vide (dernier convoi annulé ou rentré) doit aussi être enregistrée
        this._boiteComptePlus.enregistrer("convoi", listeConvoi, "cible");
        return this;
    }
    /**
    * Ouvrières pouvant partir en convoi, d'après le script de la page (max_ouvriere, terrain) :
    * celles qui ne sont pas sur le terrain de chasse.
    *
    * @return {Object|null} {total, terrain, disponibles}
    */
    static ouvrieresDisponibles()
    {
        const total = PageCommerce.variableScript("max_ouvriere") ?? Jeu.ouvrieres,
            terrain = PageCommerce.variableScript("terrain") ?? Jeu.terrain;
        if(isNaN(total) || isNaN(terrain)) return null;
        return {total, terrain, disponibles : Math.max(0, total - terrain)};
    }
    /**
    * Valeur entière d'une variable du script du formulaire de convoi (max_ouvriere, terrain, max_nourriture, max_materiaux).
    *
    * @param {String} nom
    * @return {Number|null}
    */
    static variableScript(nom)
    {
        const html = $("script").toArray().map((s) => s.textContent).find((t) => t.includes("max_ouvriere")) || "",
            m = html.match(new RegExp(`var ${nom}\\s*=\\s*(\\d+)`));
        return m ? parseInt(m[1]) : null;
    }
    /**
    * Lignes « Convois en cours » du jeu :
    * « - Vous allez livrer N [img] et M [img] à <a>Pseudo</a> dans 9H 38m 20s » suivi du lien Annuler.
    * Pour un envoi, « dans » est le retour des ouvrières (aller-retour).
    *
    * @return {Array} [{elt, envoi, sens, joueur, nourriture, materiaux, ouvrieres, secondes, fin}]
    */
    static lireConvois()
    {
        const entier = (t) => parseInt(String(t).replace(/\D/g, "")) || 0, capacite = Couts.chargeOuvriere();
        return $("#centre > strong").toArray().filter((elt) => $(elt).find("a").length && /\bdans\b/.test($(elt).text())).map((elt) => {
            const texte = $(elt).text(), [charge, duree] = texte.split(/\bdans\b/),
                nombres = charge.replace(/\s/g, "").match(/\d+/g) || [],
                envoi = /Vous allez livrer/.test(texte),
                nourriture = entier(nombres[0]), materiaux = entier(nombres[1]),
                secondes = Temps.timeToInt(duree.trim());
            return {elt, envoi, sens : texte.includes("livrer"), joueur : $(elt).find("a").first().text().trim(), nourriture, materiaux,
                ouvrieres : envoi ? Math.ceil((nourriture + materiaux) / capacite) : 0, secondes, fin : moment().add(secondes, "s")};
        });
    }
}

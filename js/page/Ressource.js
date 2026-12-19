/*
 * page/Ressource.js
 * Page Ressources.php : affectation des ouvrières et annulation des chasses.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /Ressource.php.
*
* @class PageRessource
* @constructor
*/
class PageRessource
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
        // Sauvegarde les chasses en cours et ajoute les boutons max recolte
        if(!Jeu.comptePlus) this.plus();
        // Affectation automatique des ouvrières (tous comptes : le Compte+ n'a pas le ratio)
        this.affectation();
        // Bouton « Annuler toutes les chasses » si au moins une est en cours
        this.boutonAnnulerChasses();
        return this;
    }
    /**
    * Ajoute un bouton « Annuler toutes les chasses » dans la boîte des chasses en cours.
    * Les annulations sont faites l'une après l'autre, chacune avec le lien relu dans la réponse précédente
    * (le jeu peut renouveler le jeton de ses liens après chaque annulation).
    *
    * @private
    * @method boutonAnnulerChasses
    */
    boutonAnnulerChasses()
    {
        const chasses = $("#boite_tdc span[id^='chasse_']");
        if(!chasses.length) return this;
        $("#boite_tdc").append(`<div class="o_marginT15 o_centre"><button id="o_annulerChasses" class="o_button o_f_error" type="button">Annuler toutes les chasses (${chasses.length})</button></div>`);
        $("#o_annulerChasses").click(() => {
            if(!confirm(`Annuler les ${chasses.length} chasse(s) en cours ? Action irréversible.`)) return;
            $("#o_annulerChasses").prop("disabled", true).text("Annulation…");
            const ids = chasses.toArray().map((span) => span.id.replace("chasse_", "")),
                lienDans = (racine, id) => racine.find(`a[href*='annuler=${id}']`).filter((i, a) => new RegExp(`annuler=${id}(\\D|$)`).test($(a).attr("href"))).attr("href");
            ids.reduce((suite, id) => suite.then((html) => {
                const href = (html ? lienDans(Dom.parseHtml(html), id) : null) || lienDans($(document), id) || `Ressources.php?annuler=${id}`;
                return $.get(href);
            }), Promise.resolve(null)).then(() => {}, () => {
                sessionStorage.setItem(STOCKAGE.CHASSE_ANNULATION_ECHEC, "1");
            }).finally(() => location.replace(location.pathname));
        });
        if(sessionStorage.getItem(STOCKAGE.CHASSE_ANNULATION_ECHEC)){
            sessionStorage.removeItem(STOCKAGE.CHASSE_ANNULATION_ECHEC);
            $.toast({...TOAST_WARNING, text : "Au moins une chasse n'a pas pu être annulée."});
        }
        return this;
    }
    /**
    * Choix du mode d'affectation automatique des ouvrières sur la page, et application du mode enregistré.
    * En Compte+ le jeu propose déjà Matériaux / Nourriture : on y ajoute seulement le choix « Ratio ».
    *
    * @private
    * @method affectation
    */
    affectation()
    {
        if(!$("#ChangeRessource").length) return this;
        let affection = parseInt(monProfil.parametre["affectationRessource"].valeur) || 0,
            ratio = Math.min(100, Math.max(0, parseInt(monProfil.parametre["ratioRecolte"].valeur) || 0));
        const libelleRatio = (r) => `<input id="o_ratioRecoltePart" class="o_sliderValeur" type="text" value="${r}"/> % <img alt="nourriture" src="images/icone/icone_pomme.png" height="14" class="o_vAlign"/> nourriture, <span id="o_ratioRecolteReste" class="o_gras">${100 - r} %</span> <img alt="matériaux" src="images/icone/icone_bois.png" height="13" class="o_vAlign"/> matériaux`,
            majRatio = (r) => {
                $("#o_ratioRecoltePart").spinner("value", r);
                $("#o_ratioRecolteReste").text(`${100 - r} %`);
            },
            ligneRatio = `<tr id="o_ratioRecolte" style="display:none;">
                <td><span class="text"><img src="images/icone/favicon.gif" height="16"> Répartition : <span id="o_ratioRecolteValeur">${libelleRatio(ratio)}</span></span></td>
                <td><div id="o_ratioRecolteCurseur"></div></td>
            </tr>`;
        if(Jeu.comptePlus){
            // Compte+ : on ajoute « Ratio » dans le groupe de radios du jeu. Sa valeur est « rien », comme la croix :
            // le jeu enregistre « pas d'affectation automatique » et l'extension garde le mode Ratio de son côté.
            const natifCoche = $("input[name=choixOuvriere]:checked").val();
            $("input[name=choixOuvriere][value=rien]").closest("label").before(`<label title="Répartir les ouvrières entre nourriture et matériaux selon une part fixe, refaite à chaque consultation de la page (Allianzzz)"><input type="radio" name="choixOuvriere" value="rien" id="o_ratioRadio"> Ratio</label> `);
            // inséré hors du formulaire du jeu, notre radio formerait un groupe à part : on le rattache au formulaire
            const formNatif = ($("input[name=choixOuvriere]").not("#o_ratioRadio")[0] || {}).form;
            if(formNatif){
                if(!formNatif.id) formNatif.id = "o_formRessource";
                $("#o_ratioRadio").attr("form", formNatif.id);
            }
            // si le serveur a enregistré autre chose que « rien », l'affectation native a été choisie depuis
            if(affection === 3 && natifCoche && natifCoche !== "rien"){
                affection = 0;
                monProfil.parametre["affectationRessource"].valeur = 0;
                monProfil.parametre["affectationRessource"].sauvegarde();
            }
            if(affection === 3) $("#o_ratioRadio").prop("checked", true);
            $("input[name=choixOuvriere]").closest("tr").after(ligneRatio);
        }else
            $("#ChangeRessource").parent().parent().before(`<tr>
                <td><span class="text"><img src="images/icone/favicon.gif" height="16"> Affectation des ouvrières lors de la consultation de la page : </span></td>
                <td class="o_nowrap"><label><input type="radio" name="o_choixOuvriere" value="nourriture" ${affection === 2 ? 'checked="checked"' : ''}><img alt="nourritures" src="images/icone/icone_pomme.png" height="18" title="Nourriture"></label>
                <label><input type="radio" name="o_choixOuvriere" value="materiaux" ${affection === 1 ? 'checked="checked"' : ''}> <img alt="materiaux" src="images/icone/icone_bois.png" height="17" title="Materiaux"></label>
                <label title="Répartir les ouvrières entre nourriture et matériaux selon une part fixe, conservée après une chasse ou un flood"><input type="radio" name="o_choixOuvriere" value="ratio" ${affection === 3 ? 'checked="checked"' : ''}> Ratio</label>
                <label><input type="radio" name="o_choixOuvriere" value="rien" ${affection === 0 ? 'checked="checked"' : ''}> <img alt="rien" src="images/croix.gif" height="23" title="Pas d'affectation automatique"></label>
            </td></tr>${ligneRatio}`);
        $("#o_ratioRecolte").toggle(affection === 3);
        $("#o_ratioRecoltePart").spinner({min : 0, max : 100, numberFormat : "i"});
        // un réglage du ratio n'est qu'un aperçu dans les champs du jeu, enregistré par le bouton du jeu
        const apercuRatio = (r) => {
            ratio = r;
            majRatio(ratio);
            const repartition = this.repartitionRatio(ratio);
            $("#RecolteMateriaux").val(repartition.materiaux);
            $("#RecolteNourriture").val(repartition.nourriture);
        };
        $("#ChangeRessource").on("click", () => {
            if(Number(monProfil.parametre["affectationRessource"].valeur) !== 3) return;
            monProfil.parametre["ratioRecolte"].valeur = ratio;
            monProfil.parametre["ratioRecolte"].sauvegarde();
        });
        // glissement à la souris par pas de 10 ; le clavier sur la poignée garde la précision
        $("#o_ratioRecolteCurseur").slider({
            min : 0, max : 100, step : 1, value : ratio,
            slide : (e, ui) => {
                if(ui.value % 10 && !(e.originalEvent && e.originalEvent.type === "keydown")) return false;
                majRatio(ui.value);
            },
            change : (e, ui) => {if(e.originalEvent) apercuRatio(ui.value);}
        });
        $("#o_ratioRecoltePart").on("spinstop change", (e) => {
            const v = Math.min(100, Math.max(0, parseInt($(e.currentTarget).val()) || 0));
            $("#o_ratioRecolteCurseur").slider("value", v);
            apercuRatio(v);
        });
        if(Jeu.comptePlus)
            // sur « click » : le jeu peut recharger la page au changement, le paramètre doit être écrit avant
            $("input[name=choixOuvriere]").on("click", (e) => {
                const actif = e.currentTarget.id === "o_ratioRadio";
                monProfil.parametre["affectationRessource"].valeur = actif ? 3 : 0;
                monProfil.parametre["affectationRessource"].sauvegarde();
                $("#o_ratioRecolte").toggle(actif);
                if(actif) this.affecterOuvrieres(3, ratio, true);
            });
        else
            $("input[name=o_choixOuvriere]").change(() => {
                const valeurs = {nourriture : 2, materiaux : 1, ratio : 3};
                monProfil.parametre["affectationRessource"].valeur = valeurs[$("input[name=o_choixOuvriere]:checked").val()] || 0;
                monProfil.parametre["affectationRessource"].sauvegarde();
                $("#o_ratioRecolte").toggle(Number(monProfil.parametre["affectationRessource"].valeur) === 3);
                if(Number(monProfil.parametre["affectationRessource"].valeur) === 3) apercuRatio(ratio);
                return false;
            });
        if(affection) this.affecterOuvrieres(affection, ratio);
        return this;
    }
    /**
    * Affecte les ouvrières selon le mode et soumet le formulaire du jeu si quelque chose change.
    * Matériaux / Nourriture complètent seulement les ouvrières inutilisées ; Ratio impose la répartition.
    *
    * @private
    * @param {Integer} mode 1 matériaux, 2 nourriture, 3 ratio
    * @param {Integer} ratio part en nourriture (%) pour le mode 3
    * @param {Boolean} forcer soumettre même si la répartition ne change pas
    */
    affecterOuvrieres(mode, ratio, forcer = false)
    {
        const CLE_TENTATIVE = "allianzzz_affectationTentee",
            materiaux = numeral($("#RecolteMateriaux").val()).value() || 0,
            nourriture = numeral($("#RecolteNourriture").val()).value() || 0,
            affectables = Math.min(Jeu.ouvrieres, Jeu.terrain);
        let nouveauMateriaux = materiaux, nouvelleNourriture = nourriture;
        if(Number(mode) === 3){
            const repartition = this.repartitionRatio(ratio);
            nouvelleNourriture = repartition.nourriture;
            nouveauMateriaux = repartition.materiaux;
        }else if(materiaux + nourriture < affectables){
            if(Number(mode) === 1) nouveauMateriaux = affectables - nourriture;
            else if(Number(mode) === 2) nouvelleNourriture = affectables - materiaux;
        }
        if(nouveauMateriaux === materiaux && nouvelleNourriture === nourriture && !forcer){
            sessionStorage.removeItem(CLE_TENTATIVE);
            return this;
        }
        // la soumission recharge la page : si le jeu n'a pas appliqué la valeur, on ne retente pas (sinon boucle)
        if(sessionStorage.getItem(CLE_TENTATIVE)){
            sessionStorage.removeItem(CLE_TENTATIVE);
            $.toast({...TOAST_WARNING, text : "L'affectation automatique des ouvrières n'a pas été appliquée par le jeu."});
            return this;
        }
        sessionStorage.setItem(CLE_TENTATIVE, "1");
        this._rechargement = true;
        $("#RecolteMateriaux").val(nouveauMateriaux);
        $("#RecolteNourriture").val(nouvelleNourriture);
        $("#ChangeRessource").click();
        return this;
    }
    /**
    * Ouvrières en nourriture et en matériaux pour une part `ratio` (%) en nourriture.
    *
    * @private
    */
    repartitionRatio(ratio)
    {
        const affectables = Math.min(Jeu.ouvrieres, Jeu.terrain), nourriture = Math.round(affectables * ratio / 100);
        return {nourriture, materiaux : affectables - nourriture};
    }
    /**
    * Ajoute les boutons "max", sauvegarde la chasse en cours.
    *
    * @private
    * @method plus
    */
    plus()
    {
        // Ajout des boutons pour l'affectation max
        $("#RecolteNourriture").after(`<a title="Affecter un maximum d’ouvrière à la nourriture" class="button_max" data-o-jeu='["maxNourriture"]' href="#max"><img class="o_vAlign" width="23" height="23" src="images/bouton/fleche_haut.gif"/></a>`);
        $("#RecolteMateriaux").after(`<a title="Affecter un maximum d’ouvrière aux matériaux" class="button_max" data-o-jeu='["maxMateriaux"]' href="#max"><img class="o_vAlign" width="23" height="23" src="images/bouton/fleche_haut.gif"/></a>`);
        // Chasses en cours, enregistrées pour le Compte+ (l'heure de fin n'est pas reprise ici)
        let listeChasse = new Array();
        $("span[id^=chasse_]").each((i, elt) => {
            listeChasse.push({quantite : numeral($(elt).parent().text().split("conquérir")[1].split("cm²")[0]).value(), exp : moment().add($(elt).parent().next().text().split("reste(")[1].split(",")[0], 's')});
        });
        // Sauvegarde de la chasse en cours
        if(listeChasse.length) this._boiteComptePlus.enregistrer("chasse", listeChasse, "quantite");
    }
}

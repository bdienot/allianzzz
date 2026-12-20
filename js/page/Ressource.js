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
        // Affectation des ouvrières préparée selon le mode choisi, appliquée par le bouton du jeu (tous comptes : le Compte+ n'a pas le ratio)
        this.affectation();
        // Bouton « Annuler les chasses annulables » si le jeu en propose
        this.boutonAnnulerChasses();
        return this;
    }
    /**
    * Lien « Annuler » que le jeu affiche à côté d'une chasse (seulement juste après son lancement), ou undefined.
    *
    * @static
    * @param {jQuery} racine page ou réponse analysée
    * @param {String} id id de la chasse
    * @return {String|undefined}
    */
    static lienAnnulation(racine, id)
    {
        return racine.find(`a[href*='annuler=${id}']`).filter((i, a) => new RegExp(`annuler=${id}(\\D|$)`).test($(a).attr("href"))).first().attr("href");
    }
    /**
    * Ajoute un bouton « Annuler les chasses » dans la boîte des chasses en cours, pour celles que le jeu propose
    * d'annuler (lien « Annuler » à côté) : aucune adresse n'est fabriquée pour les autres.
    *
    * @private
    * @method boutonAnnulerChasses
    */
    boutonAnnulerChasses()
    {
        const bilan = Donnees.lireStockage(STOCKAGE.CHASSE_ANNULATION_ECHEC, null, sessionStorage);
        if(bilan){
            sessionStorage.removeItem(STOCKAGE.CHASSE_ANNULATION_ECHEC);
            Toast.afficher({...TOAST_WARNING, text : `${Number(bilan.annulees) || 0} chasse(s) annulée(s) sur ${Number(bilan.total) || 0} : arrêt au premier refus du jeu, les autres n'ont pas été tentées.`});
        }
        const ids = $("#boite_tdc span[id^='chasse_']").toArray().map((span) => span.id.replace("chasse_", ""))
            .filter((id) => PageRessource.lienAnnulation($(document), id));
        if(!ids.length) return this;
        $("#boite_tdc").append(`<div class="o_marginT15 o_centre"><button id="o_annulerChasses" class="o_button o_f_error" type="button">Annuler les chasses annulables (${ids.length})</button></div>`);
        $("#o_annulerChasses").click(async () => {
            if(!confirm(`Annuler ${ids.length} chasse(s) ? Action irréversible.`)) return;
            $("#o_annulerChasses").prop("disabled", true).text("Annulation…");
            const resultat = await PageRessource.annulerChasses(ids);
            if(resultat.annulees < ids.length)
                Donnees.ecrireStockage(STOCKAGE.CHASSE_ANNULATION_ECHEC, {annulees : resultat.annulees, total : ids.length}, sessionStorage);
            location.replace(location.pathname);
        });
        return this;
    }
    /**
    * Annule des chasses l'une après l'autre, comme le joueur le ferait : chacune avec le lien « Annuler » relu dans la
    * dernière page reçue (le jeu peut renouveler ses liens), au moins PAUSE_ANNULATION entre deux, et arrêt au premier
    * échec (lien absent, erreur réseau, réponse qui n'est pas la page des ressources ou chasse toujours en cours).
    *
    * @static
    * @param {Array} ids ids des chasses
    * @return {Promise<Object>} {annulees : nombre de chasses annulées}
    */
    static async annulerChasses(ids)
    {
        let page = $(document), annulees = 0;
        for(const [i, id] of ids.entries()){
            const lien = PageRessource.lienAnnulation(page, id);
            if(!lien) break;
            if(i) await new Promise((r) => setTimeout(r, PageRessource.PAUSE_ANNULATION));
            try{
                page = Dom.parseHtml(await $.get(lien));
            }catch(erreur){
                console.warn("Allianzzz : annulation de la chasse", id, "impossible", erreur);
                break;
            }
            if(!page.find("#boite_tdc").length || page.find(`#chasse_${id}`).length) break;
            annulees++;
        }
        return {annulees};
    }
    /**
    * Choix du mode d'affectation des ouvrières sur la page, et préparation du mode enregistré (à valider par le bouton du jeu).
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
        const libelleRatio = (r) => `<input id="o_ratioRecoltePart" class="o_sliderValeur" type="number" min="0" max="100" step="1" value="${r}"/> % <img alt="nourriture" src="images/icone/icone_pomme.png" height="14" class="o_vAlign"/> nourriture, <span id="o_ratioRecolteReste" class="o_gras">${100 - r} %</span> <img alt="matériaux" src="images/icone/icone_bois.png" height="13" class="o_vAlign"/> matériaux`,
            majRatio = (r) => {
                $("#o_ratioRecoltePart").val(r);
                $("#o_ratioRecolteCurseur").val(r);
                $("#o_ratioRecolteReste").text(`${100 - r} %`);
            },
            ligneRatio = `<tr id="o_ratioRecolte" style="display:none;">
                <td><span class="text"><img src="images/icone/favicon.gif" height="16"> Répartition : <span id="o_ratioRecolteValeur">${libelleRatio(ratio)}</span></span></td>
                <td><input type="range" id="o_ratioRecolteCurseur" min="0" max="100" step="1" value="${ratio}" aria-label="Part en nourriture (%)"/></td>
            </tr>`;
        if(Jeu.comptePlus){
            // Compte+ : on ajoute « Ratio » dans le groupe de radios du jeu. Sa valeur est « rien », comme la croix :
            // le jeu enregistre « pas d'affectation automatique » et l'extension garde le mode Ratio de son côté.
            const natifCoche = $("input[name=choixOuvriere]:checked").val();
            $("input[name=choixOuvriere][value=rien]").closest("label").before(`<label title="Répartir les ouvrières entre nourriture et matériaux selon une part fixe, préparée à chaque consultation de la page, à valider (Allianzzz)"><input type="radio" name="choixOuvriere" value="rien" id="o_ratioRadio"> Ratio</label> `);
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
                <td><span class="text"><img src="images/icone/favicon.gif" height="16"> Affectation des ouvrières préparée à la consultation de la page : </span></td>
                <td class="o_nowrap"><label><input type="radio" name="o_choixOuvriere" value="nourriture" ${affection === 2 ? 'checked="checked"' : ''}><img alt="nourritures" src="images/icone/icone_pomme.png" height="18" title="Nourriture"></label>
                <label><input type="radio" name="o_choixOuvriere" value="materiaux" ${affection === 1 ? 'checked="checked"' : ''}> <img alt="materiaux" src="images/icone/icone_bois.png" height="17" title="Materiaux"></label>
                <label title="Répartir les ouvrières entre nourriture et matériaux selon une part fixe, préparée à chaque consultation de la page, à valider"><input type="radio" name="o_choixOuvriere" value="ratio" ${affection === 3 ? 'checked="checked"' : ''}> Ratio</label>
                <label><input type="radio" name="o_choixOuvriere" value="rien" ${affection === 0 ? 'checked="checked"' : ''}> <img alt="rien" src="images/croix.gif" height="23" title="Pas d'affectation automatique"></label>
            </td></tr>${ligneRatio}`);
        $("#o_ratioRecolte").toggle(affection === 3);
        // un réglage du ratio n'est qu'un aperçu dans les champs du jeu, enregistré par le bouton du jeu
        const apercuRatio = (r) => {
            ratio = r;
            majRatio(ratio);
            const repartition = this.repartitionRatio(ratio);
            $("#RecolteMateriaux").val(repartition.materiaux);
            $("#RecolteNourriture").val(repartition.nourriture);
            // le message de la répartition préparée à l'ouverture ne correspond plus aux champs
            $("#o_affectationPrete").remove();
        };
        $("#ChangeRessource").on("click", () => {
            if(Number(monProfil.parametre["affectationRessource"].valeur) !== 3) return;
            monProfil.parametre["ratioRecolte"].valeur = ratio;
            monProfil.parametre["ratioRecolte"].sauvegarde();
        });
        // glissement à la souris par pas de 10 ; le clavier sur le curseur garde la précision
        let souris = false;
        $("#o_ratioRecolteCurseur").on("pointerdown", () => { souris = true; }).on("pointerup pointercancel keydown", () => { souris = false; })
            .on("input", (e) => {
                let v = parseInt(e.currentTarget.value) || 0;
                if(souris) e.currentTarget.value = v = Math.round(v / 10) * 10;
                majRatio(v);
            }).on("change", (e) => apercuRatio(parseInt(e.currentTarget.value) || 0));
        $("#o_ratioRecoltePart").on("change", (e) => apercuRatio(Math.min(100, Math.max(0, parseInt($(e.currentTarget).val()) || 0))));
        if(Jeu.comptePlus)
            // sur « click » : le jeu peut recharger la page au changement, le paramètre doit être écrit avant
            $("input[name=choixOuvriere]").on("click", (e) => {
                const actif = e.currentTarget.id === "o_ratioRadio";
                monProfil.parametre["affectationRessource"].valeur = actif ? 3 : 0;
                monProfil.parametre["affectationRessource"].sauvegarde();
                $("#o_ratioRecolte").toggle(actif);
                if(actif) this.affecterOuvrieres(3, ratio);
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
    * Prépare l'affectation des ouvrières selon le mode : si la répartition change, les champs du jeu sont remplis et un
    * message invite à cliquer sur le bouton du jeu pour l'appliquer. Rien n'est envoyé au jeu sans ce clic.
    * Matériaux / Nourriture complètent seulement les ouvrières inutilisées ; Ratio impose la répartition.
    *
    * @private
    * @param {Integer} mode 1 matériaux, 2 nourriture, 3 ratio
    * @param {Integer} ratio part en nourriture (%) pour le mode 3
    */
    affecterOuvrieres(mode, ratio)
    {
        const materiaux = numeral($("#RecolteMateriaux").val()).value() || 0,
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
        $("#o_affectationPrete").remove();
        if(nouveauMateriaux === materiaux && nouvelleNourriture === nourriture) return this;
        $("#RecolteMateriaux").val(nouveauMateriaux);
        $("#RecolteNourriture").val(nouvelleNourriture);
        $("#ChangeRessource").after(`<div id="o_affectationPrete" class="o_highlight_success">Répartition préparée par Allianzzz :
            ${numeral(nouvelleNourriture).format()} ouvrières en nourriture, ${numeral(nouveauMateriaux).format()} en matériaux.
            Cliquez sur « ${Texte.echapper($("#ChangeRessource").val() || "Valider")} » pour l'appliquer.</div>`);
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
// annulation des chasses : au moins 2 secondes entre deux annulations
PageRessource.PAUSE_ANNULATION = 2000;

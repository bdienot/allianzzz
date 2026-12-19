/*
 * page/Armee.js
 * Page Armee.php : statistiques de l'armée et attaques en cours.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /Armee.php.
*
* @class PageArmee
* @constructor
*/
class PageArmee
{
    constructor(boiteComptePlus)
    {
        /**
        * Accés à la boite compte+
        */
        this._boiteComptePlus = boiteComptePlus;
        /**
        * Armée sur le terrain.
        *
        * @private
        * @property armeeTdc
        * @type Class
        */
        this._armeeTdc = null;
        /**
        * Armée en dome.
        *
        * @private
        * @property armeeDome
        * @type Class
        */
        this._armeeDome = null;
        /**
        * Armée en loge.
        *
        * @private
        * @property armeeLoge
        * @type Class
        */
        this._armeeLoge = null;
        /**
        * Nombre d'attaques (et de renforts) en cours, et places d'attaque restantes.
        *
        * @private
        * @property nbAttaque
        * @type Integer
        */
        this._nbAttaque = Jeu.mouvementsEnCours("attaque", $("#centre").text());
        this._placesAttaque = Jeu.placesRestantes("attaque", $("#centre").text());
    }
    executer()
    {
        this.recupererArmees();
        // Affichage du nombre d'attaque restante
        $("h3:eq(2)").append(` ${this._nbAttaque}, reste : ${this._placesAttaque}.</p>`);
        // Affichage du nombre total d'unité
        $("h3:first").append(` (${numeral(this._armeeTdc.getSommeUnite() + this._armeeDome.getSommeUnite() + this._armeeLoge.getSommeUnite()).format()})</p>`);
        if(!Jeu.comptePlus) this.plus();
        // Affichage du temps Hof de votre armée
        $(".simulateur:first").append("<tr><td colspan=10>Temps <span class='o_gras' title='Hall Of Fame' >HOF : " + Temps.shortcutTime(this._armeeTdc.getTemps(0) + this._armeeDome.getTemps(0) + this._armeeLoge.getTemps(0)) + "</span>, Temps relatif : <span class='o_gras'>" + Temps.shortcutTime(this._armeeTdc.getTemps(monProfil.getTDP()) + this._armeeDome.getTemps(monProfil.getTDP()) + this._armeeLoge.getTemps(monProfil.getTDP())) + "</span></td></tr>");
        // Affichage des statistiques detaillés
        this.afficherStatistique();
        // Troupes en chasse et en attaque, et total de l'armée
        this.afficherArmeeComplete();
        return this;
    }
    /**
    * Complète le tableau du jeu avec les troupes parties (colonnes « En chasse », « En attaque » et « Total »)
    * et liste les sorties en cours sous le tableau. Les chasses viennent de Ressources.php, lue au plus une fois
    * toutes les quelques minutes (TroupesDehors.lirePages).
    *
    * @method afficherArmeeComplete
    * @param {Boolean} forcer relire les pages du jeu
    */
    afficherArmeeComplete(forcer = false)
    {
        if(typeof TroupesDehors === "undefined" || typeof VueArmee === "undefined") return this;
        TroupesDehors.compter(forcer).then((compte) => {
            const table = $(".simulateur:first"), nombre = (n) => n ? numeral(n).format() : "",
                garnison = [this._armeeTdc, this._armeeDome, this._armeeLoge].map((a) => a.unite);
            $(".o_ar_ajout").remove();
            // trois colonnes de plus dans le tableau du jeu
            table.find("td[colspan=10]").attr("colspan", 13);
            table.find("strong.pas_sur_telephone").first().closest("tr").append(`<td class="o_ar_ajout o_ar_col o_gras" title="Troupes parties en chasse">En chasse</td><td class="o_ar_ajout o_ar_col o_gras" title="Troupes parties en attaque">En attaque</td><td class="o_ar_ajout o_ar_col o_gras" title="Garnison, chasses et attaques">Total</td>`);
            table.find("tr[align=center]").each((i, tr) => {
                const indice = i < NB_UNITES ? TroupesDehors.indiceUnite($(tr).find(".pas_sur_telephone").text()) : -1;
                if(indice < 0) return $(tr).append(`<td class="o_ar_ajout" colspan="3"></td>`);
                const chasse = compte.chasse[indice], attaque = compte.attaque[indice], total = garnison.reduce((s, unite) => s + unite[indice], 0) + chasse + attaque;
                $(tr).append(`<td class="o_ar_ajout o_ar_col">${nombre(chasse)}</td><td class="o_ar_ajout o_ar_col">${nombre(attaque)}</td><td class="o_ar_ajout o_ar_col o_gras">${nombre(total)}</td>`);
            });
            // sorties en cours, sous le tableau
            const dehors = VueArmee.armee(compte.dehors), inconnues = compte.sorties.filter((s) => !s.unite).length,
                resume = dehors.getSommeUnite() ? `<p class="o_ar_resume">Troupes dehors : <span class="o_gras">${numeral(dehors.getSommeUnite()).format()}</span> unités, ${IMG_ATT} ${numeral(dehors.getTotalAtt(monProfil.niveauRecherche[RECH.ARMES])).format()}, ${IMG_POMME} ${numeral(Math.round(dehors.getConsommation(1))).format()} par jour.</p>` : "",
                note = inconnues ? `<p class="o_ar_note">${inconnues > 1 ? inconnues + " sorties ont été lancées" : "Une sortie a été lancée"} sans l'extension ou depuis un autre navigateur : sa composition est inconnue et ne compte pas dans les totaux tant qu'elle n'est pas saisie.</p>` : "";
            table.after(`<div id="o_ar_bloc" class="simulateur o_ar_ajout o_ar_bloc"><h3>Sorties en cours</h3>${VueArmee.sorties(compte.sorties)}${resume}${note}
                <p class="o_ar_pied"><a href="fourmiliere.php#armee">Synthèse et historique de l'armée</a> · <button type="button" id="o_ar_actualiser" class="o_button">Actualiser</button></p></div>`);
            VueArmee.animer($("#o_ar_bloc"), () => this.afficherArmeeComplete());
            $("#o_ar_actualiser").click(() => this.afficherArmeeComplete(true));
            VueArmee.annoterLignes();
        }).catch((erreur) => console.warn("Allianzzz : armée complète non affichée", erreur));
        return this;
    }
    /**
    * Initialise les armées en terrain de chasse, en dôme et en loge, en un seul parcours du tableau du jeu.
    *
    * @private
    * @method recupererArmees
    */
    recupererArmees()
    {
        const tdc = {}, dome = {}, loge = {};
        $(`.simulateur tr[align=center]:lt(${NB_UNITES})`).each((i, elt) => {
            const unite = $(elt).find(".pas_sur_telephone").text(), cellules = $(elt).find("td");
            if(!unite) return;
            const nbrTdc = numeral($(elt).find("td:nth-child(3) span").text()).value(),
                nbrLoge = numeral($(elt).find("td:nth-last-child(2)").text()).value();
            if(nbrTdc) tdc[unite] = nbrTdc;
            // dôme : la dernière cellule non vide entre le terrain et la loge
            cellules.slice(3, cellules.length - 2).each((i2, elt2) => {
                const nbr = numeral($(elt2).text()).value();
                if(nbr) dome[unite] = nbr;
            });
            if(nbrLoge) loge[unite] = nbrLoge;
        });
        this._armeeTdc = new Armee({unite : tdc});
        this._armeeDome = new Armee({unite : dome});
        this._armeeLoge = new Armee({unite : loge});
    }
    /**
    * Ajoute les fonctionnalités du compte+. Affiche les infos sur l'armée et les fléches dans le tableau des unités.
    *
    * @private
    * @method plus
    */
    plus()
    {
        // Affiche les fléches de deplacement des unités (liens du jeu : jeton de la page)
        const jeton = Jeu.jetonFormulaire();
        if(jeton) $(".simulateur td").each((i, elt) => {
            if(/^[0-9,]+$/.test($(elt).text().replace(/ /g, ''))){
                let info   = $(elt).find('span').attr('id').replace(/\(|\)/g, '');
                let nbUnit = info.split(',')[0], nomUnit = info.split(',')[1].replace(/\'/g, ''), lieuDep = info.split(',')[2];
                if(Number(lieuDep) !== 3){
                    let lien = "Armee.php?Transferer&nbTroupes=" + nbUnit + "&ChoixUnite=" + nomUnit + "&LieuOrigine=" + lieuDep + "&LieuDestination=" + (~~(lieuDep) + 1) + "&" + jeton;
                    $(elt).next().html(`<a href="${lien}" class='o_cursor'><img width='9' height='15' src='https://img2.fourmizzz.fr/images/bouton/fleche-champs-droite.gif'/></a>`);
                }
                if(Number(lieuDep) !== 1){
                    let lien = "Armee.php?Transferer&nbTroupes=" + nbUnit + "&ChoixUnite=" + nomUnit + "&LieuOrigine=" + lieuDep + "&LieuDestination=" + (~~(lieuDep) - 1) + "&" + jeton;
                    $(elt).prev().html(`<a href="${lien}" class='o_cursor'><img width='9' height='15' src='https://img2.fourmizzz.fr/images/bouton/fleche-champs-gauche.gif'/></a>`);
                }
            }
        });
        // Affichage des infos sur l'armée selon son placement
        const bouclier = monProfil.niveauRecherche[RECH.BOUCLIER], armes = monProfil.niveauRecherche[RECH.ARMES],
            niveauLieu = (nom) => ~~($(`span:contains("${nom}")`).text().replace(/\D/g, '')),
            lieux = [LIEU.TERRAIN, LIEU.DOME, LIEU.LOGE], niveaux = [0, niveauLieu("Dôme"), niveauLieu("Loge")];
        this.afficherLigne("vie", "Vie", IMG_VIE, (armee, l) => armee.getTotalVie(bouclier, lieux[l], niveaux[l]), (armee) => armee.getBaseVie());
        this.afficherLigne("att", "Dégâts en Attaque", IMG_ATT, (armee) => armee.getTotalAtt(armes), (armee) => armee.getBaseAtt(), true);
        this.afficherLigne("def", "Dégâts en Défense", IMG_DEF, (armee) => armee.getTotalDef(armes), (armee) => armee.getBaseDef());
        this.afficherLigneConsommation();
        // retour des attaques en cours, sauvegardées même s'il n'y en a plus
        PageArmee.suivreAttaques(this._boiteComptePlus, true);
    }
    /**
    * Attaques en cours listées par la page (Armee.php, ennemie.php) : affiche le retour de chacune
    * (renforts compris) et enregistre les attaques dans la boîte Compte+.
    *
    * @static
    * @method suivreAttaques
    * @param {BoiteComptePlus} boiteComptePlus
    * @param {Boolean} memeVide enregistrer aussi une liste vide (plus aucune attaque en cours)
    */
    static suivreAttaques(boiteComptePlus, memeVide)
    {
        const lignes = TroupesDehors.lignesAttaques();
        lignes.forEach((l) => $(l.elt).after(`<span class='o_small'> - Retour le ${Temps.roundMinute(l.secondes).format("D MMM YYYY à HH[h]mm")}</span>`));
        const listeAttaque = lignes.filter((l) => !l.renfort).map((l) => ({cible : l.cible, exp : moment(l.retour)}));
        if(listeAttaque.length || memeVide) boiteComptePlus.enregistrer("attaque", listeAttaque, "cible");
    }
    /**
    * Ajoute sous le tableau du jeu deux lignes (avec bonus, sans bonus) pour le terrain, le dôme et la loge ;
    * un clic bascule de l'une à l'autre.
    *
    * @private
    * @method afficherLigne
    * @param {String} classe classe des deux lignes (vie, att, def)
    * @param {String} libelle
    * @param {String} img
    * @param {Function} avecBonus (armee, indice du lieu) -> valeur avec bonus
    * @param {Function} horsBonus (armee) -> valeur hors bonus
    * @param {Boolean} paire ligne sur fond alterné
    */
    afficherLigne(classe, libelle, img, avecBonus, horsBonus, paire = false)
    {
        const armees = [this._armeeTdc, this._armeeDome, this._armeeLoge],
            classes = `${classe}${paire ? " ligne_paire" : ""} cursor`,
            cellules = (valeur) => armees.map((armee, l) => `<td colspan=3>${img} ${numeral(valeur(armee, l)).format()}</td>`).join("");
        $(".simulateur tr[align=center]:last").after(`<tr align='center' class='${classes}'><td>${libelle} (AB)</td>${cellules(avecBonus)}</tr>
            <tr align='center' class='${classes}' style='display:none;'><td>${libelle} (HB)</td>${cellules(horsBonus)}</tr>`);
        $("." + classe).click(() => {$("." + classe).toggle();});
    }
    /**
    * Affiche les informations supplémentaires sur la consommation des armées.
    *
    * @private
    * @method afficherLigneConsommation
    */
    afficherLigneConsommation()
    {
        let line = `<tr align='center' class='ligne_paire'>
             <td>Consommation Journalière</td>
             <td colspan=3>${IMG_POMME} ${numeral(this._armeeTdc.getConsommation(1)).format()}</td>
             <td colspan=3>${IMG_POMME} ${numeral(this._armeeDome.getConsommation(2)).format()}</td>
             <td colspan=3>${IMG_POMME} ${numeral(this._armeeLoge.getConsommation(3)).format()}</td>
             </tr>`;
        $(".simulateur tr[align=center]:last").after(line);
    }
    afficherStatistique()
    {
        const bouclier = monProfil.niveauRecherche[RECH.BOUCLIER], armes = monProfil.niveauRecherche[RECH.ARMES],
            armees = [this._armeeTdc, this._armeeDome, this._armeeLoge],
            somme = (valeur) => `<td>${numeral(armees.reduce((acc, armee) => acc + valeur(armee), 0)).format()}</td>`,
            lignes = [
                [" class=\"ligne_paire\"", `${IMG_VIE} Vie`, (a) => a.getNonXpBaseVie(), (a) => a.getNonXpTotalVie(bouclier), (a) => a.getBaseVie(), (a) => a.getTotalVie(bouclier)],
                ["", `${IMG_ATT} Attaque`, (a) => a.getNonXpBaseAtt(), (a) => a.getNonXpTotalAtt(armes), (a) => a.getBaseAtt(), (a) => a.getTotalAtt(armes)],
                [" class=\"ligne_paire\"", `${IMG_DEF} Défense`, (a) => a.getNonXpBaseDef(), (a) => a.getNonXpTotalDef(armes), (a) => a.getBaseDef(), (a) => a.getTotalDef(armes)]
            ].map(([classe, libelle, ...valeurs]) => `<tr${classe}><td class="o_left">${libelle}</td>${valeurs.map(somme).join("")}</tr>`).join("");
        $(".simulateur:first").after(`<br/><div id="o_statArmee" class="simulateur">
            <h3>Statistiques</h3>
            <table class="o_centre o_maxWidth" cellspacing=0>
                <tr class="ligne_paire o_gras"><td></td><td colspan="2">Non XP</td><td colspan="2">Total</td></tr>
                <tr class="o_gras"><td></td><td>HB</td><td>AB</td><td>HB</td><td>AB</td></tr>
                ${lignes}
            </table>
        </div>`);
        $("#o_statArmee").width($(".simulateur:first").width());
    }
}

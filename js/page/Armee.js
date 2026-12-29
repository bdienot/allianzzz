/*
 * page/Armee.js
 * Page Armee.php : troupes en chasse et en attaque ajoutées au tableau du jeu, attaques suivies dans Compte+.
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
        * Garnison sur le terrain de chasse, en dôme et en loge.
        */
        this._armeeTdc = null;
        this._armeeDome = null;
        this._armeeLoge = null;
    }
    executer()
    {
        this.recupererArmees();
        // attaques en cours enregistrées pour la boîte Compte+ (même s'il n'y en a plus)
        if(!Jeu.comptePlus) PageArmee.suivreAttaques(this._boiteComptePlus, true);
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
                // garnison de la dernière lecture (relue par « Actualiser ») ; celle du tableau affiché sinon
                garnison = compte.lieux || [this._armeeTdc, this._armeeDome, this._armeeLoge].map((a) => a.unite);
            $(".o_ar_ajout").remove();
            // trois colonnes de plus dans le tableau du jeu, quatre avec une armée en colonie
            const enColonie = compte.colonie.some((nb) => nb > 0), colonnes = enColonie ? 4 : 3;
            table.find("td[colspan=10], td[data-o-colspan]").attr({colspan : 10 + colonnes, "data-o-colspan" : 1});
            table.find("strong.pas_sur_telephone").first().closest("tr").append(`<td class="o_ar_ajout o_ar_col o_ar_detail o_gras" title="Troupes parties en chasse">En chasse</td><td class="o_ar_ajout o_ar_col o_ar_detail o_gras" title="Troupes parties en attaque, et renforts qui en reviennent">En attaque</td>${enColonie ? `<td class="o_ar_ajout o_ar_col o_ar_detail o_gras" title="Troupes stationnées dans vos colonies">En colonie</td>` : ""}<td class="o_ar_ajout o_ar_col o_gras" title="Garnison, chasses, attaques, renforts et colonies">Total</td>`);
            table.find("tr[align=center]").each((i, tr) => {
                const indice = i < NB_UNITES ? TroupesDehors.indiceUnite($(tr).find(".pas_sur_telephone").text()) : -1;
                if(indice < 0) return $(tr).append(`<td class="o_ar_ajout" colspan="${colonnes}"></td>`);
                const chasse = compte.chasse[indice], attaque = compte.attaque[indice], colonie = compte.colonie[indice], total = garnison.reduce((s, unite) => s + unite[indice], 0) + chasse + attaque + colonie;
                $(tr).append(`<td class="o_ar_ajout o_ar_col o_ar_detail">${nombre(chasse)}</td><td class="o_ar_ajout o_ar_col o_ar_detail">${nombre(attaque)}</td>${enColonie ? `<td class="o_ar_ajout o_ar_col o_ar_detail">${nombre(colonie)}</td>` : ""}<td class="o_ar_ajout o_ar_col o_gras">${nombre(total)}</td>`);
            });
            // sorties en cours, sous le tableau
            const dehors = VueArmee.armee(compte.dehors), inconnues = compte.sorties.filter((s) => !s.unite).length,
                resume = dehors.getSommeUnite() ? `<p class="o_ar_resume">Troupes dehors : <span class="o_gras">${numeral(dehors.getSommeUnite()).format()}</span> unités, ${IMG_ATT} ${numeral(dehors.getTotalAtt(monProfil.niveauRecherche[RECH.ARMES])).format()}, ${IMG_POMME} ${numeral(Math.round(dehors.getConsommation(1))).format()} par jour.</p>` : "",
                note = inconnues ? `<p class="o_ar_note">${inconnues > 1 ? `${inconnues} sorties ont une composition inconnue : elles ne comptent pas dans les totaux tant qu'elles ne sont pas saisies` : "Une sortie a une composition inconnue : elle ne compte pas dans les totaux tant qu'elle n'est pas saisie"} (lancée sans l'extension ou depuis un autre navigateur, ou renforts rappelés d'une colonie).</p>` : "";
            table.after(`<div id="o_ar_bloc" class="simulateur o_ar_ajout o_ar_bloc"><h3>Sorties en cours</h3>${VueArmee.sorties(compte.sorties, compte.colonies)}${resume}${note}
                <p class="o_ar_pied"><a href="fourmiliere.php#o_armee">Synthèse et historique de l'armée</a> · <button type="button" id="o_ar_actualiser" class="o_button">Actualiser</button></p></div>`);
            // même largeur que le tableau de la garnison (qui prend celle de son contenu), centré comme lui
            const caler = () => $("#o_ar_bloc").css({boxSizing : "border-box", width : table.outerWidth() + "px", marginLeft : "auto", marginRight : "auto"});
            caler();
            $(window).off("resize.o_ar").on("resize.o_ar", caler);
            VueArmee.animer($("#o_ar_bloc"), () => this.afficherArmeeComplete());
            $("#o_ar_actualiser").click(() => this.afficherArmeeComplete(true));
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
    * Attaques en cours listées par la page Armee.php : enregistrées dans la boîte Compte+ (sans le Compte+ du jeu).
    *
    * @static
    * @method suivreAttaques
    * @param {BoiteComptePlus} boiteComptePlus
    * @param {Boolean} memeVide enregistrer aussi une liste vide (plus aucune attaque en cours)
    */
    static suivreAttaques(boiteComptePlus, memeVide)
    {
        const listeAttaque = TroupesDehors.lignesAttaques().filter((l) => !l.renfort).map((l) => ({cible : l.cible, exp : moment(l.retour)}));
        if(listeAttaque.length || memeVide) boiteComptePlus.enregistrer("attaque", listeAttaque, "cible");
    }
}

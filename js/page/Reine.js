/*
 * page/Reine.js
 * Page Reine.php : ponte, nombre d'unités avec les troupes dehors et suivi Compte+.
 * Hraesvelg
 * Nombre d'unités avec les troupes dehors : adapté d'un code de GuiEpi (GPL-3.0).
 **********************************************************************/

/**
* Classe de fonction pour la page /reine.php.
*
* @class PageReine
* @constructor
*/
class PageReine
{
    constructor(boiteComptePlus)
    {
        /**
        * Accés à la boite compte+
        */
        this._boiteComptePlus = boiteComptePlus;
    }
    /**
    * Point d'entrée de la page : suivi de la ponte dans la boîte Compte+ (inutile avec un vrai Compte+).
    *
    * @method executer
    */
    executer()
    {
        if(!Jeu.comptePlus) this.plus();
        return this;
    }
    /**
    * Modifie les champs de saisie, sauvegarde la ponte en cours.
    * @method plus
    */
    plus()
    {
        // Affichage de la fin des pontes
        $(".tableau_leger tr:eq(0)").append("<td><strong>Terminé le</strong></td>");
        $(".tableau_leger tr:gt(0)").each((i, elt) => {$(elt).append(`<td>${Temps.roundMinute(Temps.secondesRestantes($(elt).next())).format("D MMM YYYY à HH[h]mm")}</td>`);});
        $("span[id^='bouton_cout_nombre'], span[id^='bouton_cout_temps'], span[id^='bouton_cout_nourriture'], .icones_unite").addClass("cliquable3");
        $(".icones_unite").click(() => $(".o_tab_stat").toggle());
        // Ajout des statistiques des unités avec bonus
        $(".icones_unite").each((i, elt) => {
            let index = NOM_UNITE.indexOf($(elt).parent().find("h2").text());
            $(elt).append(`<table class="o_tab_stat" style="display: none;"><tbody><tr><td style="text-align:center;font-size:0.8em;height:30px;" colspan="2"> Avec Bonus</td></tr><tr title="Vie avec Bouclier niveau ${monProfil.niveauRecherche[RECH.BOUCLIER]}"><td class="icone_vie" style="position:relative; top:4px">${IMG_VIE}</td><td class="vie" style="white-space:nowrap">${(VIE_UNITE[index] + (VIE_UNITE[index] / 10 * monProfil.niveauRecherche[RECH.BOUCLIER]).toFixed(1)/1)}</td></tr><tr title="Dégâts en Attaque avec Armes niveau ${monProfil.niveauRecherche[RECH.ARMES]}"><td class="icone_degat_attaque" style="position:relative;top:3px">${IMG_ATT}</td><td class="degat_defense" style="white-space:nowrap">${(ATT_UNITE[index] + (ATT_UNITE[index] / 10 * monProfil.niveauRecherche[RECH.ARMES]).toFixed(1)/1)}</td></tr><tr title="Dégâts en Défense avec Armes niveau ${monProfil.niveauRecherche[RECH.ARMES]}"><td class="icone_degat_defense" style="position:relative;top:3px">${IMG_DEF}</td><td class="degat_defense" style="white-space:nowrap">${(DEF_UNITE[index] + (DEF_UNITE[index] / 10 * monProfil.niveauRecherche[RECH.ARMES]).toFixed(1)/1)}</td></tr><tr><td style="height:30px;" colspan="2"></td></tr></tbody></table>`);
        });
        // Switch entre les inputs
        let element = ["cout_nombre", "cout_temps", "cout_nourriture"];
        for(let i = 0 ; i < 3 ; i++){
            $("span[id^='bouton_" + element[i] + "']").click((e) => {
                let j = $(e.currentTarget).attr("id").match(/\d+/) ? $(e.currentTarget).attr("id").match(/\d+/) : "";

                $("#input_" + element[i] + j).val($("#" + element[i] + j).text());
                $("#input_" + element[i] + j).show();

                $("#" + element[(i + 1) % 3] + j + ", #" + element[(i + 2) % 3] + j).css("display", "inline-block");
                $("#" + element[i] + j + ", #input_" + element[(i + 1) % 3] + j + ", #input_" + element[(i + 2) % 3] + j).hide();
            });
        }
        // Gestion du temps pour la ponte
        $("span[id^='bouton_cout_temps']").each((i, elt) => {$(elt).append(`<input id="o_coutTemps${(i === 0 ? "" : i)}" class="tooltip_droite" type="text" style="height: 20px; width: 85px;display:none;" title="Ex: 1.5 jour, 1j 12h, 36h" value="${$(elt).find("span[id^='cout_temps']").text()}"/>`);});
        $("input[id^='o_coutTemps']").on("input", (e) => {
            let i = $(e.currentTarget).attr("id").match(/\d+/) ? $(e.currentTarget).attr("id").match(/\d+/) : "",
                nombre = parseInt(Temps.timeToInt(e.currentTarget.value) / (TEMPS_UNITE[PageReine.indiceUnite(i)] * Math.pow(0.9, monProfil.getTDP())));
            $("#cout_nombre" + i).text(numeral(nombre).format());
            $("#nombre_de_ponte" + i).attr("value", nombre);
            $("#cout_temps" + i).text(e.currentTarget.value);
            $("#cout_nourriture" + i).text(numeral(nombre * COUT_UNITE[PageReine.indiceUnite(i)]).format("0 a"));
        });
        // Gestion de la consommation pour la ponte
        $("span[id^='bouton_cout_nourriture']").each((i, elt) => {$(elt).append(`<input id="o_coutNourriture${(i === 0 ? "" : i)}" class="tooltip_droite" type="tel" style="height: 20px; width: 85px; display: none;" title="Ex: 100 000, 100k, 0.1M" value="${$(elt).find("span[id^='cout_nourriture']").text()}"/>`);});
        $("input[id^='o_coutNourriture']").on("input", (e) => {
            let i = $(e.currentTarget).attr("id").match(/\d+/) ? $(e.currentTarget).attr("id").match(/\d+/) : "",
                nombre = Math.floor(numeral(e.currentTarget.value).value() / COUT_UNITE[PageReine.indiceUnite(i)]);
            $("#cout_nombre" + i).text(numeral(nombre).format());
            $("#nombre_de_ponte" + i).attr("value", nombre);
            $("#cout_temps" + i).text(Temps.intToTime(nombre * TEMPS_UNITE[PageReine.indiceUnite(i)] * Math.pow(0.9, monProfil.getTDP())));
            $("#cout_nourriture" + i).text(e.currentTarget.value);
        });
        // Sauvegarde de la ponte en cours
        let listePonte = new Array();
        for(let i = 1, l = $(".tableau_leger:eq(0) tr").length ; i < l ; i++){
            let unite = $(".tableau_leger:eq(0) tr:eq(" + i + ") td:eq(0)").text().replace(/[0-9]+/g, '').trim(),
                nombre = parseInt($(".tableau_leger:eq(0) tr:eq(" + i + ") td:eq(0)").text().replace(/\D+/g, '')),
                temps = Temps.timeToInt($(".tableau_leger:eq(0) tr:eq(" + i + ") td:eq(3)").text());
            listePonte.push({"unite" : unite.substr(0,1).toUpperCase() + unite.substr(1), "nombre" : nombre, "exp" : moment().add(temps, 's')});
        }
        // Verification si les données sont deja enregistré
        if(listePonte.length) this._boiteComptePlus.enregistrer("ponte", listePonte);
        // Nombre d'unités possédées, troupes parties en chasse ou en attaque comprises
        this.nombreUnites();
        return this;
    }
    /**
    * Affiche le nombre d'unités possédées à côté de leur nom, en version courte (12,3k) avec le détail
    * au survol. Les ouvrières viennent de l'entête (celles en convoi sont comptées à part) ; l'armée vient
    * d'Armee.php, plus les troupes parties en chasse ou en attaque (registre TroupesDehors), qu'Armee.php
    * ne montre pas. Les pages du jeu sont lues une fois chacune, l'une après l'autre, et gardées
    * quelques minutes pour la session.
    *
    * @method nombreUnites
    */
    nombreUnites()
    {
        const normaliser = (t) => String(t).replace(/[’']/g, "'").trim().toLowerCase(),
            afficher = (index, nombre, detail = []) => {
                const titre = $("h2").filter((i, elt) => normaliser($(elt).text()) === normaliser(NOM_UNITE[index]));
                if(!titre.length) return;
                titre.next(".o_nbUnite").remove();
                const infobulle = [`${numeral(nombre).format()} ${nombre > 1 ? NOM_UNITES[index] : NOM_UNITE[index]}`, ...detail.filter(Boolean)].join(" — ");
                titre.css("display", "inline-block").after(`<span class='o_nbUnite' title='${Texte.echapper(infobulle)}' style='margin-left:8px;font-size:0.85em;font-weight:normal;opacity:0.8;cursor:help;'>${Texte.echapper(PageReine.nombreCourt(nombre))}</span>`);
            },
            ouvrieres = Jeu.ouvrieres || 0;
        afficher(0, ouvrieres);
        if(typeof TroupesDehors === "undefined") return this;
        TroupesDehors.compter().then((armee) => {
            if(!armee.garnison) return;
            armee.garnison.forEach((nombre, i) => {
                const chasse = armee.chasse[i], attaque = armee.attaque[i];
                afficher(i + 1, nombre + chasse + attaque, chasse || attaque ? [
                    `${numeral(nombre).format()} en garnison`,
                    chasse ? `${numeral(chasse).format()} en chasse` : "",
                    attaque ? `${numeral(attaque).format()} en attaque` : ""
                ] : []);
            });
        }).catch(() => {});
        return this;
    }
    /**
    * Nombre en version courte : 950, 12,3k, 1,5M (le détail est au survol).
    *
    * @static
    * @method nombreCourt
    */
    static nombreCourt(nombre)
    {
        return Math.abs(nombre) >= 1e15 ? numeral(nombre / 1e15).format("0.[0]") + "P" : numeral(nombre).format("0.[0]a");
    }
    /**
    * Convertit le suffixe d'un champ de ponte (""/1..12) en indice de TEMPS_UNITE / COUT_UNITE
    * (le jeu ne propose pas en ponte les unités 7 et 12 des tables, obtenues par expérience).
    */
    static indiceUnite(suffixe)
    {
        return [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 13, 14][parseInt(suffixe) || 0] ?? 0;
    }
}

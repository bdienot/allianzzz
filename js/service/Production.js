/*
 * service/Production.js
 * Adapté d'un code de GuiEpi (GPL-3.0).
 **********************************************************************/

/**
* Production de ressources : lecture, délais avant d'avoir assez de ressources, remplissage des entrepôts.
*
* @class Production
*/
class Production
{
    /**
    * Lignes du tableau de l'infobulle du terrain de la boîte d'infos, que le jeu écrit dans un script de la page.
    *
    * @return {jQuery|null} lignes (tr), null si l'infobulle est absente ou illisible
    */
    static lignesInfobulle()
    {
        const script = $("script").toArray().map((s) => s.textContent).find((t) => t.includes("#boite_info_tdc") && t.includes("Total par Jour")),
            contenu = script && script.match(/content:\s*"((?:[^"\\]|\\.)*)"/);
        if(!contenu) return null;
        try{ return Dom.parseHtml(JSON.parse(`"${contenu[1]}"`).replace(/<img\b[^>]*>/gi, "")).find("tr"); }catch(e){ return null; }
    }
    /**
    * Production par jour lue dans l'infobulle du terrain (ligne « Total par Jour »).
    *
    * @return {Object|null} {nourriture, materiaux, retour : null}
    */
    static productionParJour()
    {
        const lignes = Production.lignesInfobulle();
        if(!lignes) return null;
        const ligne = lignes.filter((i, tr) => $(tr).text().includes("Total par Jour")),
            valeur = (i) => parseInt(ligne.find(`td:eq(${i})`).text().replace(/[^\d-]/g, "")) || 0;
        return ligne.length ? {nourriture : valeur(1), materiaux : valeur(2), retour : null} : null;
    }
    /**
    * Production par jour calculée depuis la page Ressources, comme le fait son script dans le navigateur :
    * ouvrières des champs « Récoltes » × rendement, plus la champignonnière, moins la consommation de l'armée
    * et le pillage d'un éventuel maître.
    *
    * @param {String} html page Ressources.php
    * @return {Object|null} {nourriture, materiaux, retour (secondes avant le prochain retour des ouvrières)}
    */
    static productionRessources(html)
    {
        const entier = (t) => parseInt(String(t).replace(/\D/g, "")) || 0,
            variable = (regex) => {
                const m = html.match(regex);
                return m ? parseFloat(m[1]) : null;
            },
            page = Dom.parseHtml(html),
            rendement = variable(/sommeN\s*=\s*sommeN\s*\*\s*([\d.]+)/),
            paragraphe = page.find("#nbNourriture").closest("p").text(),
            consommation = paragraphe.match(/armée consomme\s*(\d[\d\s]*)/),
            champignonniere = paragraphe.match(/(\d[\d\s]*?)\s*avec votre champignonni/i);
        if(!rendement || !page.find("#RecolteNourriture").length) return null;
        const nourriture = entier(page.find("#RecolteNourriture").val()) * rendement,
            materiaux = entier(page.find("#RecolteMateriaux").val()) * rendement,
            champi = champignonniere ? entier(champignonniere[1]) : variable(/var champi\s*=\s*([\d.]+)/) || 0,
            pillage = variable(/var pourcentagePillage\s*=\s*([\d.]+)/) || 0;
        return {
            nourriture : nourriture + champi - (consommation ? entier(consommation[1]) : 0) - Math.floor(pillage * (nourriture + champi) / 100),
            materiaux : materiaux - Math.floor(pillage * materiaux / 100),
            retour : variable(/reste\((\d+),\s*["']retour_ouvrieres/)
        };
    }
    /**
    * Production par jour, lue sur Ressources.php (à jour), sinon dans l'infobulle de la boîte d'infos.
    * Gardée 5 minutes pour l'onglet.
    *
    * @param {Boolean} forcer relire Ressources.php même si la valeur est récente
    * @return {Promise<Object|null>}
    */
    static chargerProduction(forcer = false)
    {
        let memo = null;
        try{ memo = JSON.parse(sessionStorage.getItem(Production.CLE)); }catch(e){}
        if(!forcer && memo && Date.now() - memo.t < 5 * 60 * 1000)
            return Promise.resolve({
                nourriture : memo.nourriture,
                materiaux : memo.materiaux,
                // les ouvrières reviennent toutes les 30 minutes : prochain retour après celui mémorisé
                retour : memo.retourA == null ? null : (((memo.retourA - Date.now()) / 1000) % 1800 + 1800) % 1800
            });
        const repli = () => Production.productionParJour();
        return Promise.resolve($.ajax({url : location.origin + "/Ressources.php"}))
            .then((html) => Production.productionRessources(html) || repli(), repli)
            .then((production) => {
                if(production)
                    try{
                        sessionStorage.setItem(Production.CLE, JSON.stringify({t : Date.now(), nourriture : production.nourriture, materiaux : production.materiaux, retourA : production.retour == null ? null : Date.now() + production.retour * 1000}));
                    }catch(e){}
                return production;
            });
    }
    /**
    * Enrichit les infobulles Nourriture / Matériaux de la boîte d'infos : capacité, place libre et production du jour
    * (les dates d'entrepôt plein ou vide ne sont pas reprises ici).
    */
    static enrichirBulleStocks()
    {
        const $bulle = $(`<div id='o_boiteInfoTooltip' class='ui-tooltip ui-corner-all ui-widget-shadow ui-widget ui-widget-content o_ui' role='tooltip' style='display:none;'><div class='ui-tooltip-content'></div></div>`).appendTo("body");
        const texteRemplissage = ({cle, valeur, max}, production) => {
            const prod = production[cle], signe = prod > 0 ? "+" : (prod < 0 ? "−" : ""),
                ligneProd = `Production : ${signe}${numeral(Math.abs(prod)).format()} / jour`;
            return valeur >= max ? `${ligneProd}<br/><b class="o_alerte">Entrepôt plein</b>` : ligneProd;
        };
        $(".tooltip_boite_info").each((i, elt) => {
            const $td = $(elt), original = $td.attr("title") || "", pourcent = original.match(/rempli à (\d+)\s*%/);
            if(!pourcent) return;
            const $val = $td.find(".texte_ligne_boite_info");
            if(!$val.length) return;
            const valeur = numeral($val.text().trim()).value() || 0,
                type = /nourriture/i.test(original) ? "Nourriture" : (/mat[ée]riaux/i.test(original) ? "Matériaux" : null),
                niveau = type === "Nourriture" ? monProfil.niveauConstruction[CONSTR.ENTREPOT_NOURRITURE] : (type === "Matériaux" ? monProfil.niveauConstruction[CONSTR.ENTREPOT_MATERIAUX] : undefined);
            let html, remplissage = null;
            if(Number.isInteger(niveau) && niveau >= 0){
                const max = Couts.capaciteEntrepot(niveau);
                remplissage = {cle : type === "Nourriture" ? "nourriture" : "materiaux", valeur, max};
                html = `<b>${type}</b><br/>Actuel : ${numeral(valeur).format()}<br/>Maximum : ${numeral(max).format()} (${Math.round(valeur / max * 1000) / 10} %)<br/><b class="o_libre">Place libre : ${numeral(Math.max(0, max - valeur)).format()}</b>`;
            }else if(parseInt(pourcent[1]) > 0 && valeur > 0){
                // niveau d'entrepôt inconnu : estimation depuis le pourcentage affiché
                const max = Math.round(valeur / (parseInt(pourcent[1]) / 100));
                html = `<b>${type || "Stock"}</b><br/>Actuel : ${numeral(valeur).format()}<br/>Maximum ≈ ${numeral(max).format()} (${pourcent[1]} %)<br/><b class="o_libre">Place libre ≈ ${numeral(Math.max(0, max - valeur)).format()}</b>`;
            }else
                html = `<b>${type || "Stock"}</b><br/>Actuel : ${numeral(valeur).format()}`;
            // vider le title neutralise l'infobulle du jeu, qui lit cet attribut
            $td.attr("title", "");
            const placer = () => {
                const offset = $td.offset();
                $bulle.css({top : offset.top + $td.outerHeight() / 2 - $bulle.outerHeight() / 2, left : offset.left + $td.outerWidth() + 10});
            };
            $td.on("mouseenter.allianzzzStock", () => {
                $bulle.data("o_survol", elt).find(".ui-tooltip-content").html(html + (remplissage ? `<br/><span class='o_infoRemplissage'><em>Production : calcul…</em></span>` : ""));
                $bulle.show();
                placer();
                if(!remplissage) return;
                Production.chargerProduction().then((production) => {
                    // la souris a pu quitter le stock entre-temps
                    if(!production || $bulle.data("o_survol") !== elt || !$bulle.is(":visible")) return;
                    $bulle.find(".o_infoRemplissage").html(texteRemplissage(remplissage, production));
                    placer();
                }, () => $bulle.find(".o_infoRemplissage").html("<em>Production indisponible</em>"));
            }).on("mouseleave.allianzzzStock", () => {
                $bulle.removeData("o_survol").hide();
            });
        });
    }
}
Production.CLE = "allianzzz_production";

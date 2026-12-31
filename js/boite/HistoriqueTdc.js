/*
 * boite/HistoriqueTdc.js
 * Boîte Historique TDC du bandeau : terrain actuel, variations récentes et derniers événements.
 **********************************************************************/

/**
* Résumé de l'historique TDC enregistré (Historique, StockageHistorique). L'historique complet (graphique, filtres)
* reste dans l'onglet Historique TDC de la synthèse.
*
* @class BoiteTdc
* @extends Boite
* @constructor
*/
class BoiteTdc extends Boite
{
    constructor()
    {
        super("o_boiteTdc", "Historique TDC", `<div id="o_boiteTdcProgression"></div><div id="o_boiteTdcContenu"></div>`);
    }
    /**
    * Variation du terrain depuis une date : butins et chasses réussies moins les vols.
    *
    * @param {Array} entrees entrées de l'historique
    * @param {Number} depuis ms
    * @return {Number}
    */
    static variation(entrees, depuis)
    {
        return entrees.reduce((total, e) => {
            if(new Date(e.date).getTime() < depuis) return total;
            const qte = e.qte || 0;
            if(e.type === "Butin" || (e.type === "Chasse" && e.resultat === "réussie")) return total + qte;
            if(e.type === "Vol") return total - qte;
            return total;
        }, 0);
    }
    /**
    * Affiche la boîte et relit l'historique à chaque ouverture.
    *
    * @method afficher
    */
    afficher()
    {
        const cree = super.afficher();
        // croix de fermeture, branchée à la création
        if(cree) this.event();
        this.charger();
        return cree;
    }
    /**
    * Historique enregistré, affiché tout de suite. Si la messagerie est en cours de lecture, son avancement est affiché
    * au-dessus et l'historique est relu à la fin.
    */
    async charger()
    {
        const zone = $("#o_boiteTdcContenu"), historique = window.historiqueGlobal || new Historique();
        if(historique.progression) Progression.afficher(historique.progression, "#o_boiteTdcProgression", () => this.charger());
        if(!zone.children().length) zone.html("<p>Lecture de l'historique…</p>");
        let entrees;
        try{
            entrees = Object.values(await historique.chargerHistorique()).filter((e) => e && e.date);
        }catch(erreur){
            console.warn("Allianzzz : boîte Historique TDC non affichée", erreur);
            zone.html("<p>L'historique n'a pas pu être lu.</p>");
            return this;
        }
        const maintenant = Date.now(), heure = 3600 * 1000,
            signe = (n) => `<span class="${n > 0 ? "o_green" : (n < 0 ? "o_red" : "")}">${n > 0 ? "+" : ""}${numeral(n).format()} cm²</span>`,
            periodes = [["24 heures", 24], ["7 jours", 24 * 7], ["30 jours", 24 * 30]],
            derniers = entrees.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, BoiteTdc.NB_DERNIERS);
        const lignes = derniers.map((e, i) => {
            const favorable = Historique.estFavorable(e), classe = favorable === true ? "o_green" : (favorable === false ? "o_red" : "");
            return `<tr class="${i % 2 ? "ligne_paire" : ""}"><td>${moment(new Date(e.date)).format("DD/MM HH:mm")}</td><td class="${classe}">${Texte.echapper(e.type)}${e.resultat ? " " + Texte.echapper(e.resultat) : ""}</td>
                <td class="o_right">${e.qte ? numeral(e.qte).format() + " cm²" : ""}</td><td>${Texte.echapper(e.cible || "")}</td></tr>`;
        }).join("");
        zone.html(`<p>Terrain actuel : <strong>${numeral(historique.getTdcActuel()).format()} cm²</strong></p>
            <table class="o_maxWidth o_tdcTable" cellspacing=0><tbody>${periodes.map(([libelle, heures]) => `<tr><td>Sur ${libelle}</td><td class="o_right">${signe(BoiteTdc.variation(entrees, maintenant - heures * heure))}</td></tr>`).join("")}</tbody></table>
            <h3 class="o_marginT15">Derniers événements</h3>
            <table class="o_maxWidth o_tdcTable" cellspacing=0><tbody>${lignes || "<tr><td>Aucun événement enregistré : l'historique se remplit à la lecture des rapports de la messagerie.</td></tr>"}</tbody></table>
            <p class="o_marginT15">${numeral(entrees.length).format()} événement(s) enregistré(s) · <a href="fourmiliere.php#o_historique">Historique complet</a></p>`);
        return this;
    }
}
// nombre de derniers événements affichés
BoiteTdc.NB_DERNIERS = 8;

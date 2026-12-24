/*
 * vue/VueChaine.js
 * Onglet « Chaîne » de la Synthèse : suivi des livraisons de la chaîne de l'alliance, d'après le forum
 * (ForumConvois.historiqueChaine) : convois en cours, demandes de part ouvertes, historique jour par jour.
 */

/**
* Rendu HTML du suivi de la chaîne.
*
* @class VueChaine
*/
class VueChaine
{
    static nb(v)
    {
        return numeral(Math.round(v)).format("0,0");
    }
    static jour(j)
    {
        return moment(j, "YYYY-MM-DD").format("ddd DD/MM");
    }
    static estMoi(pseudo, moi)
    {
        return !!moi && String(pseudo).toLowerCase() === String(moi).toLowerCase();
    }
    /**
    * Ligne d'un convoi : expéditeur, destinataire, bois, type, arrivée.
    */
    static ligneConvoi(c, i, moi, maintenant)
    {
        // heure de Paris (celle du jeu) ; arrivée inconnue : livraison rattrapée d'une version précédente
        const date = (t) => typeof Chaine !== "undefined" ? Chaine.dateHeureParis(t) : moment(t).format("DD/MM à HH[h]mm"),
            arrivee = !c.arrivee ? "arrivée non connue" : c.arrivee > maintenant ? `en route, arrivée ${date(c.arrivee)}` : date(c.arrivee);
        const mien = VueChaine.estMoi(c.donneur, moi) || VueChaine.estMoi(c.destinataire, moi);
        return `<tr class="${i % 2 ? "ligne_paire" : ""}${mien ? " o_mienne" : ""}"><td>${Texte.echapper(c.donneur)}</td><td>${Texte.echapper(c.destinataire)}</td>
            <td class="o_right">${VueChaine.nb(c.bois)}</td><td>${c.type === "direct" ? "Livraison directe" : "Demande de part"}</td><td>${arrivee}</td></tr>`;
    }
    static tableConvois(convois, moi, maintenant, vide)
    {
        if(!convois.length) return `<p class="o_ar_vide">${vide}</p>`;
        return `<table class="o_maxWidth o_livraisonsDirectes" cellspacing=0><thead><tr class="ligne_paire"><th>Expéditeur</th><th>Destinataire</th>
            <th class="o_right">Bois</th><th>Type</th><th>Arrivée</th></tr></thead><tbody>${convois.map((c, i) => VueChaine.ligneConvoi(c, i, moi, maintenant)).join("")}</tbody></table>`;
    }
    /**
    * Convois en route (arrivée à venir).
    */
    static enCours(suivi, moi, maintenant = Date.now())
    {
        const route = suivi.convois.filter((c) => c.arrivee > maintenant).sort((a, b) => a.arrivee - b.arrivee);
        return VueChaine.tableConvois(route, moi, maintenant, "Aucun convoi de la chaîne en route.");
    }
    /**
    * Demandes de part encore ouvertes : demandé, livré, en route, reste.
    */
    static demandesOuvertes(suivi, moi)
    {
        const ouvertes = suivi.demandes.filter((d) => !d.close);
        if(!ouvertes.length) return `<p class="o_ar_vide">Aucune demande de part ouverte.</p>`;
        return `<table class="o_maxWidth o_livraisonsDirectes" cellspacing=0><thead><tr class="ligne_paire"><th>Jour</th><th>Demandeur</th><th class="o_right">Demandé</th>
            <th class="o_right">Livré</th><th class="o_right">En route</th><th class="o_right">Reste</th></tr></thead><tbody>${ouvertes.map((d, i) =>
                `<tr class="${i % 2 ? "ligne_paire" : ""}${VueChaine.estMoi(d.demandeur, moi) ? " o_mienne" : ""}"><td>${VueChaine.jour(d.jour)}</td><td>${Texte.echapper(d.demandeur)}</td>
                <td class="o_right">${VueChaine.nb(d.demande)}</td><td class="o_right">${VueChaine.nb(d.livre)}</td><td class="o_right">${VueChaine.nb(d.route)}</td>
                <td class="o_right${d.reste > 0 ? " o_red" : ""}">${VueChaine.nb(d.reste)}</td></tr>`).join("")}</tbody></table>`;
    }
    /**
    * Historique jour par jour : bois de la chaîne livré ce jour-là (convois arrivés), envoyé et reçu par le joueur, puis
    * le détail des convois arrivés, du plus récent au plus ancien.
    */
    static historique(suivi, moi, maintenant = Date.now())
    {
        // convois arrivés, rangés dans la période (une demande ouverte plus ancienne reste suivie dans « En cours »)
        // une livraison à l'arrivée inconnue (rattrapée d'une version précédente) compte comme arrivée, comme sur la page Commerce
        const arrives = suivi.convois.filter((c) => (!c.arrivee || c.arrivee <= maintenant) && (!suivi.debut || c.jour >= suivi.debut));
        if(!arrives.length) return `<p class="o_ar_vide">Aucun convoi de la chaîne arrivé sur la période.</p>`;
        const jours = [...new Set(arrives.map((c) => c.jour))].sort().reverse();
        const somme = (liste) => liste.reduce((t, c) => t + c.bois, 0);
        const resume = `<table class="o_maxWidth o_livraisonsDirectes" cellspacing=0><thead><tr class="ligne_paire"><th>Jour</th><th class="o_right">Convois</th>
            <th class="o_right">Bois livré</th><th class="o_right">Envoyé par moi</th><th class="o_right">Reçu par moi</th></tr></thead><tbody>${jours.map((j, i) => {
                const duJour = arrives.filter((c) => c.jour === j);
                return `<tr class="${i % 2 ? "ligne_paire" : ""}"><td>${VueChaine.jour(j)}</td><td class="o_right">${duJour.length}</td><td class="o_right">${VueChaine.nb(somme(duJour))}</td>
                    <td class="o_right">${VueChaine.nb(somme(duJour.filter((c) => VueChaine.estMoi(c.donneur, moi))))}</td>
                    <td class="o_right">${VueChaine.nb(somme(duJour.filter((c) => VueChaine.estMoi(c.destinataire, moi))))}</td></tr>`;
            }).join("")}</tbody></table>`;
        const detail = jours.map((j) => `<details class="o_marginT15"><summary>${VueChaine.jour(j)} : ${arrives.filter((c) => c.jour === j).length} convois</summary>
            ${VueChaine.tableConvois(arrives.filter((c) => c.jour === j), moi, maintenant, "")}</details>`).join("");
        return resume + detail;
    }
}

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
        const detail = jours.map((j) => `<details class="o_marginT15"><summary>${VueChaine.jour(j)} : ${((n) => n + (n > 1 ? " convois" : " convoi"))(arrives.filter((c) => c.jour === j).length)}</summary>
            ${VueChaine.tableConvois(arrives.filter((c) => c.jour === j), moi, maintenant, "")}</details>`).join("");
        return resume + detail;
    }
    /**
    * Convois reçus par un joueur, mois par mois et par expéditeur.
    *
    * @param {Array} mois ForumConvois.historiqueJoueur
    */
    static historiqueJoueur(mois, pseudo)
    {
        if(!mois.length) return `<p class="o_ar_vide">Aucun convoi de la chaîne trouvé sur le forum pour ${Texte.echapper(pseudo)}.</p>`;
        const nb = VueChaine.nb, {total, nb : convois, par} = DemandeConvoi.totaux(mois.flatMap((m) => m.par.map((p) => ({donneur : p.de, bois : p.bois, nb : p.nb})))),
            nom = (m) => { const t = moment(m + "-01", "YYYY-MM-DD").format("MMMM YYYY"); return t.charAt(0).toUpperCase() + t.slice(1); },
            table = (entetes, lignes) => `<table class="o_maxWidth o_livraisonsDirectes" cellspacing=0><thead><tr class="ligne_paire">${entetes}</tr></thead><tbody>${lignes.map((l, i) => `<tr class="${i % 2 ? "ligne_paire" : ""}">${l}</tr>`).join("")}</tbody></table>`,
            expediteurs = (liste, somme) => table(`<th>Expéditeur</th><th class="o_right">Convois</th><th class="o_right">Bois</th><th class="o_right">Part</th>`,
                liste.map((p) => `<td>${Texte.echapper(p.de)}</td><td class="o_right">${nb(p.nb)}</td><td class="o_right">${nb(p.bois)}</td><td class="o_right">${somme ? Math.round(p.bois / somme * 100) : 0} %</td>`));
        return `<p><b>${Texte.echapper(pseudo)}</b> : ${nb(total)} bois reçus en ${nb(convois)} ${convois > 1 ? "convois" : "convoi"}</p>
            ${table(`<th>Mois</th><th class="o_right">Convois</th><th class="o_right">Bois reçu</th><th>Suivi</th>`, mois.map((m) => `<td>${nom(m.mois)}</td><td class="o_right">${nb(m.nb)}</td><td class="o_right">${nb(m.total)}</td>
                <td>${m.bilan ? "terminé" : m.partiel ? "partiel" : "en cours"}${m.route ? `, ${nb(m.route)} en route` : ""}</td>`))}
            ${par.length ? `<p class="o_marginT15"><b>Par expéditeur</b></p>${expediteurs(par, total)}` : ""}
            ${mois.length > 1 ? mois.filter((m) => m.par.length).map((m) => `<details class="o_marginT15"><summary>${nom(m.mois)}</summary>${expediteurs(m.par, m.total)}</details>`).join("") : ""}`;
    }
    /**
    * Historique de la page Commerce : un tableau par jour, du plus récent au plus ancien, qui réunit par destinataire sa
    * demande de part et les convois livrés pour elle ou directement. Les convois en route sont dans celui d'aujourd'hui.
    *
    * @param {Object} suivi {debut, convois, demandes} de ForumConvois.historiqueChaine
    * @param {String} moi pseudo du joueur
    * @param {Number} maintenant ms
    * @return {String} HTML
    */
    static historiqueDetaille(suivi, moi, maintenant = Date.now())
    {
        const aujourdhui = Chaine.jour(maintenant), enRoute = (c) => c.arrivee > maintenant, jours = new Map(),
            groupe = (jour, pseudo) => {
                if(!jours.has(jour)) jours.set(jour, new Map());
                const groupes = jours.get(jour), cle = String(pseudo).toLowerCase();
                if(!groupes.has(cle)) groupes.set(cle, {pseudo, demandes : [], convois : []});
                return groupes.get(cle);
            };
        for(const d of suivi.demandes) groupe(d.jour, d.demandeur).demandes.push(d);
        for(const c of suivi.convois)
            if(enRoute(c)) groupe(aujourdhui, c.destinataire).convois.push(c);
            else if(!suivi.debut || c.jour >= suivi.debut) groupe(c.jour, c.destinataire).convois.push(c);
        if(!jours.size) return `<p class="o_ar_vide">Aucun convoi de la chaîne sur la période.</p>`;
        return [...jours.keys()].sort().reverse().map((j) => VueChaine.tableJour(j, [...jours.get(j).values()], moi, maintenant, j === aujourdhui)).join("");
    }
    /**
    * Tableau d'un jour : une ligne par convoi, regroupées par destinataire (les lignes du joueur d'abord), et les totaux.
    */
    static tableJour(jour, groupes, moi, maintenant, estAujourdhui)
    {
        const nb = VueChaine.nb, somme = (liste) => liste.reduce((t, c) => t + c.bois, 0), enRoute = (c) => c.arrivee > maintenant,
            convois = groupes.flatMap((g) => g.convois), route = convois.filter(enRoute), arrives = convois.filter((c) => !enRoute(c)),
            etatDemande = (d) => d.close ? `<span class="o_histoEtat">close</span>`
                : d.reste > 0 ? `<span class="o_histoEtat o_red">reste ${nb(d.reste)}</span>`
                : d.route > 0 ? `<span class="o_histoEtat">en route</span>` : `<span class="o_histoEtat o_green">livrée</span>`;
        groupes.sort((a, b) => VueChaine.estMoi(b.pseudo, moi) - VueChaine.estMoi(a.pseudo, moi) || a.pseudo.localeCompare(b.pseudo));
        const lignes = groupes.map((g) => {
            const pourMoi = VueChaine.estMoi(g.pseudo, moi),
                demande = g.demandes.map((d) => `${nb(d.demande)} ${etatDemande(d)}`).join("<br/>") || `<span class="o_histoEtat">${g.convois.some((c) => c.type === "demande") ? "demande de la veille" : "sans demande"}</span>`,
                tete = (n) => `<td rowspan="${n}" class="o_histoQui${pourMoi ? " o_histoMoi" : ""}">${Texte.echapper(g.pseudo)}</td><td rowspan="${n}" class="o_right">${demande}</td>`;
            if(!g.convois.length) return `<tr class="o_histoGroupe${pourMoi ? " o_mienne" : ""}">${tete(1)}<td colspan="4" class="o_histoAucun">Aucun convoi</td></tr>`;
            return g.convois.sort((a, b) => enRoute(b) - enRoute(a) || (a.arrivee || 0) - (b.arrivee || 0)).map((c, i) => {
                const classes = [i ? "" : "o_histoGroupe", pourMoi || VueChaine.estMoi(c.donneur, moi) ? "o_mienne" : ""].filter(Boolean).join(" ");
                return `<tr class="${classes}">${i ? "" : tete(g.convois.length)}<td${VueChaine.estMoi(c.donneur, moi) ? ` class="o_histoMoi"` : ""}>${Texte.echapper(c.donneur)}</td><td class="o_right">${nb(c.bois)}</td>
                    <td class="o_histoHeure">${c.arrivee ? Chaine.dateHeureParis(c.arrivee) : "inconnue"}</td>
                    <td><span class="o_histoBadge ${enRoute(c) ? "o_histoRoute" : "o_histoArrive"}">${enRoute(c) ? "En route" : "Arrivé"}</span></td></tr>`;
            }).join("");
        }).join("");
        const pour = (cle) => somme(convois.filter((c) => VueChaine.estMoi(c[cle], moi))),
            miens = [["Envoyé par vous", pour("donneur")], ["Pour vous", pour("destinataire")]].filter(([, t]) => t).map(([l, t]) => `${l} : ${nb(t)}`).join(" · "),
            titre = moment(jour, "YYYY-MM-DD").format("dddd D MMMM");
        return `<table class="o_maxWidth o_histoTable" cellspacing=0>
            <caption>${estAujourdhui ? "Aujourd'hui, " : ""}${estAujourdhui ? titre : titre.charAt(0).toUpperCase() + titre.slice(1)}</caption>
            <thead><tr><th>Destinataire</th><th class="o_right">Part demandée</th><th>Expéditeur</th><th class="o_right">Bois</th><th>Arrivée</th><th>État</th></tr></thead>
            <tbody>${lignes}</tbody>
            <tfoot><tr><td colspan="3">Arrivé${miens ? ` <span class="o_histoEtat">${miens}</span>` : ""}</td><td class="o_right">${nb(somme(arrives))}</td><td colspan="2">${route.length ? `En route : ${nb(somme(route))}` : ""}</td></tr></tfoot></table>`;
    }
}

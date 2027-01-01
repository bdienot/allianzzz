/*
 * vue/VueChaine.js
 * Convois de l'alliance (ForumConvois.convois) : onglet « Convois » de la Synthèse et historique de la page Commerce.
 * Un convoi est rangé au jour de son arrivée.
 */

/**
* Rendu HTML du suivi des convois.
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
    * Chargement d'un convoi : son bois, ses pommes s'il en porte.
    */
    static chargement(c)
    {
        return [c.bois || !c.nourriture ? VueChaine.nb(c.bois) : "", c.nourriture ? `${VueChaine.nb(c.nourriture)} pommes` : ""].filter(Boolean).join("<br/>");
    }
    static ligneConvoi(c, i, moi, maintenant)
    {
        // heure de Paris (celle du jeu) ; arrivée inconnue : livraison notée par une version précédente
        const arrivee = !c.arrivee ? "heure non connue" : c.arrivee > maintenant ? `en route, arrivée ${Chaine.dateHeureParis(c.arrivee)}` : Chaine.dateHeureParis(c.arrivee),
            mien = VueChaine.estMoi(c.donneur, moi) || VueChaine.estMoi(c.destinataire, moi);
        return `<tr class="${i % 2 ? "ligne_paire" : ""}${mien ? " o_mienne" : ""}"><td data-t="de">${Texte.echapper(c.donneur)}</td><td data-t="pour">${Texte.echapper(c.destinataire)}</td>
            <td class="o_right">${VueChaine.chargement(c)}</td><td>${arrivee}</td></tr>`;
    }
    static tableConvois(convois, moi, maintenant, vide)
    {
        if(!convois.length) return `<p class="o_ar_vide">${vide}</p>`;
        return `<table class="o_maxWidth o_livraisonsDirectes" cellspacing=0><thead><tr class="ligne_paire"><th>Expéditeur</th><th>Destinataire</th>
            <th class="o_right">Bois</th><th>Arrivée</th></tr></thead><tbody>${convois.map((c, i) => VueChaine.ligneConvoi(c, i, moi, maintenant)).join("")}</tbody></table>`;
    }
    /**
    * Convois en route (arrivée à venir), le prochain d'abord.
    *
    * @param {Array} convois ForumConvois.convois
    */
    static enCours(convois, moi, maintenant = Date.now())
    {
        const route = convois.filter((c) => c.arrivee > maintenant).sort((a, b) => a.arrivee - b.arrivee);
        return VueChaine.tableConvois(route, moi, maintenant, "Aucun convoi en route.");
    }
    /**
    * Historique jour par jour : bois arrivé ce jour-là, envoyé et reçu par le joueur, du plus récent au plus ancien. Un clic
    * sur la ligne d'un jour déplie, juste dessous, le détail de ses convois (VueChaine.brancher). Les jours dépliés le
    * restent quand le tableau est redessiné.
    */
    static historique(convois, moi, maintenant = Date.now())
    {
        const arrives = convois.filter((c) => c.arrivee <= maintenant);
        if(!arrives.length) return `<p class="o_ar_vide">Aucun convoi arrivé sur la période.</p>`;
        const jours = [...new Set(arrives.map((c) => c.jour))].sort().reverse();
        const somme = (liste) => liste.reduce((t, c) => t + c.bois, 0);
        return `<table class="o_maxWidth o_livraisonsDirectes o_parJour" cellspacing=0><thead><tr class="ligne_paire"><th>Jour</th><th class="o_right">Convois</th>
            <th class="o_right">Bois livré</th><th class="o_right">Envoyé par moi</th><th class="o_right">Reçu par moi</th></tr></thead><tbody>${jours.map((j, i) => {
                const duJour = arrives.filter((c) => c.jour === j), ouvert = VueChaine._ouverts.has(j);
                return `<tr class="o_jourLigne${i % 2 ? " ligne_paire" : ""}" data-jour="${j}"><td><span class="o_jourBouton" role="button" tabindex="0" aria-expanded="${ouvert}" title="Afficher ou masquer les convois de ce jour">${VueChaine.jour(j)}</span></td><td class="o_right" data-t="Convois">${duJour.length}</td><td class="o_right" data-t="Bois livré">${VueChaine.nb(somme(duJour))}</td>
                    <td class="o_right" data-t="Envoyé par moi">${VueChaine.nb(somme(duJour.filter((c) => VueChaine.estMoi(c.donneur, moi))))}</td>
                    <td class="o_right" data-t="Reçu par moi">${VueChaine.nb(somme(duJour.filter((c) => VueChaine.estMoi(c.destinataire, moi))))}</td></tr>
                    <tr class="o_jourDetail"${ouvert ? "" : " hidden"}><td colspan="5">${VueChaine.tableConvois(duJour, moi, maintenant, "")}</td></tr>`;
            }).join("")}</tbody></table>`;
    }
    /**
    * Rend dépliables les jours affichés dans un conteneur (VueChaine.historique et VueChaine.historiqueDetaille) : un clic sur la ligne d'un jour (ou
    * Entrée sur sa date) montre ou masque le détail placé dessous. À appeler une fois par conteneur, avant ou après
    * le dessin.
    *
    * @param {jQuery} conteneur élément qui reçoit le tableau
    */
    static brancher(conteneur)
    {
        conteneur.off("click.o_jour").on("click.o_jour", ".o_parJour > tbody > tr.o_jourLigne", (e) => {
            const ligne = $(e.currentTarget), jour = ligne.attr("data-jour"), ouvert = !VueChaine._ouverts.has(jour);
            ouvert ? VueChaine._ouverts.add(jour) : VueChaine._ouverts.delete(jour);
            ligne.find(".o_jourBouton").attr("aria-expanded", String(ouvert));
            ligne.next(".o_jourDetail").prop("hidden", !ouvert);
        }).on("click.o_jour", ".o_histoTable > caption", (e) => {
            // page Convois : un tableau par jour, replié ou déplié par son titre
            const table = $(e.currentTarget).closest("table"), ouvert = table.hasClass("o_histoReplie");
            VueChaine._choix.set(table.attr("data-jour"), ouvert);
            table.toggleClass("o_histoReplie", !ouvert).find(".o_jourBouton").attr("aria-expanded", String(ouvert));
        }).off("keydown.o_jour").on("keydown.o_jour", ".o_jourBouton", (e) => {
            // la date n'est pas un bouton du navigateur (le jeu lui donnerait son style) : Entrée et Espace font le clic
            if(e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            $(e.currentTarget).trigger("click");
        });
    }
    /**
    * Convois reçus par un joueur, mois par mois et par expéditeur.
    *
    * @param {Array} mois ForumConvois.historiqueJoueur
    */
    static historiqueJoueur(mois, pseudo)
    {
        if(!mois.length) return `<p class="o_ar_vide">Aucun convoi trouvé sur le forum pour ${Texte.echapper(pseudo)}.</p>`;
        const nb = VueChaine.nb, {total, nb : convois, par} = DemandeConvoi.totaux(mois.flatMap((m) => m.par.map((p) => ({donneur : p.de, bois : p.bois, nb : p.nb})))),
            nom = (m) => { const t = moment(m + "-01", "YYYY-MM-DD").format("MMMM YYYY"); return t.charAt(0).toUpperCase() + t.slice(1); },
            table = (entetes, lignes) => `<table class="o_maxWidth o_livraisonsDirectes" cellspacing=0><thead><tr class="ligne_paire">${entetes}</tr></thead><tbody>${lignes.map((l, i) => `<tr class="${i % 2 ? "ligne_paire" : ""}">${l}</tr>`).join("")}</tbody></table>`,
            expediteurs = (liste, somme) => table(`<th>Expéditeur</th><th class="o_right">Convois</th><th class="o_right">Bois</th><th class="o_right">Part</th>`,
                liste.map((p) => `<td>${Texte.echapper(p.de)}</td><td class="o_right" data-t="Convois :">${nb(p.nb)}</td><td class="o_right">${nb(p.bois)}</td><td class="o_right">${somme ? Math.round(p.bois / somme * 100) : 0} %</td>`));
        return `<p><b>${Texte.echapper(pseudo)}</b> : ${nb(total)} bois reçus en ${nb(convois)} ${convois > 1 ? "convois" : "convoi"}</p>
            ${table(`<th>Mois</th><th class="o_right">Convois</th><th class="o_right">Bois reçu</th><th>Suivi</th>`, mois.map((m) => `<td>${nom(m.mois)}</td><td class="o_right" data-t="Convois :">${nb(m.nb)}</td><td class="o_right">${nb(m.total)}</td>
                <td>${m.partiel ? "partiel" : m.mois === Chaine.jour().slice(0, 7) ? "en cours" : "complet"}${m.route ? `, ${nb(m.route)} en route` : ""}</td>`))}
            ${par.length ? `<p class="o_marginT15"><b>Par expéditeur</b></p>${expediteurs(par, total)}` : ""}
            ${mois.length > 1 ? mois.filter((m) => m.par.length).map((m) => `<details class="o_marginT15"><summary>${nom(m.mois)}</summary>${expediteurs(m.par, m.total)}</details>`).join("") : ""}`;
    }
    /**
    * Historique de la page Commerce : un tableau par jour d'arrivée, du plus récent au plus ancien. Les convois en route sont
    * dans celui du jour où ils arriveront.
    *
    * @param {Array} convois ForumConvois.convois (ou CommerceConvois.convois)
    * @param {String} moi pseudo du joueur
    * @return {String} HTML
    */
    static historiqueDetaille(convois, moi, maintenant = Date.now())
    {
        if(!convois.length) return `<p class="o_ar_vide">Aucun convoi repéré sur la période.</p>`;
        return [...new Set(convois.map((c) => c.jour))].sort().reverse().map((j) => VueChaine.tableJour(j, convois.filter((c) => c.jour === j), moi, maintenant)).join("");
    }
    /**
    * Tableau d'un jour : une ligne par convoi, regroupées par destinataire (ceux du joueur d'abord) avec son total, puis les
    * totaux du jour et de chaque expéditeur. Le titre replie ou déplie le tableau (VueChaine.brancher) ; replié, il résume
    * le jour. Un jour qui a un convoi en route est déplié d'office.
    */
    static tableJour(jour, convois, moi, maintenant)
    {
        const nb = VueChaine.nb, somme = (liste) => liste.reduce((t, c) => t + c.bois, 0), enRoute = (c) => c.arrivee > maintenant,
            grouper = (cle) => {
                const groupes = new Map();
                for(const c of convois){
                    const k = String(c[cle]).toLowerCase();
                    if(!groupes.has(k)) groupes.set(k, {pseudo : c[cle], convois : []});
                    groupes.get(k).convois.push(c);
                }
                return [...groupes.values()];
            },
            destinataires = grouper("destinataire").sort((a, b) => VueChaine.estMoi(b.pseudo, moi) - VueChaine.estMoi(a.pseudo, moi) || a.pseudo.localeCompare(b.pseudo)),
            expediteurs = grouper("donneur").map((g) => ({pseudo : g.pseudo, bois : somme(g.convois)})).filter((g) => g.bois).sort((a, b) => b.bois - a.bois),
            route = convois.filter(enRoute), arrives = convois.filter((c) => !enRoute(c)), titre = moment(jour, "YYYY-MM-DD").format("dddd D MMMM"),
            proche = {[Chaine.jour(maintenant)] : "Aujourd'hui", [ForumConvois.jourAvant(Chaine.jour(maintenant), -1)] : "Demain"}[jour];
        const lignes = destinataires.map((g) => {
            const pourMoi = VueChaine.estMoi(g.pseudo, moi);
            return g.convois.sort((a, b) => (a.arrivee || 0) - (b.arrivee || 0)).map((c, i) => {
                const parMoi = VueChaine.estMoi(c.donneur, moi), classes = [i ? "" : "o_histoGroupe", pourMoi || parMoi ? "o_mienne" : ""].filter(Boolean).join(" ");
                return `<tr class="${classes}">${i ? "" : `<td rowspan="${g.convois.length}" data-t="Pour" class="o_histoQui${pourMoi ? " o_histoMoi" : ""}">${Texte.echapper(g.pseudo)}${g.convois.length > 1 ? `<br/><span class="o_histoTotal">total ${nb(somme(g.convois))}</span>` : ""}</td>`}
                    <td data-t="de" class="o_histoDe${parMoi ? " o_histoMoi" : ""}">${Texte.echapper(c.donneur)}</td><td data-t="Bois" class="o_right${c.bois ? "" : " o_cVide"}">${c.bois ? nb(c.bois) : "-"}</td><td data-t="Nourriture" class="o_right o_histoPommes${c.nourriture ? "" : " o_cVide"}">${c.nourriture ? nb(c.nourriture) : "-"}</td>
                    <td data-t="arrivée" class="o_histoHeure">${c.arrivee ? Chaine.heureParis(c.arrivee, c.arrivee) : "inconnue"}</td>
                    <td class="o_histoEtat"><span class="o_histoBadge ${enRoute(c) ? "o_histoRoute" : "o_histoArrive"}">${enRoute(c) ? "En route" : "Arrivé"}</span></td></tr>`;
            }).join("");
        }).join("");
        // replié, sauf un jour qui a un convoi en route ; le choix fait au clic l'emporte tant que la page reste ouverte
        const ouvert = VueChaine._choix.has(jour) ? VueChaine._choix.get(jour) : route.length > 0;
        return `<table class="o_maxWidth o_histoTable${ouvert ? "" : " o_histoReplie"}" cellspacing=0 data-jour="${jour}">
            <caption><span class="o_jourBouton" role="button" tabindex="0" aria-expanded="${ouvert}" title="Afficher ou masquer les convois de ce jour">${proche ? `${proche}, ${titre}` : titre.charAt(0).toUpperCase() + titre.slice(1)}</span>
                <span class="o_histoResume">${convois.length} ${convois.length > 1 ? "convois" : "convoi"}, ${nb(somme(convois))} bois</span></caption>
            <thead><tr><th>Destinataire</th><th>Expéditeur</th><th class="o_right">Bois</th><th class="o_right">Nourriture</th><th>Arrivée</th><th>État</th></tr></thead>
            <tbody>${lignes}</tbody>
            <tfoot><tr><td colspan="2">Bois arrivé</td><td class="o_right">${nb(somme(arrives))}</td><td colspan="3">${route.length ? `En route : ${nb(somme(route))}` : ""}</td></tr>
            ${expediteurs.length ? `<tr class="o_histoPar"><td colspan="6">Par expéditeur : ${expediteurs.map((g) => `${Texte.echapper(g.pseudo)} <span>${nb(g.bois)}</span>`).join(", ")}</td></tr>` : ""}</tfoot></table>`;
    }
}
/**
* Jours dépliés dans l'historique de la Synthèse (AAAA-MM-JJ), gardés tant que la page reste ouverte.
*/
VueChaine._ouverts = new Set();
/**
* Jours de l'historique de la page Convois repliés ou dépliés au clic (AAAA-MM-JJ → déplié ?), gardés tant que la page reste ouverte.
*/
VueChaine._choix = new Map();

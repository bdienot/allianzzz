/*
 * vue/VueArmee.js
 * Affichage de l'armée complète : garnison par lieu, troupes en chasse et en attaque, sorties en cours,
 * journal des sorties et évolution. Sert à la page Armee.php (sorties), à la boîte Armée du bandeau et à l'onglet Armée
 * de la synthèse.
 * Données : TroupesDehors (état courant) et StockageArmee (historique). Styles : css/armee.css (préfixe o_ar_).
 **********************************************************************/

/**
* Fonctions d'affichage de l'armée (HTML généré, textes du jeu et du joueur échappés).
*
* @class VueArmee
*/
class VueArmee
{
    /**
    * Colonnes de l'armée complète.
    *
    * @param {Object} compte résultat de TroupesDehors.compter()
    * @return {Array} [{cle, titre, unite, lieu (consommation : 1 = 5 %, 2 = 10 %, 3 = 15 %)}]
    */
    static colonnes(compte)
    {
        const vide = new Array(NB_UNITES).fill(0), lieux = compte.lieux || [compte.garnison || vide, vide, vide];
        return [
            {cle : "terrain", titre : "Terrain", unite : lieux[0], lieu : 1},
            {cle : "dome", titre : "Dôme", unite : lieux[1], lieu : 2},
            {cle : "loge", titre : "Loge", unite : lieux[2], lieu : 3},
            {cle : "chasse", titre : "Chasse", unite : compte.chasse || vide, lieu : 1},
            {cle : "attaque", titre : "Attaque", unite : compte.attaque || vide, lieu : 1},
            {cle : "colonie", titre : "Colonie", unite : compte.colonie || vide, lieu : 1}
        ];
    }
    /**
    * Armée (classe Armee) d'un tableau d'unités.
    */
    static armee(unite)
    {
        const armee = new Armee();
        armee.unite = Array.from({length : NB_UNITES}, (v, i) => parseInt(unite && unite[i]) || 0);
        return armee;
    }
    /**
    * Somme, unité par unité, de plusieurs tableaux.
    */
    static somme(tableaux)
    {
        return tableaux.reduce((total, unite) => total.map((nb, i) => nb + (parseInt(unite && unite[i]) || 0)), new Array(NB_UNITES).fill(0));
    }
    /**
    * Composition en une ligne : « 12 000 JSN, 5 SN » (nom complet au survol).
    *
    * @param {Array|null} unite null : composition inconnue
    * @return {String} HTML
    */
    static composition(unite)
    {
        if(!unite) return "<em class='o_ar_inconnue'>composition inconnue</em>";
        const morceaux = unite.map((nb, i) => nb > 0 ? `<span title="${Texte.echapper(nb > 1 ? NOM_UNITES[i + 1] : NOM_UNITE[i + 1])}">${numeral(nb).format()} ${NOM_RAC_UNITE[i + 1]}</span>` : "").filter(Boolean);
        return morceaux.length ? morceaux.join(", ") : "aucune unité";
    }
    /**
    * Tableau complet : une ligne par unité possédée, une colonne par lieu ou type de sortie, le total,
    * puis les forces et la consommation de chaque colonne.
    *
    * @param {Object} compte résultat de TroupesDehors.compter()
    * @return {String} HTML
    */
    /**
    * Niveau d'une recherche du joueur ; 0 tant qu'il n'a pas été lu (-1 dans le profil).
    */
    static niveau(recherche)
    {
        return Math.max(0, Number(monProfil.niveauRecherche[recherche]) || 0);
    }
    static tableau(compte)
    {
        if(!compte || !compte.garnison) return "<p class='o_ar_vide'>L'armée n'a pas pu être lue.</p>";
        const colonnes = VueArmee.colonnes(compte), total = VueArmee.somme(colonnes.map((c) => c.unite)),
            armees = colonnes.map((c) => VueArmee.armee(c.unite)), armeeTotale = VueArmee.armee(total),
            armes = VueArmee.niveau(RECH.ARMES), bouclier = VueArmee.niveau(RECH.BOUCLIER),
            nombre = (n) => n ? numeral(n).format() : "",
            // lieu de la garnison sans aucune unité : masqué sur téléphone (css/mobile.css) ; chasse, attaque et colonie toujours affichées
            vides = armees.map((a, i) => i > 2 || a.getSommeUnite() ? "" : " o_ar_colVide"),
            // formes courtes (« 123M », « JSN ») : affichées par VueArmee.ajuster quand la largeur manque
            cellule = (n) => n >= 10000 ? `<span class="o_ar_nb" title="${nombre(n)}" data-court="${numeral(n).format(String(n).length % 3 ? "0[.]0a" : "0a")}">${nombre(n)}</span>` : nombre(n),
            ligne = (libelle, valeurs, somme, classe = "") => `<tr class="${classe}"><td class="o_left">${libelle}</td>${valeurs.map((v, i) => `<td class="o_right${vides[i]}">${cellule(v)}</td>`).join("")}<td class="o_right o_gras">${cellule(somme)}</td></tr>`,
            nom = (texte, court) => `<span class="o_ar_nom" data-court="${court}">${Texte.echapper(texte)}</span>`,
            unites = total.map((nb, i) => nb ? ligne(nom(NOM_UNITE[i + 1], NOM_RAC_UNITE[i + 1]), colonnes.map((c) => c.unite[i]), nb) : "").join(""),
            stat = (libelle, valeur) => ligne(libelle, armees.map(valeur), valeur(armeeTotale), "o_ar_stat"),
            consommations = armees.map((a, i) => Math.round(a.getConsommation(colonnes[i].lieu)));
        return `<div class="o_ar_defile"><table class="o_ar_tableau" cellspacing="0">
            <tr class="o_gras o_ar_entete"><td class="o_left">Unités</td>${colonnes.map((c, i) => `<td class="o_right${vides[i]}">${c.titre}</td>`).join("")}<td class="o_right">Total</td></tr>
            ${unites || `<tr><td colspan="${colonnes.length + 2}">Aucune unité.</td></tr>`}
            ${stat(nom("Nombre d'unités", "Unités"), (a) => a.getSommeUnite())}
            ${stat(`${IMG_VIE} ${nom(`Vie (bouclier ${bouclier})`, "Vie")}`, (a) => a.getTotalVie(bouclier))}
            ${stat(`${IMG_ATT} ${nom(`Attaque (armes ${armes})`, "Att.")}`, (a) => a.getTotalAtt(armes))}
            ${stat(`${IMG_DEF} ${nom(`Défense (armes ${armes})`, "Déf.")}`, (a) => a.getTotalDef(armes))}
            ${ligne(`${IMG_POMME} ${nom("Consommation par jour", "/ jour")}`, consommations, consommations.reduce((s, v) => s + v, 0), "o_ar_stat")}
            </table></div>`;
    }
    /**
    * Libellé d'une sortie : « Chasse de 2 000 000 cm² » ou « Attaque de Pseudo (Loge Impériale) ».
    *
    * @return {String} HTML
    */
    static libelleSortie(sortie)
    {
        if(sortie.type === "chasse") return sortie.terrain ? `Chasse de ${numeral(sortie.terrain).format()} cm²` : "Chasse";
        if(sortie.type === "renfort") return "Renforts";
        const lieu = sortie.lieu ? ` (${["Terrain de Chasse", "Fourmilière", "Loge Impériale"][sortie.lieu - 1]})` : "";
        return sortie.cible ? `Attaque de <a href="Membre.php?Pseudo=${encodeURIComponent(sortie.cible)}">${Texte.echapper(sortie.cible)}</a>${lieu}` : "Attaque" + lieu;
    }
    /**
    * Sorties en cours : chasses, attaques, renforts puis armées en colonie, avec le retour, un compte à rebours et la composition.
    * Une sortie sans composition propose de la saisir. À faire suivre de VueArmee.animer.
    *
    * @param {Array} sorties TroupesDehors.sorties()
    * @param {Array} colonies [{nom, unite}] colonies où stationne une armée
    * @return {String} HTML
    */
    static sorties(sorties, colonies = [])
    {
        const stationnees = colonies.length ? `<tr class="o_gras o_ar_titre"><td colspan="4" class="o_left">Armées en colonie (${colonies.length})</td></tr>` + colonies.map((c) => `<tr>
            <td class="o_left">Colonie <a href="Membre.php?Pseudo=${encodeURIComponent(c.nom)}">${Texte.echapper(c.nom)}</a></td>
            <td class="o_left" colspan="2"><a href="colonies.php">Page Colonies</a></td><td class="o_left">${VueArmee.composition(c.unite)}</td></tr>`).join("") : "";
        const bloc = (type, titre) => {
            const duType = sorties.filter((s) => s.type === type);
            if(!duType.length) return "";
            const total = VueArmee.somme(duType.map((s) => s.unite)), inconnues = duType.filter((s) => !s.unite).length;
            return `<tr class="o_gras o_ar_titre"><td colspan="4" class="o_left">${titre} (${duType.length})${duType.length > 1 ? ` — ${[inconnues < duType.length ? VueArmee.composition(total) : "", inconnues ? `${inconnues} inconnue${inconnues > 1 ? "s" : ""}` : ""].filter(Boolean).join(" + ")}` : ""}</td></tr>`
                + duType.map((s) => `<tr data-type="${s.type}" data-id="${parseInt(s.id)}">
                    <td class="o_left">${VueArmee.libelleSortie(s)}</td>
                    <td class="o_left">${type === "chasse" ? "retour" : "arrivée"} ${moment(s.retour).format("ddd D MMM à HH[h]mm")}</td>
                    <td class="o_right"><span id="o_ar_reste_${s.type}_${parseInt(s.id)}" class="o_ar_reste" data-fin="${parseInt(s.retour)}"></span></td>
                    <td class="o_left">${VueArmee.composition(s.unite)}${s.saisie ? " <small>(saisie)</small>" : ""}${s.unite ? "" : " <button type='button' class='o_button o_ar_saisir'>Saisir</button>"}</td>
                    </tr>`).join("");
        };
        if(!sorties.length && !stationnees) return "<p class='o_ar_vide'>Aucune chasse ni attaque en cours.</p>";
        return `<table class="o_ar_sorties" cellspacing="0">${bloc("chasse", "Chasses en cours")}${bloc("attaque", "Attaques en cours")}${bloc("renfort", "Renforts en route")}${stationnees}</table>`;
    }
    /**
    * Fait tenir le tableau de l'armée dans la largeur disponible, y compris quand elle change (onglet affiché, téléphone tourné) :
    * nombres abrégés si les nombres exacts débordent, puis noms abrégés et texte plus petit si cela ne suffit pas.
    *
    * @param {jQuery} racine
    */
    static ajuster(racine)
    {
        if(typeof ResizeObserver === "undefined") return;
        racine.find(".o_ar_defile").each((i, cadre) => {
            const table = cadre.querySelector(".o_ar_tableau");
            let largeur = -1;
            if(!table) return;
            const observateur = new ResizeObserver(() => {
                // rien à refaire si le cadre n'a pas changé et que le tableau y tient toujours
                if(!cadre.clientWidth || (cadre.clientWidth === largeur && table.offsetWidth <= largeur)) return;
                table.classList.remove("o_ar_large", "o_ar_serre");
                for(const classe of ["o_ar_large", "o_ar_serre"])
                    if(table.offsetWidth > cadre.clientWidth) table.classList.add(classe);
                largeur = cadre.clientWidth;
            });
            observateur.observe(cadre);
            // le tableau peut s'élargir seul, au chargement des icônes
            observateur.observe(table);
        });
    }
    /**
    * Lance les comptes à rebours des sorties affichées dans `racine` et branche la saisie des compositions inconnues.
    *
    * @param {jQuery} racine
    * @param {Function} apresSaisie appelée quand une composition a été saisie
    */
    static animer(racine, apresSaisie = () => {})
    {
        VueArmee.ajuster(racine);
        // page Armée et boîte Armée peuvent être ouvertes ensemble : chaque compte à rebours reçoit un id unique,
        // sans quoi le second remplace le premier et l'un des deux reste vide
        racine.find(".o_ar_reste").each((i, elt) => {
            if(!/_n\d+$/.test(elt.id)) elt.id += "_n" + (VueArmee._numeroCompte = (VueArmee._numeroCompte || 0) + 1);
        });
        racine.find(".o_ar_reste").each((i, elt) => Temps.compteARebours(Math.max(0, Math.round((parseInt($(elt).data("fin")) - Date.now()) / 1000)), elt.id));
        // tous les gestionnaires « .o_ar » (clic et touche Entrée) : sans quoi chaque appel en ajoute
        racine.off(".o_ar").on("click.o_ar", ".o_ar_saisir", (e) => {
            const ligne = $(e.currentTarget).closest("tr");
            $(e.currentTarget).replaceWith(`<span class="o_ar_saisie"><input type="text" size="28" placeholder="ex. : 30 000 jsn, 500 sn" title="Unités parties, comme sur un rapport ou la page Armée"/> <button type="button" class="o_button o_ar_valider">OK</button></span>`);
            ligne.find(".o_ar_saisie input").focus();
        }).on("click.o_ar", ".o_ar_valider", (e) => {
            const ligne = $(e.currentTarget).closest("tr"), armee = new Armee();
            armee.parseArmee(ligne.find(".o_ar_saisie input").val());
            if(TroupesDehors.completer(ligne.data("type"), ligne.data("id"), armee.unite)) apresSaisie();
            else Toast.afficher({...TOAST_WARNING, text : "Aucune unité reconnue : écrivez par exemple « 30 000 jsn, 500 sn »."});
        }).on("keydown.o_ar", ".o_ar_saisie input", (e) => {
            if(e.key === "Enter"){ e.preventDefault(); $(e.currentTarget).siblings(".o_ar_valider").click(); }
        });
    }
    /**
    * Pertes d'une sortie lues dans son rapport : « −120 JSN » (armée revenue au survol), ou un tiret sans rapport.
    *
    * @return {String} HTML
    */
    static pertes(sortie)
    {
        if(!sortie.pertes) return `<span class="o_ar_inconnue" title="Rapport pas encore lu">—</span>`;
        const total = sortie.pertes.reduce((s, nb) => s + nb, 0),
            revenue = sortie.apres ? `Armée revenue : ${VueArmee.composition(sortie.apres).replace(/<[^>]+>/g, "")}` : "",
            detail = sortie.pertes.map((nb, i) => nb > 0 ? `${numeral(nb).format()} ${NOM_RAC_UNITE[i + 1]}` : "").filter(Boolean).join(", ");
        if(!total) return `<span class="o_ar_sansPerte" title="${Texte.echapper(revenue)}">aucune</span>`;
        return `<span class="o_ar_perte" title="${Texte.echapper(revenue)}">−${detail}</span>${sortie.echec ? " <small>(échec)</small>" : ""}`;
    }
    /**
    * Bilan des pertes lues dans les rapports : unités perdues en chasse et en attaque, et temps de ponte HOF correspondant.
    *
    * @param {Array} journal
    * @return {String} HTML (vide sans rapport lu)
    */
    static bilanPertes(journal)
    {
        const lus = journal.filter((s) => s.pertes);
        if(!lus.length) return "";
        const partie = (type, libelle) => {
            const duType = lus.filter((s) => s.type === type);
            if(!duType.length) return "";
            const pertes = VueArmee.armee(VueArmee.somme(duType.map((s) => s.pertes)));
            return `<tr><td class="o_left">${libelle} (${duType.length} rapport${duType.length > 1 ? "s" : ""})</td><td class="o_right o_gras" data-t="Unités perdues">${numeral(pertes.getSommeUnite()).format()}</td><td class="o_left">${pertes.getSommeUnite() ? VueArmee.composition(pertes.unite) : ""}</td><td class="o_right" data-t="Temps HOF" title="Temps de ponte des unités perdues, sans Technique de ponte">${pertes.getSommeUnite() ? Temps.intToTime(pertes.getTemps(0)) : ""}</td></tr>`;
        };
        return `<table class="o_ar_sorties o_ar_bilan" cellspacing="0">
            <tr class="o_gras o_ar_entete"><td class="o_left">Pertes lues dans les rapports</td><td class="o_right">Unités</td><td class="o_left">Détail</td><td class="o_right">Temps HOF</td></tr>
            ${partie("chasse", "Chasses")}${partie("attaque", "Attaques")}</table>`;
    }
    /**
    * Journal des sorties terminées, de la plus récente à la plus ancienne.
    *
    * @param {Array} journal StockageArmee.lire().journal
    * @param {String} type "chasse", "attaque" ou "" pour tout
    * @param {Integer} limite nombre de lignes affichées
    * @return {String} HTML
    */
    static journal(journal, type = "", limite = 200)
    {
        const lignes = journal.filter((s) => !type || s.type === type).sort((a, b) => b.retour - a.retour);
        if(!lignes.length) return "<p class='o_ar_vide'>Aucune sortie terminée pour l'instant : le journal se remplit au retour des chasses et des attaques, et avec les rapports de la messagerie.</p>";
        const duree = (s) => s.lancee ? Temps.intToTime(Math.max(0, Math.round((s.retour - s.lancee) / 1000))) : "";
        // dates courtes (JJ/MM/AA) ; seules les colonnes Sortie et Composition passent à la ligne : le tableau tient dans son cadre
        const date = (instant) => moment(instant).format("DD/MM/YY HH[h]mm");
        return `<table class="o_ar_sorties o_ar_journal" cellspacing="0">
            <tr class="o_gras o_ar_entete"><td class="o_left">Sortie</td><td class="o_left">Départ</td><td class="o_left">Fin</td><td class="o_right">Durée</td><td class="o_left">Composition</td><td class="o_left">Pertes</td></tr>
            ${lignes.slice(0, limite).map((s) => `<tr>
                <td class="o_left">${VueArmee.libelleSortie(s)}${s.fin === "annulee" ? " <small class='o_ar_annulee'>annulée</small>" : ""}</td>
                <td class="o_left"${s.lancee ? ` data-t="Départ"` : ""}>${s.lancee ? date(s.lancee) : ""}</td>
                <td class="o_left" data-t="Fin">${date(s.retour)}</td>
                <td class="o_right"${duree(s) ? ` data-t="Durée"` : ""}>${duree(s)}</td>
                <td class="o_left">${VueArmee.composition(s.unite)}</td>
                <td class="o_left"${s.fin === "annulee" ? "" : ` data-t="Pertes"`}>${s.fin === "annulee" ? "" : VueArmee.pertes(s)}</td>
                </tr>`).join("")}
            </table>${lignes.length > limite ? `<p class="o_ar_vide">${numeral(lignes.length - limite).format()} sorties plus anciennes ne sont pas affichées.</p>` : ""}`;
    }
    /**
    * Séries du graphique d'évolution, tirées des photos quotidiennes.
    *
    * @param {Object} photos StockageArmee.lire().photos
    * @return {Array} [{name, yAxis, data : [[t, valeur]]}] (vide sans photo)
    */
    static seriesEvolution(photos)
    {
        const jours = Object.keys(photos).sort();
        if(!jours.length) return [];
        const armes = VueArmee.niveau(RECH.ARMES), bouclier = VueArmee.niveau(RECH.BOUCLIER),
            points = jours.map((jour) => {
                const p = photos[jour], dehors = VueArmee.somme([p.chasse, p.attaque]);
                return {t : p.t, tout : VueArmee.armee(VueArmee.somme([p.terrain, p.dome, p.loge, p.colonie, dehors])), dehors : VueArmee.armee(dehors)};
            }),
            serie = (name, yAxis, valeur, visible = true) => ({name, yAxis, visible, data : points.map((p) => [p.t, valeur(p)])});
        // nombres d'unités à gauche, puissance de toute l'armée (bonus du bouclier et des armes compris) à droite
        return [
            serie("Unités (total)", 0, (p) => p.tout.getSommeUnite()),
            serie("Unités en sortie", 0, (p) => p.dehors.getSommeUnite()),
            serie("Vie de l'armée", 1, (p) => p.tout.getTotalVie(bouclier)),
            serie("Attaque de l'armée", 1, (p) => p.tout.getTotalAtt(armes)),
            serie("Défense de l'armée", 1, (p) => p.tout.getTotalDef(armes))
        ];
    }
    /**
    * Trace l'évolution de l'armée dans l'élément `id`, ou un message s'il n'y a pas assez de photos.
    */
    static tracerEvolution(id, photos)
    {
        const series = VueArmee.seriesEvolution(photos), conteneur = $("#" + id);
        if(!series.length || typeof Chart === "undefined"){
            Graphique.effacer(id);
            conteneur.html("<p class='o_ar_vide'>L'évolution apparaîtra ici : une photo de l'armée est gardée chaque jour où cette page ou la page Armée est ouverte.</p>");
            return;
        }
        // une seule photo : un point par courbe, la ligne viendra avec la photo du lendemain
        if(series[0].data.length < 2)
            conteneur.before(`<p class="o_ar_note o_ar_unePhoto">Une seule photo de l'armée pour l'instant (une par jour) : les courbes apparaîtront à partir de demain.</p>`);
        conteneur.prevAll(".o_ar_unePhoto").slice(series[0].data.length < 2 ? 1 : 0).remove();
        Graphique.tracer(id, {
            hauteur : 380,
            couleurTexte : typeof VueHistorique !== "undefined" ? VueHistorique.couleurTexte() : "#000000",
            x : {},
            axes : [
                {titre : "Nombre d'unités", min : 0, format : (valeur) => numeral(valeur).format("0[.]0a")},
                {titre : "Vie, attaque, défense de l'armée", min : 0, droite : true, format : (valeur) => numeral(valeur).format("0[.]0a")}
            ],
            series : series.map((serie) => ({nom : serie.name, axe : serie.yAxis, masquee : serie.visible === false, points : serie.data})),
            infobulle : {
                groupee : true,
                titre : (instant) => moment(instant).format("dddd D MMM YYYY"),
                ligne : (serie, valeur) => serie.nom + " : " + numeral(valeur).format("0,0")
            }
        });
    }
}

/*
 * vue/VueHistorique.js
 * Onglet « Historique TDC » de la page fourmilière : graphique, statistiques, filtres et tableau des entrées.
 * Issu du découpage de service/Historique.js
 **********************************************************************/

/**
 * Affichage de l'historique TDC (mise en forme : css/historique.css).
 * Les couleurs du thème sont les variables --o-couleur1/2/3 et --o-texte posées par Boite.appliquerTheme() ;
 * les couleurs des séries (VueHistorique.COULEURS) sont posées en variables --o-histo-* sur le conteneur #o_histo.
 *
 * @class VueHistorique
 * @param {Historique} historique - Modèle (statistiques, données du graphique)
 */
class VueHistorique
{
    constructor(historique)
    {
        /**
         * Modèle de l'historique
         */
        this._historique = historique;
        /**
         * Données du graphique préparées par genererHTML, utilisées par creerGraphique
         */
        this._donneesGraphique = null;
        /**
         * Entrées triées (plus récente en premier), et celles retenues par les filtres
         */
        this._entrees = [];
        this._filtrees = [];
        /**
         * Nombre de lignes du tableau affichées (par pages de VueHistorique.TAILLE_PAGE)
         */
        this._nbAffichees = 0;
    }

    /**
     * Génère le HTML pour l'affichage de l'historique TDC
     * (filtres : gestionnaires délégués posés par initialiserFiltres ; le tableau est affiché par pages,
     * l'historique complet restant accessible par « Afficher plus » et par les filtres)
     *
     * @method genererHTML
     * @param {Array} entrees - Entrées d'historique
     * @return {String} HTML de l'historique
     */
    genererHTML(entrees)
    {
        // Trier par date (plus récent en premier), chaque date n'étant lue qu'une fois
        const entreesTriees = entrees.map((entree) => [new Date(entree.date).getTime(), entree])
            .sort((a, b) => b[0] - a[0]).map(([temps, entree]) => entree);
        this._entrees = entreesTriees;
        this._filtrees = entreesTriees;
        this._nbAffichees = 0;
        VueHistorique._active = this;

        let html = `<div id="o_histo" style="${VueHistorique.styleCouleurs()}">
            <h3 class="o_titreCadre">
                📈 Historique TDC
                ${this.genererBoutonOuvrir(`${location.origin}/messagerie.php`)}
            </h3>`;
        // Graphique d'évolution du TDC, statistiques résumées, filtres
        html += this.creerGraphiqueEvolution(entreesTriees);
        html += this.creerStatistiquesResumees(entreesTriees);
        html += this.creerFiltres(entreesTriees);
        // Tableau avec colonnes alignées
        html += `<table id="o_histo_tableau" class="o_histo_tableau">
            <thead>
                <tr>
                    <th class="o_histo_col_type">Type</th>
                    <th class="o_histo_col_cible">Cible</th>
                    <th class="o_histo_col_lieu">Lieu</th>
                    <th>Détails</th>
                    <th class="o_histo_col_qte">Quantité</th>
                </tr>
            </thead>
            <tbody>${this._pageSuivante()}</tbody></table>
            <button id="o_histo_plus" class="o_histo_plus" type="button"${this._resteAfficher() ? "" : " hidden"}>${this._libellePlus()}</button></div>`;
        return html;
    }

    /**
     * HTML des lignes de la page suivante des entrées filtrées
     *
     * @private
     * @method _pageSuivante
     */
    _pageSuivante()
    {
        const page = this._filtrees.slice(this._nbAffichees, this._nbAffichees + VueHistorique.TAILLE_PAGE);
        this._nbAffichees += page.length;
        return page.map((entree) => this.genererLigne(entree)).join("");
    }

    /**
     * Nombre d'entrées filtrées pas encore affichées
     *
     * @private
     * @method _resteAfficher
     */
    _resteAfficher()
    {
        return this._filtrees.length - this._nbAffichees;
    }

    /**
     * Libellé du bouton « Afficher plus » (vide quand tout est affiché : le bouton est alors masqué)
     *
     * @private
     * @method _libellePlus
     */
    _libellePlus()
    {
        if (!this._resteAfficher()) {
            return "";
        }
        return `Afficher plus (${Math.min(this._resteAfficher(), VueHistorique.TAILLE_PAGE).toLocaleString()} sur ${this._resteAfficher().toLocaleString()} restantes)`;
    }

    /**
     * Ajoute la page suivante au tableau (bouton « Afficher plus »)
     *
     * @method afficherPlus
     */
    afficherPlus()
    {
        $("#o_histo_tableau tbody").append(this._pageSuivante());
        this._majBoutonPlus();
    }

    /**
     * Met à jour (ou masque) le bouton « Afficher plus »
     *
     * @private
     * @method _majBoutonPlus
     */
    _majBoutonPlus()
    {
        $("#o_histo_plus").text(this._libellePlus()).prop("hidden", !this._resteAfficher());
    }

    /**
     * Génère un bouton d'ouverture de page (vrai lien, dans un nouvel onglet)
     *
     * @method genererBoutonOuvrir
     */
    genererBoutonOuvrir(url)
    {
        return `<a class="o_histo_ouvrir" href="${url}" target="_blank" rel="noopener">Ouvrir</a>`;
    }

    /**
     * Génère la ligne du tableau d'une entrée
     *
     * @method genererLigne
     * @param {Object} entree - Entrée d'historique (un champ absent vaut 0 / vide)
     * @return {String} HTML de la ligne
     */
    genererLigne(entree)
    {
        const qte = entree.qte || 0;
        const classeType = VueHistorique.CLASSES_TYPE[entree.type] || "o_histo_gris";
        let affichageQte = "";
        let affichageLieu = "";
        switch (entree.type) {
            case "Butin":
            case "Vol":
                affichageQte = qte.toLocaleString() + " cm²";
                break;
            case "Attaque":
            case "Invasion":
                affichageQte = Historique.estFavorable(entree) ? "✓" : "✗";
                affichageLieu = entree.lieu || "";
                break;
            case "Rébellion":
                affichageQte = "✓";
                break;
            case "Chasse":
                affichageQte = qte.toLocaleString() + " cm²";
                affichageLieu = entree.lieu || "";
                break;
            default:
                affichageQte = entree.qte || "";
        }

        // Résultat sous le type : vert si favorable, rouge sinon
        let resultatHtml = "";
        if (entree.resultat && entree.type !== "Butin") {
            const favorable = Historique.estFavorable(entree);
            const classe = favorable === null ? "" : (favorable ? " o_histo_vert" : " o_histo_rouge");
            const icone = favorable === null ? "" : (favorable ? "✓" : "✗");
            resultatHtml = `<br/><span class="o_histo_resultat${classe}">${icone} ${Texte.echapper(entree.resultat)}</span>`;
        }

        return `<tr class="o_histo_ligne" data-type="${Texte.echapper(entree.type)}" data-cible="${Texte.echapper(entree.cible || '')}" data-alliance="${Texte.echapper(entree.alliance || '')}">
            <td class="o_histo_col_type">
                <div class="o_histo_date">${Temps.formaterDateFrancaise(entree.date)}</div>
                <strong class="${classeType}">${Texte.echapper(entree.type)}</strong>
                ${resultatHtml}
            </td>
            <td class="o_histo_col_cible">
                ${entree.cible ? `<a class="o_histo_lien" href="${location.origin}/Membre.php?Pseudo=${encodeURIComponent(entree.cible)}" target="_blank" rel="noopener">${Texte.echapper(entree.cible)}</a>` : '-'}
                ${entree.alliance ? `<br/><a class="o_histo_lien o_histo_lien_alliance" href="${location.origin}/classementAlliance.php?alliance=${encodeURIComponent(entree.alliance)}" target="_blank" rel="noopener">[${Texte.echapper(entree.alliance)}]</a>` : ''}
            </td>
            <td class="o_histo_col_lieu">
                ${Texte.echapper(affichageLieu || '-')}
            </td>
            <td class="o_histo_col_details">
                ${this.genererDetailsAffichage(entree)}
            </td>
            <td class="o_histo_col_qte ${classeType}">
                ${Texte.echapper(affichageQte || '-')}
            </td>
        </tr>`;
    }

    /**
     * Génère l'affichage des détails pour une entrée
     *
     * @method genererDetailsAffichage
     * @param {Object} entree - Entrée d'historique
     * @return {String} HTML des détails
     */
    genererDetailsAffichage(entree)
    {
        const details = [];
        // (le résultat est affiché dans la colonne Type)
        if (entree.troupesAttaque) {
            details.push(`⚔️ Att: ${Texte.echapper(entree.troupesAttaque)}`);
        }
        if (entree.troupesDefense) {
            details.push(`🛡️ Déf: ${Texte.echapper(entree.troupesDefense)}`);
        }
        if (entree.trophees) {
            details.push(`🏆 <span class="${entree.trophees >= 0 ? 'o_histo_vert' : 'o_histo_rouge'}">${entree.trophees >= 0 ? '+' : ''}${Texte.echapper(entree.trophees)}</span> trophées`);
        }
        if (entree.evolutions && entree.evolutions.length > 0) {
            details.push(`📈 ${entree.evolutions.length} évolution(s)`);
        }
        if (entree.nourriturePillee) {
            details.push(`🍯 ${entree.nourriturePillee.toLocaleString()} nourriture`);
        }
        if (entree.materiauxPilles) {
            details.push(`🔨 ${entree.materiauxPilles.toLocaleString()} matériaux`);
        }
        if (entree.dureeTyrannie) {
            details.push(`⏰ ${Texte.echapper(entree.dureeTyrannie)}`);
        }
        if (entree.ressourcesChasse) {
            details.push(`🦌 ${entree.ressourcesChasse.toLocaleString()} nourriture`);
        }
        // Fourmis tuées et ennemis tués (combats)
        if (entree.fourmisTuees) {
            details.push(`💀 ${entree.fourmisTuees.toLocaleString()} fourmis tuées`);
        }
        if (entree.ennemisTues) {
            details.push(`💀 ${entree.ennemisTues.toLocaleString()} ennemis tués`);
        }
        return details.length > 0 ? details.join('<br>') : '-';
    }

    /**
     * Crée les statistiques résumées
     *
     * @method creerStatistiquesResumees
     * @param {Array} entrees - Liste des entrées d'historique
     * @return {String} HTML des statistiques
     */
    creerStatistiquesResumees(entrees)
    {
        const stats = this._historique.getStatistiques(entrees);
        const ratioDefavorable = stats.totalFourmisTuees > 0 && stats.totalEnnemisTues < stats.totalFourmisTuees;
        return `<div class="o_histo_stats">
            <div class="o_histo_stats_grille">

                <!-- Terrain -->
                <div class="o_histo_carte o_histo_carte_vert">
                    <h4>🏞️ Terrain</h4>
                    <div class="o_histo_carte_contenu">
                        <div>Butin: <span class="o_histo_vert">${stats.totalButin.toLocaleString()} cm²</span></div>
                        <div>Vol: <span class="o_histo_rouge">${stats.totalVol.toLocaleString()} cm²</span></div>
                        <div>Chasse: <span class="o_histo_turquoise">${stats.totalChasse.toLocaleString()} cm²</span></div>
                        <div>Solde: <span class="${stats.soldeTotal >= 0 ? 'o_histo_vert' : 'o_histo_rouge'} o_histo_gras">${stats.soldeTotal.toLocaleString()} cm²</span></div>
                    </div>
                </div>

                <!-- Combats -->
                <div class="o_histo_carte o_histo_carte_bleu">
                    <h4>⚔️ Combats</h4>
                    <div class="o_histo_carte_contenu">
                        <div>Attaques: <span class="o_histo_vert">${stats.attaquesReussies}</span>/<span class="o_histo_rouge">${stats.attaquesEchouees}</span> (${stats.attaques} total)</div>
                        <div>Chasses: <span class="o_histo_vert">${stats.chassesReussies}</span>/<span class="o_histo_rouge">${stats.chassesEchouees}</span> (${stats.chasses} total)</div>
                        <div>Invasions: <span class="o_histo_vert">${stats.invasionsRepoussees}</span>/<span class="o_histo_rouge">${stats.invasionsEchouees}</span> (${stats.invasions} total)</div>
                        <div>Rébellions: <span class="o_histo_violet">${stats.rebellions}</span></div>
                        <div>🏆 Trophées: <span class="o_histo_trophee">${stats.totalTrophees}</span></div>
                    </div>
                </div>

                <!-- Pertes et victoires -->
                <div class="o_histo_carte o_histo_carte_rouge">
                    <h4>💀 Pertes & Victoires</h4>
                    <div class="o_histo_carte_contenu">
                        <div>Fourmis tuées: <span class="o_histo_rouge">${stats.totalFourmisTuees.toLocaleString()}</span></div>
                        <div>Ennemis tués: <span class="o_histo_vert">${stats.totalEnnemisTues.toLocaleString()}</span></div>
                        <div>Ratio K/D: <span class="${ratioDefavorable ? 'o_histo_rouge' : 'o_histo_vert'} o_histo_gras">${stats.totalFourmisTuees > 0 ? (stats.totalEnnemisTues / stats.totalFourmisTuees).toFixed(2) : '∞'}</span></div>
                    </div>
                </div>

            </div>
        </div>`;
    }

    /**
     * Crée le cadre du graphique d'évolution du TDC (le graphique est dessiné par creerGraphique)
     *
     * @method creerGraphiqueEvolution
     * @param {Array} entrees - Liste des entrées d'historique
     * @return {String} HTML du cadre
     */
    creerGraphiqueEvolution(entrees)
    {
        if (entrees.length === 0) {
            this._donneesGraphique = null;
            return `<div class="o_histo_vide">
                Aucune donnée disponible pour le graphique
            </div>`;
        }

        // Préparer et stocker les données pour le graphique
        const donneesGraphique = this._historique.preparerDonneesGraphique(entrees);
        this._donneesGraphique = donneesGraphique;

        const tdcActuel = donneesGraphique.tdcActuel;
        const tdcOrigine = donneesGraphique.tdcOrigine;
        const difference = tdcActuel - tdcOrigine;

        // Dates de début et de fin (entrées triées, plus récente en premier)
        // date illisible : pas de période affichée (toISOString lèverait une erreur et viderait l'onglet)
        const formater = (entree) => { const d = new Date(entree && entree.date); return Number.isNaN(d.getTime()) ? "" : Temps.formaterDateFrancaise(d.toISOString()); };
        const dateDebut = formater(entrees[entrees.length - 1]);
        const dateFin = formater(entrees[0]);

        return `
        <div class="o_histo_graphe">
            <h4>
                📈 Évolution du TDC dans le temps
                ${dateDebut && dateFin ? `<br/><span class="o_histo_periode">Du ${dateDebut} au ${dateFin}</span>` : ''}
            </h4>
            <div class="o_histo_resume_tdc">
                <span class="o_histo_vert">TDC actuel: ${numeral(tdcActuel).format('0,0')} cm²</span> |
                <span class="o_histo_gris">TDC d'origine: ${numeral(tdcOrigine).format('0,0')} cm²</span> |
                <span class="${difference >= 0 ? 'o_histo_vert' : 'o_histo_rouge'}">Évolution: ${difference >= 0 ? '+' : ''}${numeral(difference).format('0,0')} cm²</span>
            </div>
            <div id="o_histo_graphique"></div>
        </div>`;
    }

    /**
     * Crée les filtres par type d'événement, cible et alliance
     *
     * @method creerFiltres
     * @param {Array} entrees - Liste des entrées d'historique
     * @return {String} HTML des filtres
     */
    creerFiltres(entrees)
    {
        // Compter les événements par type, par cible et par alliance
        const compteursType = {};
        const compteursCible = {};
        const compteursAlliance = {};
        entrees.forEach(entree => {
            compteursType[entree.type] = (compteursType[entree.type] || 0) + 1;
            if (entree.cible) {
                compteursCible[entree.cible] = (compteursCible[entree.cible] || 0) + 1;
            }
            if (entree.alliance) {
                compteursAlliance[entree.alliance] = (compteursAlliance[entree.alliance] || 0) + 1;
            }
        });
        // options triées par nombre d'événements (décroissant)
        const options = (compteurs) => Object.entries(compteurs).sort((a, b) => b[1] - a[1]).map(([valeur, nb]) => `<option value="${Texte.echapper(valeur)}">${Texte.echapper(valeur)} (${nb})</option>`).join("");
        const types = ["Tous", "Butin", "Vol", "Attaque", "Invasion", "Rébellion", "Chasse"];

        return `<div class="o_histo_filtres">
            <div class="o_histo_filtres_ligne">

                <!-- Filtre par type -->
                <div class="o_histo_filtre">
                    <span class="o_histo_filtre_libelle">Type:</span>
                    <select id="o_histo_filtre_type">${types.map((type) => `<option value="${type}">${type} (${type === "Tous" ? entrees.length : (compteursType[type] || 0)})</option>`).join("")}</select>
                </div>

                <!-- Filtre par cible -->
                <div class="o_histo_filtre">
                    <span class="o_histo_filtre_libelle">Cible:</span>
                    <select id="o_histo_filtre_cible">
                        <option value="Toutes">Toutes (${entrees.length})</option>${options(compteursCible)}</select>
                </div>

                <!-- Filtre par alliance -->
                <div class="o_histo_filtre">
                    <span class="o_histo_filtre_libelle">Alliance:</span>
                    <select id="o_histo_filtre_alliance">
                        <option value="Toutes">Toutes (${entrees.length})</option>${options(compteursAlliance)}</select>
                </div>

                <!-- Bouton de réinitialisation -->
                <div class="o_histo_filtre_reset">
                    <button id="o_histo_reset_filtres" type="button">
                        ↺ Réinitialiser
                    </button>
                </div>

            </div>
        </div>`;
    }

    /**
     * Initialise filtres et graphique, une fois le HTML de genererHTML inséré dans la page
     *
     * @method initialiser
     */
    initialiser()
    {
        this.initialiserFiltres();
        this.creerGraphique();
    }

    /**
     * Pose les gestionnaires délégués des filtres, une seule fois (le HTML de l'historique est régénéré à chaque affichage)
     *
     * @method initialiserFiltres
     */
    initialiserFiltres()
    {
        if (VueHistorique._filtresDelegues) {
            return;
        }
        VueHistorique._filtresDelegues = true;
        $(document).on("change", "#o_histo_filtre_type, #o_histo_filtre_cible, #o_histo_filtre_alliance", () => VueHistorique.appliquerFiltres());
        // Remettre tous les filtres à "Tous/Toutes" et afficher toutes les lignes
        $(document).on("click", "#o_histo_reset_filtres", () => {
            $("#o_histo_filtre_type").val("Tous");
            $("#o_histo_filtre_cible, #o_histo_filtre_alliance").val("Toutes");
            VueHistorique.appliquerFiltres();
        });
        $(document).on("click", "#o_histo_plus", () => {
            if (VueHistorique._active) {
                VueHistorique._active.afficherPlus();
            }
        });
    }

    /**
     * Retient les entrées qui correspondent aux trois filtres et réaffiche la première page du tableau
     * (le filtre porte sur tout l'historique, pas seulement sur les lignes affichées)
     *
     * @method appliquerFiltres
     */
    static appliquerFiltres()
    {
        const vue = VueHistorique._active;
        if (!vue) {
            return;
        }
        const type = $("#o_histo_filtre_type").val();
        const cible = $("#o_histo_filtre_cible").val();
        const alliance = $("#o_histo_filtre_alliance").val();
        vue._filtrees = vue._entrees.filter((entree) => (type === "Tous" || entree.type === type)
            && (cible === "Toutes" || (entree.cible || "") === cible)
            && (alliance === "Toutes" || (entree.alliance || "") === alliance));
        vue._nbAffichees = 0;
        $("#o_histo_tableau tbody").html(vue._pageSuivante());
        vue._majBoutonPlus();
    }

    /**
     * Dessine le graphique d'évolution du TDC dans #o_histo_graphique : la courbe du terrain (segments droits)
     * et les points des butins, vols et chasses.
     *
     * @method creerGraphique
     */
    creerGraphique()
    {
        if (!this._donneesGraphique) {
            return;
        }
        const donnees = this._donneesGraphique, solde = donnees.solde;
        // échelle du terrain calculée sur le solde, avec 5 % de marge (jamais sous zéro)
        // (boucle : Math.min(...valeurs) dépasse la pile sur un très long historique)
        let minY = Infinity, maxY = -Infinity;
        solde.forEach((point) => {
            minY = Math.min(minY, point[1]);
            maxY = Math.max(maxY, point[1]);
        });
        const marge = (maxY - minY) * 0.05 || 1;
        const points = (nom, liste, couleur, symbole, rotation = 0) => ({nom, points: liste, couleur, nuage: true, symbole, rotation});
        Graphique.tracer("o_histo_graphique", {
            couleurTexte: VueHistorique.couleurTexte(),
            x: {titre: "Date", dates: true},
            axes: [{titre: "Terrain (cm²)", min: Math.max(0, minY - marge), max: maxY + marge, format: (valeur) => numeral(valeur).format("0.0a")}],
            series: [
                {nom: "Évolution TDC", points: solde, couleur: VueHistorique.COULEURS.bleu},
                points("Butin", donnees.butin, VueHistorique.COULEURS.vert, "triangle"),
                points("Vol", donnees.vol, VueHistorique.COULEURS.rouge, "triangle", 180),
                points("Chasse", donnees.chasse, VueHistorique.COULEURS.turquoise, "rectRot")
            ],
            infobulle: {
                titre: (instant) => moment(instant).format("dddd D MMM YYYY à HH:mm"),
                ligne: (serie, valeur, point) => VueHistorique.lignesInfobulle(serie, valeur, point)
            }
        });
    }

    /**
     * Lignes de l'infobulle du graphique : détail de l'événement pour un point des séries, solde pour la courbe.
     *
     * @method lignesInfobulle
     * @param {Object} serie série survolée
     * @param {Number} valeur terrain au point survolé
     * @param {Object} point point survolé (avec son événement `entree` pour les butins, vols et chasses)
     * @return {Array} lignes de texte
     */
    static lignesInfobulle(serie, valeur, point)
    {
        const entree = point && point.entree;
        if (!entree) {
            return [serie.nom + " : " + numeral(valeur).format("0,0") + " cm²"];
        }
        const lignes = ["Événement : " + entree.type, "Cible : " + (entree.cible || "N/A")];
        if (entree.alliance) {
            lignes.push("Alliance : " + entree.alliance);
        }
        if (entree.lieu) {
            lignes.push("Lieu : " + entree.lieu);
        }
        lignes.push("Terrain : " + numeral(entree.qte).format("0,0") + " cm²", "TDC après : " + numeral(valeur).format("0,0") + " cm²");
        return lignes;
    }

    /**
     * Variables CSS des couleurs partagées (VueHistorique.COULEURS), posées sur le conteneur #o_histo
     *
     * @method styleCouleurs
     * @return {String} contenu de l'attribut style du conteneur
     */
    static styleCouleurs()
    {
        return Object.entries(VueHistorique.COULEURS).map(([nom, couleur]) => `--o-histo-${nom}: ${couleur};`).join(" ");
    }

    /**
     * Couleur du texte du thème (variable --o-texte posée par Boite.appliquerTheme), noir par défaut
     *
     * @method couleurTexte
     * @return {String}
     */
    static couleurTexte()
    {
        return getComputedStyle(document.documentElement).getPropertyValue("--o-texte").trim() || "#000000";
    }
}
/**
* Couleurs partagées par css/historique.css (variables --o-histo-vert…) et par le graphique.
*/
VueHistorique.COULEURS = {
    vert: "#28a745",
    rouge: "#dc3545",
    turquoise: "#20c997",
    bleu: "#007bff"
};
/**
* Classe de couleur de chaque type d'événement (css/historique.css) ; les autres types sont en gris.
*/
VueHistorique.CLASSES_TYPE = {
    "Butin": "o_histo_vert",
    "Vol": "o_histo_rouge",
    "Attaque": "o_histo_bleu",
    "Invasion": "o_histo_magenta",
    "Rébellion": "o_histo_violet",
    "Chasse": "o_histo_turquoise"
};
/**
* Nombre de lignes du tableau ajoutées à chaque page (« Afficher plus »).
*/
VueHistorique.TAILLE_PAGE = 500;
/**
* Dernière vue générée : celle que pilotent les filtres et le bouton « Afficher plus » (gestionnaires délégués).
*/
VueHistorique._active = null;

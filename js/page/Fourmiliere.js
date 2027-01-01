/*
 * page/Fourmiliere.js
 * Page fourmiliere.php : synthèse de la fourmilière (ressources, évolutions, historique TDC).
 * Affichage seulement : les données sont lues et calculées par SyntheseFourmiliere (service/SyntheseFourmiliere.js).
 * Styles : section « Page fourmilière » de css/allianzzz.css (préfixe o_fm_).
 **********************************************************************/

/**
* Sur fourmiliere.php#o_synthese (ou #o_armee, #o_historique, #o_chaine : onglet ouvert), remplace le contenu de la page par quatre
* onglets ; sans ce marqueur, la page « Ma Fourmilière » du jeu reste intacte. Les onglets : la synthèse (informations, reine, ressources,
* constructions, recherches), l'historique TDC (Historique.afficherDans) et l'armée (état complet, évolution,
* journal des sorties : VueArmee) et la chaîne (suivi des livraisons d'après le forum : VueChaine).
*
* @class PageFourmiliere
*/
class PageFourmiliere
{
    /**
    * Onglet demandé par l'adresse : « synthese », « armee », « historique » ou « chaine » ; null si l'adresse ne demande pas la
    * synthèse (page du jeu). Les anciens liens #armee et #historique restent acceptés.
    *
    * @static
    * @return {String|null}
    */
    static ongletDemande(hash = location.hash)
    {
        const m = String(hash || "").match(/^#(?:o_)?(synthese|armee|historique|chaine)$/);
        return m && (!["synthese", "chaine"].includes(m[1]) || hash.startsWith("#o_")) ? m[1] : null;
    }
    static demandee()
    {
        return PageFourmiliere.ongletDemande() !== null;
    }
    /**
    * Sur fourmiliere.php, passer de la page du jeu à la synthèse (ou l'inverse, ou d'un onglet demandé à un autre par
    * un lien) ne change que la fin de l'adresse : la page est rechargée pour être affichée par la bonne route.
    *
    * @static
    */
    static suivreAdresse()
    {
        let onglet = PageFourmiliere.ongletDemande();
        window.addEventListener("hashchange", () => {
            const nouveau = PageFourmiliere.ongletDemande();
            if(nouveau === onglet) return;
            onglet = nouveau;
            location.reload();
        });
    }
    constructor()
    {
        /**
        * Données affichées.
        *
        * @property synthese
        * @type SyntheseFourmiliere
        */
        this.synthese = new SyntheseFourmiliere();
    }
    /**
    * Affiche les onglets et l'indicateur de chargement, puis la synthèse une fois les données lues.
    *
    * @method executer
    * @return {PageFourmiliere}
    */
    executer()
    {
        $("center").empty().append("<h1>Synthèse de la fourmiliere</h1>");
        this.creerOnglets();
        // onglet demandé par l'adresse (liens des boîtes Armée et Historique TDC du bandeau)
        const onglet = PageFourmiliere.ongletDemande();
        if(onglet !== "synthese") this.afficherOnglet(onglet);
        this.chargerSynthese();
        return this;
    }
    /**
    * Synthèse : les dernières données connues s'affichent tout de suite, puis sont corrigées sur place à mesure que les
    * pages du jeu et l'API sont lues ; l'avancement réel est affiché au-dessus.
    *
    * @method chargerSynthese
    * @return {Promise}
    */
    async chargerSynthese()
    {
        const progression = typeof Progression !== "undefined" ? new Progression() : null,
            empreinte = (s) => JSON.stringify([s.donneesRessources, s.donneesReine, s.donneesConstruction, s.donneesRecherche, s.donneesJoueur]);
        let affichee = "";
        const dessiner = (fini) => {
            const nouvelle = empreinte(this.synthese);
            if(nouvelle !== affichee || fini) this.afficherInfosJoueur(fini);
            affichee = nouvelle;
        };
        try{
            this.synthese.apercu();
            dessiner(false);
        }catch(erreur){
            console.warn("Allianzzz : dernières données de la synthèse non affichées", erreur);
        }
        if(progression) Progression.afficher(progression, "#o_fm_progSynthese");
        try{
            await this.synthese.charger(progression, () => dessiner(false));
            this.synthese.sauvegarder();
        }catch(erreur){
            console.warn("Allianzzz : synthèse non mise à jour", erreur);
        }finally{
            progression?.terminer();
        }
        dessiner(true);
        return this;
    }

    // ========================================
    // ONGLETS
    // ========================================

    /**
    * Crée les onglets Synthèse, TDC, Armée et Convois.
    *
    * @method creerOnglets
    */
    creerOnglets()
    {
        $("center").append(`
            <div class="o_fm_onglets">
                <div class="o_fm_ongletsBarre">
                    <button id="o_fm_onglet_synthese" class="o_fm_onglet o_fm_actif"><span class="o_fm_icone">📊</span> Synthèse</button>
                    <button id="o_fm_onglet_historique" class="o_fm_onglet"><span class="o_fm_icone">📈</span> TDC</button>
                    <button id="o_fm_onglet_armee" class="o_fm_onglet"><span class="o_fm_icone">⚔️</span> Armée</button>
                    <button id="o_fm_onglet_chaine" class="o_fm_onglet"><span class="o_fm_icone">🔗</span> Convois</button>
                </div>
            </div>
            <div id="o_fm_contenuOnglets" class="o_fm_contenu">
                <div id="o_fm_progSynthese" class="o_fm_prog"></div><div id="o_fm_progHistorique" class="o_fm_prog o_fm_cache"></div><div id="o_fm_progArmee" class="o_fm_prog o_fm_cache"></div><div id="o_fm_progChaine" class="o_fm_prog o_fm_cache"></div>
                <div id="o_fm_contenuSynthese"></div>
                <div id="${PageFourmiliere.ID_HISTORIQUE}" class="o_fm_cache"></div>
                <div id="o_fm_contenuArmee" class="o_fm_cache"></div>
                <div id="o_fm_contenuChaine" class="o_fm_cache"></div>
            </div>`);
        ["synthese", "historique", "armee", "chaine"].forEach((onglet) => $("#o_fm_onglet_" + onglet).click(() => this.afficherOnglet(onglet)));
        return this;
    }
    /**
    * Affiche l'onglet choisi ; l'historique et l'armée sont (ré)affichés à chaque ouverture.
    *
    * @method afficherOnglet
    * @param {String} onglet "synthese", "historique" ou "armee"
    */
    afficherOnglet(onglet)
    {
        const contenus = {synthese : "#o_fm_contenuSynthese", historique : "#" + PageFourmiliere.ID_HISTORIQUE, armee : "#o_fm_contenuArmee", chaine : "#o_fm_contenuChaine"};
        for(const cle in contenus){
            $(contenus[cle]).toggle(cle === onglet);
            // chaque onglet a sa progression : celle de la synthèse, lue dans tous les cas, ne se montre que dans le sien
            $("#o_fm_prog" + cle[0].toUpperCase() + cle.slice(1)).toggle(cle === onglet);
            $("#o_fm_onglet_" + cle).toggleClass("o_fm_actif", cle === onglet);
        }
        this._onglet = onglet;
        if(onglet === "historique") this.afficherHistoriqueTDC();
        if(onglet === "armee") this.afficherArmee();
        if(onglet === "chaine") this.afficherChaine();
        return this;
    }
    /**
    * Affiche l'onglet Convois : convois de l'alliance en route et historique des derniers jours,
    * d'après le forum de l'alliance (lecture seule).
    *
    * @method afficherChaine
    * @param {Number} jours période de l'historique (7, 14 ou 30 jours)
    */
    afficherChaine(jours = this._joursChaine || 7)
    {
        const conteneur = $("#o_fm_contenuChaine");
        if(typeof ForumConvois === "undefined" || typeof VueChaine === "undefined") return this;
        this._joursChaine = jours;
        VueChaine.brancher(conteneur);
        // seule la dernière lecture demandée s'affiche (clics rapides sur 7 / 14 / 30 jours ou Actualiser)
        const jeton = this._jetonChaine = (this._jetonChaine || 0) + 1, debut = ForumConvois.jourAvant(Chaine.jour(), jours - 1);
        const moi = typeof monProfil !== "undefined" && monProfil ? monProfil.pseudo : "", maintenant = Date.now(),
            periode = (n) => `<button type="button" class="o_button o_ar_filtre o_ch_periode${jours === n ? " o_ar_filtreActif" : ""}" aria-pressed="${jours === n}" data-jours="${n}">${n} jours</button>`,
            remplir = (convois) => {
                if(this._joueurChaine) this._joueurChaine.detach();
                conteneur.html(`
                    <div class="o_fm_bloc o_ar_bloc"><h3>🚚 En cours</h3>${VueChaine.enCours(convois, moi, maintenant)}</div>
                    <div class="o_fm_bloc o_ar_bloc"><h3>📜 Historique</h3><p class="o_ar_filtres"><span class="o_segments">${periode(7)}${periode(14)}${periode(30)}</span></p>
                        ${VueChaine.historique(convois, moi, maintenant)}
                        <p class="o_ar_note">D'après le forum de l'alliance : tous les convois entre membres repérés grâce à l'extension de l'expéditeur ou du
                        destinataire. Un convoi est rangé au jour de son arrivée. Les vôtres sont en gras.
                        · <button type="button" id="o_ch_actualiser" class="o_button">Actualiser</button></p></div>`);
                $("#o_ch_actualiser").click(() => this.afficherChaine());
                conteneur.find(".o_ch_periode").click((e) => this.afficherChaine(Number($(e.currentTarget).data("jours"))));
                conteneur.append(this._joueurChaine = this._joueurChaine || this._blocJoueur(convois, moi));
            };
        // historique par joueur déjà affiché : retiré le temps de la mise à jour, puis remis tel quel
        if(this._joueurChaine) this._joueurChaine.detach();
        // affichage immédiat des données en cache
        const apercu = ForumConvois.convoisEnCache(debut, maintenant), forum = new ForumConvois(), progression = forum.progression = new Progression();
        Progression.afficher(progression, "#o_fm_progChaine");
        if(apercu.length) remplir(apercu);
        else conteneur.html("<p class='o_ar_vide'>Lecture des convois sur le forum…</p>");
        forum.convois(debut, "", maintenant).then((convois) => {
            if(jeton !== this._jetonChaine) return;
            if(!convois){
                conteneur.html(`<p class='o_ar_vide'>La section « ${ForumConvois.NOM_SECTION} » n'existe pas encore sur le forum : aucun convoi à suivre.</p>`);
                return;
            }
            remplir(convois);
            if(forum.incomplet) conteneur.prepend("<p class='o_ar_vide'>Un sujet du forum n'a pas pu être lu : l'historique est incomplet.</p>");
        }).catch((erreur) => {
            if(jeton !== this._jetonChaine) return;
            console.warn("Allianzzz : onglet Convois non affiché", erreur);
            // les derniers convois connus restent affichés
            if(!apercu.length) conteneur.empty();
            conteneur.prepend("<p class='o_ar_vide'>Le forum n'a pas pu être lu (erreur réseau ou session expirée). Rechargez la page pour réessayer.</p>");
        }).finally(() => progression.terminer());
        return this;
    }
    /**
    * Bloc « Historique par joueur » de l'onglet Convois : rien n'est lu avant le clic sur « Afficher ».
    */
    _blocJoueur(convois, moi)
    {
        const membres = typeof Alliance !== "undefined" && Alliance.membresActuels ? Object.keys(Alliance.membresActuels() || {}) : [], pseudos = new Map();
        for(const p of [moi, ...membres, ...convois.map((c) => c.destinataire)]) if(p && !pseudos.has(p.toLowerCase())) pseudos.set(p.toLowerCase(), p);
        const bloc = $(`<div id="o_ch_joueur" class="o_fm_bloc o_ar_bloc"><h3>👤 Historique par joueur</h3>
            <p class="o_ar_filtres"><select id="o_ch_pseudo" aria-label="Joueur">${[...pseudos.values()].sort((a, b) => a.localeCompare(b)).map((p) =>
                `<option value="${Texte.echapper(p)}"${VueChaine.estMoi(p, moi) ? " selected" : ""}>${Texte.echapper(p)}</option>`).join("")}</select>
                <button type="button" id="o_ch_joueurAfficher" class="o_button">Afficher</button></p>
            <div id="o_ch_joueurResultat"></div>
            <p class="o_ar_note">Le bois reçu par un joueur, d'après tous les journaux de livraisons du forum. Un mois terminé n'est lu qu'une fois.
            « Partiel » : un sujet du forum n'a pas pu être lu.</p></div>`);
        bloc.find("#o_ch_joueurAfficher").click(async (e) => {
            const bouton = $(e.currentTarget).prop("disabled", true), pseudo = bloc.find("#o_ch_pseudo").val(), resultat = bloc.find("#o_ch_joueurResultat"),
                // demandé par un clic : passe avant les lectures de la synthèse
                forum = new ForumConvois(null, {priorite : true}), progression = forum.progression = new Progression();
            resultat.html("<p class='o_ar_vide'>Lecture de l'historique sur le forum…</p>");
            Progression.afficher(progression, resultat);
            let html;
            try{
                const mois = await forum.historiqueJoueur(pseudo);
                html = mois ? VueChaine.historiqueJoueur(mois, pseudo) : "<p class='o_ar_vide'>La section des convois n'existe pas encore sur le forum.</p>";
            }catch(erreur){
                console.warn("Allianzzz : historique du joueur non affiché", erreur);
                html = "<p class='o_ar_vide'>Le forum n'a pas pu être lu (erreur réseau ou session expirée). Réessayez.</p>";
            }
            progression.terminer();
            resultat.html(html);
            bouton.prop("disabled", false);
        });
        return bloc;
    }
    /**
    * Affiche l'onglet Armée : état complet (garnison par lieu, chasses, attaques), sorties en cours,
    * évolution (photos quotidiennes) et journal des sorties terminées. La dernière armée connue s'affiche tout de suite, puis
    * est corrigée sur place une fois les pages du jeu lues ; l'avancement réel est affiché au-dessus.
    *
    * @method afficherArmee
    * @param {Boolean} forcer relire les pages du jeu
    * @return {Promise<PageFourmiliere>}
    */
    async afficherArmee(forcer = false)
    {
        const conteneur = $("#o_fm_contenuArmee");
        if(typeof TroupesDehors === "undefined" || typeof VueArmee === "undefined") return this;
        // seule la dernière lecture demandée s'affiche
        const tour = this._tourArmee = (this._tourArmee || 0) + 1, progression = new Progression();
        let fini = false, compte = null;
        if(!conteneur.children().length) conteneur.html("<p class='o_ar_vide'>Lecture de l'armée…</p>");
        Progression.afficher(progression, "#o_fm_progArmee");
        const vide = {journal : [], photos : {}}, historique = StockageArmee.lire().catch((erreur) => {
            console.warn("Allianzzz : journal de l'armée non lu", erreur);
            return vide;
        });
        // dernière armée connue, affichée tout de suite puis corrigée sur place
        const apercu = Promise.all([TroupesDehors.apercu(), historique]).then(([connue, h]) => {
            if(connue && !fini && tour === this._tourArmee) this._dessinerArmee(connue, h, "mise à jour en cours…");
            return connue;
        }).catch((erreur) => {
            console.warn("Allianzzz : dernière armée connue non affichée", erreur);
            return null;
        });
        try{
            compte = await TroupesDehors.compter(forcer, progression);
        }catch(erreur){
            console.warn("Allianzzz : onglet Armée non mis à jour", erreur);
        }finally{
            fini = true;
            progression.terminer();
        }
        const lue = compte && compte.garnison, connue = lue ? null : await apercu;
        if(tour !== this._tourArmee) return this;
        // le journal est relu : la lecture des pages peut y avoir ajouté une photo
        if(lue) this._dessinerArmee(compte, await StockageArmee.lire().catch(() => historique));
        else if(connue) this._dessinerArmee(connue, await historique, "l'armée n'a pas pu être lue, réessayez plus tard");
        else conteneur.html("<p class='o_ar_vide'>L'armée n'a pas pu être lue. Rechargez la page pour réessayer.</p>");
        return this;
    }
    /**
    * @param {Object} compte TroupesDehors.compter ou apercu
    * @param {Object} historique StockageArmee.lire
    * @param {String} etat "" pour une armée à jour, sinon ce qu'il en est de la mise à jour
    */
    _dessinerArmee(compte, historique, etat = "")
    {
        this._armeeDessinee = [compte, historique, etat];
        const conteneur = $("#o_fm_contenuArmee"), filtre = this._filtreJournal || "", enCours = /en cours/.test(etat),
            bouton = (type, libelle) => `<button type="button" class="o_button o_ar_filtre${filtre === type ? " o_ar_filtreActif" : ""}" aria-pressed="${filtre === type}" data-type="${type}">${libelle}</button>`;
        conteneur.html(`
            <div class="o_fm_bloc o_ar_bloc"><h3>⚔️ Armée complète</h3>${VueArmee.tableau(compte)}
                <p class="o_ar_pied">${compte.lu ? `Lue ${moment(compte.lu).fromNow()}` : "Lecture incomplète"}${etat ? ", " + etat : ""} · <button type="button" id="o_ar_actualiser" class="o_button">Actualiser</button> · <a href="Armee.php">Page Armée</a></p></div>
            <div class="o_fm_bloc o_ar_bloc"><h3>🏹 Sorties en cours</h3>${VueArmee.sorties(compte.sorties, compte.colonies)}</div>
            <div class="o_fm_bloc o_ar_bloc"><h3>📈 Évolution</h3><div id="o_ar_graphique"></div>
                <p class="o_ar_note">À gauche, le nombre d'unités : toute l'armée, et la part en chasse ou en attaque. À droite, la vie,
                l'attaque et la défense de toute l'armée, bonus du bouclier et des armes compris (comme dans le tableau ci-dessus).
                Un clic sur un nom de la légende affiche ou masque sa courbe.</p></div>
            <div class="o_fm_bloc o_ar_bloc"><h3>📜 Journal des sorties (${historique.journal.length})</h3>
                <p class="o_ar_filtres"><span class="o_segments">${bouton("", "Tout")}${bouton("chasse", "Chasses")}${bouton("attaque", "Attaques")}</span></p>
                ${VueArmee.bilanPertes(historique.journal.filter((s) => !filtre || s.type === filtre))}
                ${VueArmee.journal(historique.journal, filtre)}
                <p class="o_ar_note">Les pertes sont lues dans les rapports de chasse et de combat, au fil de l'analyse de la messagerie (au plus toutes les 15 minutes).</p></div>`);
        VueArmee.animer(conteneur, () => this.afficherArmee());
        VueArmee.tracerEvolution("o_ar_graphique", historique.photos);
        // une saisie commencée maintenant serait effacée par la mise à jour
        conteneur.find(".o_ar_saisir, #o_ar_actualiser").prop("disabled", enCours);
        $("#o_ar_actualiser").click(() => this.afficherArmee(true));
        conteneur.find(".o_ar_filtre").click((e) => {
            // filtre du journal : mêmes données redessinées, sans rien relire
            this._filtreJournal = $(e.currentTarget).data("type");
            this._dessinerArmee(...this._armeeDessinee);
        });
    }
    /**
    * Affiche l'historique TDC dans son onglet (instance globale si content.js l'a créée).
    *
    * @method afficherHistoriqueTDC
    */
    afficherHistoriqueTDC()
    {
        const historique = window.historiqueGlobal || new Historique();
        // messagerie en cours de lecture : son avancement est affiché, et l'historique est relu à la fin
        if(historique.progression && typeof Progression !== "undefined")
            Progression.afficher(historique.progression, "#o_fm_progHistorique", () => { if(this._onglet === "historique") this.afficherHistoriqueTDC(); });
        historique.afficherDans("#" + PageFourmiliere.ID_HISTORIQUE)
            .catch((erreur) => console.warn("Allianzzz : erreur lors de l'affichage de l'historique :", erreur));
        return this;
    }

    // ========================================
    // SYNTHÈSE
    // ========================================

    /**
    * Affiche la synthèse : informations générales et reine, ressources, constructions et recherches.
    *
    * @method afficherInfosJoueur
    * @param {Boolean} fini lecture terminée : le message sur l'origine des données est affiché
    */
    afficherInfosJoueur(fini = true)
    {
        const synthese = this.synthese, niveauGlobal = (niveau) => `<div class="o_fm_niveauGlobal">Niveau global: ${niveau}</div>`;
        $("#o_fm_contenuSynthese").html(`
            <div id="bloc-infos-joueur" class="o_fm_bloc o_fm_ombre">
                <div class="o_fm_grille o_fm_grilleHaut">
                    ${this._cadre("o_mini_icone_info", "Informations Générales", "fourmiliere.php", this.genererInfosGenerales())}
                    ${this._cadre("o_mini_icone_ponte", "Reine", "Reine.php", this.genererBlocReine())}
                </div>
                <div class="o_fm_rangee">
                    ${this._cadre("o_mini_icone_ressources", "Ressources", "Ressources.php", `<div class="o_fm_marge">${this.genererTableauRessourcesComplet()}</div>`)}
                </div>
                <div class="o_fm_grille">
                    ${this._cadre("o_mini_icone_construction", "Constructions", "construction.php", niveauGlobal(synthese.niveauConstruction()) + `<div>${this.genererListeConstructions()}</div>`)}
                    ${this._cadre("o_mini_icone_recherche", "Laboratoire", "laboratoire.php", niveauGlobal(synthese.niveauTechnologique()) + `<div>${this.genererListeRecherches()}</div>`)}
                </div>
            </div>`);
        $("#o_fm_contenuSynthese .o_fm_jaugeRemplie").each((i, jauge) => { jauge.style.width = jauge.dataset.largeur + "%"; });
        if(fini) this.afficherMessageDonnees();
        return this;
    }
    /**
    * Cadre de la synthèse : titre avec icône et lien vers la page du jeu, puis contenu.
    *
    * @private
    * @method _cadre
    * @param {String} icone classe de la mini icône (mini_icone_…)
    * @param {String} titre
    * @param {String} page page du jeu ouverte par le lien « Ouvrir »
    * @param {String} contenu HTML
    * @return {String} HTML
    */
    _cadre(icone, titre, page, contenu)
    {
        return `
            <div class="o_fm_cadre">
                <h3 class="o_titreCadre">
                    <div class="${icone}"></div> ${titre}
                    <a class="o_fm_ouvrir" href="${location.origin}/${page}" target="_blank">Ouvrir</a>
                </h3>
                ${contenu}
            </div>`;
    }
    /**
    * Tableau des informations générales : profil, données de l'API, serveur et Compte+.
    *
    * @method genererInfosGenerales
    * @return {String} HTML
    */
    genererInfosGenerales()
    {
        const joueur = this.synthese.donneesJoueur, lignes = [
            ["Pseudo", monProfil.pseudo],
            ["ID", monProfil.id],
            ["Position", `(${monProfil.x}, ${monProfil.y})`],
            ["Alliance", joueur?.alliance || Jeu.alliance || "Aucune"],
            ["État", joueur?.etat || "N/A"],
            ["Colonies", joueur?.colonies || "N/A"],
            ["Terrain", joueur?.terrain || "N/A"],
            ["Fourmilière", joueur?.fourmilière || "N/A"],
            ["Technologie", joueur?.technologie || "N/A"],
            ["Combat", joueur?.combat || "N/A"],
            ["Serveur", Donnees.serveur],
            ["Compte Plus", Jeu.comptePlus ? "✅ Actif" : "❌ Inactif"]
        ];
        return `<table class="o_fm_table o_fm_infos">${lignes.map(([libelle, valeur]) => `<tr><td>${libelle}:</td><td>${Texte.echapper(String(valeur))}</td></tr>`).join("")}</table>`;
    }
    /**
    * Message sous la synthèse : données lues sur les pages du jeu, ou données estimées.
    *
    * @method afficherMessageDonnees
    */
    afficherMessageDonnees()
    {
        const ressources = this.synthese.donneesRessources;
        $("#o_fm_contenuSynthese").append(!ressources || !Object.keys(ressources).length
            ? `<div class="o_fm_message o_fm_messageEstime">⚠️ <strong>Données estimées</strong> - Utilisation des calculs par défaut (données réelles non disponibles)</div>`
            : `<div class="o_fm_message o_fm_messageReel">✅ <strong>Données réelles</strong> - ${this.synthese.donneesReelles().join(", ")} récupérées depuis la page</div>`);
        return this;
    }

    // ========================================
    // CONSTRUCTIONS ET RECHERCHES
    // ========================================

    /**
    * @method genererListeConstructions
    * @return {String} HTML
    */
    genererListeConstructions()
    {
        return this.genererListeActivites(this.synthese.donneesConstruction, CONSTRUCTION, monProfil.niveauConstruction);
    }
    /**
    * @method genererListeRecherches
    * @return {String} HTML
    */
    genererListeRecherches()
    {
        return this.genererListeActivites(this.synthese.donneesRecherche, RECHERCHE, monProfil.niveauRecherche);
    }
    /**
    * Liste des constructions ou des recherches lues sur la page du jeu (l'évolution en cours en rouge),
    * à défaut les noms et niveaux connus du profil.
    *
    * @method genererListeActivites
    * @param {Object} donnees {encours, liste} de SyntheseFourmiliere
    * @param {Array} noms CONSTRUCTION ou RECHERCHE
    * @param {Array} niveaux niveaux du profil
    * @return {String} HTML
    */
    genererListeActivites(donnees, noms, niveaux)
    {
        let lignes;
        if(donnees?.liste?.length > 0){
            const encours = donnees.encours?.encours;
            lignes = donnees.liste.filter((ligne) => ligne.titre && ligne.titre.trim() !== "").map((ligne) => {
                const enCours = !!encours && ligne.titre.includes(encours);
                return this._ligneActivite(ligne.titre, ligne.niveau, enCours ? `---> Niveau ${ligne.niveau + 1} terminé le ${donnees.encours.fin_encours}` : ligne.infos || `Niveau actuel: ${ligne.niveau}`, enCours);
            });
        }else
            lignes = noms.map((nom, i) => this._ligneActivite(nom, niveaux[i] || 0, `Niveau actuel: ${niveaux[i] || 0}`, false));
        return `<table class="o_fm_table o_fm_activites"><tbody>${lignes.join("")}</tbody></table>`;
    }
    /**
    * Ligne d'une construction ou d'une recherche : nom, jauge de niveau et information.
    *
    * @private
    * @method _ligneActivite
    * @param {String} titre
    * @param {Integer} niveau
    * @param {String} infos
    * @param {Boolean} enCours évolution en cours (en rouge)
    * @return {String} HTML
    */
    _ligneActivite(titre, niveau, infos, enCours)
    {
        const classe = enCours ? "o_fm_enCours" : (niveau > 0 ? "o_fm_construit" : "o_fm_absent");
        return `
            <tr class="${classe}">
                <td colspan="3">
                    <div class="o_fm_activiteTete">
                        <div class="o_fm_activiteNom">${Texte.echapper(titre)}</div>
                        <div class="o_fm_activiteJauge">${this.genererJaugeNiveau(niveau)}</div>
                    </div>
                    <div class="o_fm_activiteInfos">${Texte.echapper(infos)}</div>
                </td>
            </tr>`;
    }

    // ========================================
    // RESSOURCES
    // ========================================

    /**
    * Tableau des ressources : stocks et jauges, production, délai avant entrepôt plein, ouvrières,
    * détail de la production et solde. « ? » pour une valeur que la page ne donne pas.
    *
    * @method genererTableauRessourcesComplet
    * @return {String} HTML
    */
    genererTableauRessourcesComplet()
    {
        const bilan = this.synthese.bilanRessources(), n = bilan.nourriture, m = bilan.materiaux,
            nombre = (valeur, signe = "") => valeur === null ? "?" : signe + numeral(valeur).format("0,0"),
            signe = (valeur) => valeur === null || valeur < 0 ? "" : "+",
            couleur = (classe, positif) => positif ? classe : "o_fm_negatif",
            plein = (r) => [couleur(r === n ? "o_fm_n" : "o_fm_m", r.joursAvantPlein !== 0), PageFourmiliere.delaiAvantPlein(r.joursAvantPlein)],
            // lignes de l'infobulle autres que terrain, champignonnière et armée (tribut d'une colonie…), si le jeu en affiche
            autres = n.autres || m.autres ? this._ligneRessource("Autres (tribut…)", [couleur("o_fm_n", n.autres >= 0), nombre(n.autres, signe(n.autres))], [couleur("o_fm_m", m.autres >= 0), nombre(m.autres, signe(m.autres))]) : "";
        return `
            <table class="o_fm_ressources">
                <thead>
                    <tr>
                        <td>Stock</td>
                        <td><img src="images/icone/icone_pomme.png" height="18">${this.genererJaugeStock(n.stock, n.capacite, n.pourcentage)}</td>
                        <td><img src="images/icone/icone_bois.gif" height="18">${this.genererJaugeStock(m.stock, m.capacite, m.pourcentage)}</td>
                    </tr>
                </thead>
                <tbody>
                    ${this._ligneRessource("Production quotidienne", ["o_fm_n", nombre(n.production, "+")], ["o_fm_m", nombre(m.production, "+")])}
                    ${this._ligneRessource("Entrepôt plein dans...", plein(n), plein(m))}
                    ${this._ligneRessource("Ouvrières affectées", ["o_fm_n", nombre(n.ouvrieres)], ["o_fm_m", nombre(m.ouvrieres)])}
                    ${this._ligneRessource("Production terrain", ["o_fm_n", nombre(n.terrain, "+")], ["o_fm_m", nombre(m.terrain, "+")])}
                    ${this._ligneRessource("Champignonnière", ["o_fm_n", nombre(bilan.champignonniere, "+")], ["", "-"])}
                    ${this._ligneRessource("Consommation armée", ["o_fm_negatif", nombre(bilan.consommation, "-")], ["", "-"])}
                    ${autres}
                    ${this._ligneRessource("Solde net", [couleur("o_fm_n", n.solde === null || n.solde >= 0), nombre(n.solde, signe(n.solde))], [couleur("o_fm_m", m.solde === null || m.solde >= 0), nombre(m.solde, signe(m.solde))], "o_fm_solde")}
                </tbody>
            </table>`;
    }
    /**
    * Délai avant que l'entrepôt soit plein, au solde net : « Plein », « Jamais » (solde nul ou négatif),
    * en heures sous un jour, avec une décimale sous dix jours.
    *
    * @static
    * @method delaiAvantPlein
    * @param {Number|null} jours SyntheseFourmiliere.joursAvantPlein
    * @return {String}
    */
    static delaiAvantPlein(jours)
    {
        if(jours === null) return "?";
        if(jours === 0) return "Plein";
        if(jours === Infinity) return "Jamais";
        if(jours < 1) return Math.ceil(jours * 24) + " h";
        return numeral(jours < 10 ? Math.ceil(jours * 10) / 10 : Math.ceil(jours)).format("0,0.[0]") + " jours";
    }
    /**
    * Ligne du tableau des ressources : libellé puis une cellule par ressource ([classe, texte]).
    *
    * @private
    * @method _ligneRessource
    * @return {String} HTML
    */
    _ligneRessource(libelle, nourriture, materiaux, classe = "")
    {
        return `<tr class="${classe}"><td>${libelle}</td><td class="${nourriture[0]}">${nourriture[1]}</td><td class="${materiaux[0]}">${materiaux[1]}</td></tr>`;
    }
    /**
    * Jauge de stock au style du jeu, avec lien vers Ressources.php.
    *
    * @method genererJaugeStock
    * @param {Number} stock
    * @param {Number} capacite
    * @param {Number} pourcentage remplissage
    * @return {String} HTML
    */
    genererJaugeStock(stock, capacite, pourcentage)
    {
        return `
            <a href="${location.origin}/Ressources.php" target="_blank" class="o_fm_lienJauge">
                <span class="o_fm_stock">${numeral(stock).format("0,0")}</span>
                <div class="o_fm_jauge o_fm_jaugeStock">
                    <div class="o_fm_jaugeRemplie" data-largeur="${Math.min(pourcentage, 100)}">${numeral(Math.round(pourcentage)).format("0,0")}%</div>
                </div>
                <span class="o_fm_capacite">Capacité : <span class="o_nombre">${numeral(capacite).format("0,0")}</span></span>
            </a>`;
    }
    /**
    * Jauge de niveau au style du jeu (pleine au niveau 100).
    *
    * @method genererJaugeNiveau
    * @param {Integer} niveau
    * @return {String} HTML
    */
    genererJaugeNiveau(niveau)
    {
        return `<div class="o_fm_jauge"><div class="o_fm_jaugeRemplie" data-largeur="${Math.min(niveau, 100)}">${niveau}</div></div>`;
    }

    // ========================================
    // REINE
    // ========================================

    /**
    * Pontes en cours, ou invitation à aller sur la page de la reine.
    *
    * @method genererBlocReine
    * @return {String} HTML
    */
    genererBlocReine()
    {
        const pontes = this.synthese.donneesReine;
        if(!pontes || !Object.keys(pontes).length) return this.genererBlocReineVide();
        const lignes = Object.values(pontes).filter((ligne) => ligne.unites && ligne.unites.trim() !== "")
            .map((ligne) => `<tr><td>${Texte.echapper(ligne.unites)}</td><td>${Texte.echapper(ligne.garnison)}</td><td>${Texte.echapper(ligne.temps_restant)}</td></tr>`);
        return `
            <div class="o_fm_reine">
                <div class="o_fm_defilement">
                    <table class="o_fm_table o_fm_pontes">
                        <thead><tr><th>Unité</th><th>Garnison</th><th>Temps total restant</th></tr></thead>
                        <tbody>${lignes.join("")}</tbody>
                    </table>
                </div>
            </div>`;
    }
    /**
    * Bloc de la reine quand aucune ponte n'est lue.
    *
    * @method genererBlocReineVide
    * @return {String} HTML
    */
    genererBlocReineVide()
    {
        return `
            <div class="o_fm_reine">
                <a class="o_fm_boutonReine" href="${location.origin}/Reine.php" target="_blank">👑 Aller à la Reine</a>
                <div class="o_fm_avertissement">
                    <small>
                        <strong>⚠️ Aucune donnée :</strong> Aucune ponte en cours détectée.<br/>
                        Rendez-vous sur la page <a href="${location.origin}/Reine.php" target="_blank">Reine</a>
                        pour lancer une ponte, puis revenez sur cette page.
                    </small>
                </div>
            </div>`;
    }
}
/**
* id du conteneur de l'onglet TDC (sans #).
*/
PageFourmiliere.ID_HISTORIQUE = "o_fm_contenuHistorique";

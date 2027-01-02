/*
 * page/CommerceConvois.js
 * Convois de l'alliance sur la page commerce.php : part du jour et place libre de chaque membre, bouton « Livrer »,
 * historique, et relevé automatique des convois envoyés et reçus.
 **********************************************************************/

/**
* Seules les livraisons comptent, au jour de leur arrivée ; il n'y a pas de demande. Un convoi est relevé par l'extension :
* - de son expéditeur, au chargement de la page qui suit son envoi (avec ou sans « Livrer ») ;
* - de son destinataire, en route sur la page Commerce, ou reçu dans les messages du jeu.
* Il est noté une fois sur le forum (ForumConvois.noter), s'il n'y est pas déjà. L'affichage n'attend pas : un convoi relevé
* mais pas encore noté est montré tout de suite. Les derniers chiffres connus sont montrés dès l'ouverture (apercu), puis
* corrigés sur place une fois le forum lu.
*
* @class CommerceConvois
* @constructor
* @param {Array} convois convois en cours lus par PageCommerce.lireConvois (avant toute modification de la page)
* @param {ForumConvois} forum
* @param {Object} options {horsCommerce : vue affichée hors de la page Commerce (boîte Convois du bandeau) : « Livrer »
* ouvre la page Commerce, où le formulaire du jeu est rempli}
*/
class CommerceConvois
{
    constructor(convois = [], forum = null, {horsCommerce = false} = {})
    {
        this._convois = convois;
        this._horsCommerce = horsCommerce;
        this._forum = forum || new ForumConvois(null, {priorite : horsCommerce});
        // convois du forum (7 derniers jours) et convois reçus d'après les messages du jeu
        this._notes = [];
        this._recus = [];
    }
    /* ------------------------------------------------------------------ */
    /* ---- Fonctions pures --------------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Convois du joueur apparus depuis l'envoi du formulaire : pas en cours juste avant (même destinataire, même chargement et
    * même arrivée à 2 minutes près), ni déjà suivis.
    *
    * @param {Array} avant convois d'avant [{joueur, n, m, fin (ms)}]
    * @param {Array} convois PageCommerce.lireConvois (fin : moment)
    * @return {Array} les nouveaux
    */
    static nouveaux(avant, convois)
    {
        const libres = [...avant];
        return convois.filter((c) => c.envoi).filter((c) => {
            const i = libres.findIndex((a) => CommerceConvois.estEnCours(a, [c]));
            if(i >= 0) libres.splice(i, 1);
            return i < 0;
        });
    }
    /**
    * Convoi compté toujours en cours : même destinataire, même chargement et même arrivée à 2 minutes près.
    *
    * @param {Object} envoye {joueur, n, m, fin (ms)}
    * @param {Array} convois PageCommerce.lireConvois
    */
    static estEnCours(envoye, convois)
    {
        return convois.some((c) => c.envoi && String(c.joueur).toLowerCase() === String(envoye.joueur).toLowerCase()
            && c.nourriture === envoye.n && c.materiaux === envoye.m && Math.abs(c.fin.valueOf() - envoye.fin) < 120000);
    }
    /**
    * Convois comptés annulés dans le jeu : absents des convois en cours plus de 2 minutes avant leur arrivée. Une absence
    * n'est retenue que si la lecture des envois est sûre (tous ceux de la page ont été lus, ou au moins un), ou si le joueur
    * a cliqué sur « Annuler » pour ce convoi.
    *
    * @param {Array} envoyes convois comptés {id, sujet, joueur, n, m, fin, annule}
    * @param {Array} convois PageCommerce.lireConvois
    * @return {Array} les convois annulés
    */
    static annules(envoyes, convois, maintenant = Date.now(), lisible = false)
    {
        const lecture = lisible || convois.some((c) => c.envoi), libres = convois.filter((c) => c.envoi);
        // chaque convoi en cours ne justifie qu'un convoi compté : de deux convois identiques vers le même joueur, celui
        // qui a été annulé n'est pas masqué par l'autre
        return envoyes.filter((e) => {
            // annulation déjà constatée sur la page : à publier même après l'heure d'arrivée prévue
            if(e.constate) return true;
            const i = libres.findIndex((c) => CommerceConvois.estEnCours(e, [c]));
            if(i >= 0){
                libres.splice(i, 1);
                return false;
            }
            return e.fin - maintenant > 120000 && (lecture || e.annule);
        });
    }
    /**
    * Texte d'un échec d'écriture sur le forum : le message d'un refus ou d'une écriture non retrouvée (ForumAlliance,
    * ForumConvois), sinon `defaut` (erreur réseau de jQuery, qui a un status).
    */
    static raison(erreur, defaut = "Une erreur réseau a empêché l'envoi au forum.")
    {
        return Texte.echapper(erreur && erreur.message && erreur.status === undefined ? erreur.message : defaut);
    }
    /**
    * Le joueur est-il membre de l'alliance d'après la liste des membres enregistrée ? Vrai si la liste est inconnue :
    * seul un joueur qu'on sait hors de l'alliance est écarté.
    */
    static estMembre(pseudo)
    {
        const membres = typeof Alliance !== "undefined" ? Object.keys(Alliance.membresActuels() || {}) : [];
        if(!membres.length) return true;
        const cherche = String(pseudo).toLowerCase();
        return membres.some((p) => p.toLowerCase() === cherche);
    }
    /**
    * Membre de l'alliance à coup sûr : liste connue et joueur dedans. Exigé avant d'écrire un convoi sur le forum.
    */
    static estMembreConnu(pseudo)
    {
        return typeof Alliance !== "undefined" && Object.keys(Alliance.membresActuels() || {}).length > 0 && CommerceConvois.estMembre(pseudo);
    }
    static moi()
    {
        return typeof monProfil !== "undefined" && monProfil ? String(monProfil.pseudo) : "";
    }
    /**
    * Nombre de membres à livrer (pour un donneur de la chaîne) et de convois en route vers le joueur.
    *
    * @param {Array} etats Chaine.etats
    */
    static resume(etats, maintenant = Date.now())
    {
        const ma = etats.find((e) => e.mien);
        return {date : maintenant, aLivrer : ma && ma.part < 0 ? etats.filter((e) => !e.mien && e.aLivrer > 0).length : 0, enRoute : ma ? ma.enRoute.length : 0};
    }
    /* ------------------------------------------------------------------ */
    /* ---- Page -------------------------------------------------------- */
    /* ------------------------------------------------------------------ */
    async executer()
    {
        $("#centre .Bas").first().before(`<div id="o_convois" class="simulateur o_centre o_marginT15"><h2>Convois de l'alliance</h2>
            <div id="o_convoisEtat">Chargement des convois…</div><div id="o_convoisListes"></div></div>`);
        this._surveillerEnvoi()._surveillerAnnulation().suivreEnvois();
        // convois à recevoir : gardés pour la boîte Convois des autres pages
        this._entrantsLisibles = CommerceConvois.lisibles(this._convois, false);
        this._envoisLisibles = CommerceConvois.lisibles(this._convois, true);
        this.constaterAnnulations();
        Donnees.ecrireStockage(CommerceConvois.CLE_ENTRANTS, this._convois.filter((c) => !c.envoi).map((c) => ({de : c.joueur, bois : c.materiaux, nourriture : c.nourriture, arrivee : c.fin.valueOf()})));
        await this.charger();
        // « Livrer » cliqué dans la boîte Convois d'une autre page
        const demandee = Donnees.lireStockage(CommerceConvois.CLE_LIVRER, null, sessionStorage);
        if(demandee){
            sessionStorage.removeItem(CommerceConvois.CLE_LIVRER);
            if(Date.now() - demandee.date < 5 * 60 * 1000) await this.livrer(demandee.pseudo, false);
        }
        return this;
    }
    /**
    * Lit les convois sur le forum et dans les messages du jeu, les affiche, puis note sur le forum ceux qui n'y sont pas.
    */
    async charger()
    {
        if(!this._affiche) this.apercu();
        const progression = this._forum.progression = new Progression();
        Progression.afficher(progression, "#o_convoisEtat");
        let lu;
        try{
            lu = await this._lire(progression);
        }finally{
            progression.terminer();
            if(this._forum.progression === progression) this._forum.progression = null;
        }
        if(!lu){
            // les chiffres montrés à l'ouverture restent, sans laisser croire qu'ils vont encore changer
            $("#o_convoisListes .o_chaineApercu").text("Derniers chiffres connus : ils n'ont pas pu être actualisés.");
            $("#o_histoActualiser").prop("disabled", false);
            return this;
        }
        this.afficher();
        // après l'affichage : une écriture lente ou refusée n'empêche rien
        this.enregistrement = this._enregistrer();
        return this;
    }
    /**
    * Affiche tout de suite les derniers chiffres connus de ce navigateur, sans requête. « Livrer » attend la lecture du forum :
    * un autre membre a pu livrer entre-temps.
    */
    apercu()
    {
        try{
            const jour = Chaine.jour();
            this._notes = ForumConvois.convoisEnCache(ForumConvois.jourAvant(jour, CommerceConvois.JOURS - 1));
            this._recus = ConvoisRecus.gardes(Chaine.instantParis(ForumConvois.jourAvant(jour, ForumConvois.JOURS_RELEVE), 0, 0));
            this._forum.fiches = ForumConvois.fichesEnCache();
            this._lu = false;
            this._apercu = true;
            this._dessiner(this.etats());
        }catch(erreur){
            // la lecture du forum affichera la suite
            console.warn("Allianzzz : derniers convois connus non affichés", erreur);
        }finally{
            this._apercu = false;
        }
        return this;
    }
    /**
    * @return {Promise<Boolean>} faux si le forum n'a pas pu être lu (dit à la place de la liste)
    */
    async _lire(progression = null)
    {
        let notes;
        this._lu = false;
        try{
            notes = await this._forum.convois(ForumConvois.jourAvant(Chaine.jour(), CommerceConvois.JOURS - 1));
        }catch(erreur){
            console.warn("Allianzzz : convois illisibles sur le forum", erreur);
            $("#o_convoisEtat").text("Les convois n'ont pas pu être lus sur le forum (erreur réseau ou session expirée : rechargez la page).");
            return false;
        }
        if(notes === null){
            $("#o_convoisEtat").text(`La section « ${ForumConvois.NOM_SECTION} » n'existe pas encore sur le forum : un administrateur du forum doit ouvrir le forum avec Allianzzz pour la créer.`);
            $("#o_convoisListes").empty();
            return false;
        }
        this._notes = notes;
        this._lu = !this._forum.incomplet;
        try{
            const depuis = Chaine.instantParis(ForumConvois.jourAvant(Chaine.jour(), ForumConvois.JOURS_RELEVE), 0, 0);
            this._recus = (await Donnees.avecVerrou([ConvoisRecus.CLE], () => ConvoisRecus.lire(depuis, Date.now(), progression))).recus;
        }catch(erreur){
            // messagerie injoignable : relue au prochain affichage
            console.warn("Allianzzz : convois reçus non relevés", erreur);
        }
        return true;
    }
    /**
    * Convois relevés par ce navigateur : en route vers le joueur (page Commerce), reçus (messages du jeu), envoyés.
    *
    * @return {Array} trois sources pour ForumConvois.fusionner ; local dit laquelle
    */
    releves(maintenant = Date.now())
    {
        const moi = CommerceConvois.moi(), convoi = (c) => ({nourriture : 0, ...c, jour : ForumConvois.jour(c.arrivee)});
        return [
            Donnees.lireStockage(CommerceConvois.CLE_ENTRANTS, []).filter((c) => c.arrivee > maintenant && CommerceConvois.estMembre(c.de))
                .map((c) => convoi({local : "entrant", donneur : c.de, destinataire : moi, bois : c.bois, nourriture : c.nourriture || 0, arrivee : c.arrivee})),
            this._recus.filter((r) => CommerceConvois.estMembre(r.de))
                .map((r) => convoi({local : "recu", recu : true, idJeu : r.id, donneur : r.de, destinataire : moi, bois : r.materiaux, nourriture : r.nourriture, arrivee : r.date})),
            Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []).filter((e) => e.fin && !e.annule)
                .map((e) => convoi({local : "envoi", envoi : e.id, donneur : moi, destinataire : e.joueur, bois : e.m, nourriture : e.n, arrivee : e.fin}))
        ];
    }
    /**
    * Tous les convois connus : ceux du forum et ceux relevés ici, chacun une fois (local : pas encore sur le forum).
    */
    convois(notes = this._notes, maintenant = Date.now())
    {
        return ForumConvois.fusionner([notes, ...this.releves(maintenant)]);
    }
    etats(maintenant = Date.now())
    {
        return Chaine.etats({parts : Chaine.partsAlliance(), convois : this.convois(this._notes, maintenant), fiches : this._forum.fiches, moi : CommerceConvois.moi(), placeLibre : Chaine.placeLibre(), capacite : Chaine.capacite(), releve : Chaine.RELEVE}, maintenant);
    }
    afficher()
    {
        const etats = this.etats();
        this._affiche = true;
        $("#o_convoisEtat").empty();
        this._dessiner(etats);
        CommerceConvois.memoriserResume(CommerceConvois.resume(etats));
        return this;
    }
    _dessiner(etats)
    {
        $("#o_convoisListes").html(this.blocChaine(etats) + (this._horsCommerce ? "" : `<div id="o_convoisHistorique" class="o_chaineHistorique"></div>`));
        $("#o_convoisListes .o_livrerPart").click((e) => this.livrer($(e.currentTarget).attr("data-pseudo"), true, $(e.currentTarget)));
        if(!this._horsCommerce) this.chargerHistorique();
    }
    /* ------------------------------------------------------------------ */
    /* ---- Tableau de la chaîne ---------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Votre part du jour, et l'état de chaque membre : part, place libre, reçu aujourd'hui, en route, à livrer.
    *
    * @param {Array} etats Chaine.etats
    * @return {String} HTML
    */
    blocChaine(etats, maintenant = Date.now())
    {
        const nb = (v) => numeral(Math.round(v)).format("0,0"), signe = (v) => (v > 0 ? "+ " : v < 0 ? "− " : "") + nb(Math.abs(v)), ma = etats.find((e) => e.mien), base = etats.length ? etats[0].part + etats[0].production : 0;
        if(!etats.length) return `<div class="o_chaine"><p class="o_chaineTitre">Votre part du jour</p><p>Part du jour inconnue : ouvrez la page des membres de l'alliance (Alliance → Membres) pour que l'extension lise les terrains.</p></div>`;
        const pourcent = (recu, part) => part > 0 && recu > 0 ? ` <small>(${Math.round(recu / part * 100)} %)</small>` : "";
        let bloc = "<p>Votre terrain n'est pas encore connu de l'extension : rechargez la page.</p>";
        if(ma){
            const fait = ma.part < 0 ? ma.envoye : ma.recu + ma.route, avance = ma.part ? Math.round(fait / Math.abs(ma.part) * 100) : 0;
            bloc = `<p class="o_chaineMontant ${ma.part > 0 ? "o_green" : ma.part < 0 ? "o_red" : ""}">${signe(ma.part)} bois${ma.part < 0 ? " à envoyer" : ""}</p>
                <p class="o_chaineDetail">Vous produisez <span class="o_nombre">${nb(ma.production)}</span> bois par jour, la part de chacun est de <span class="o_nombre">${nb(base)}</span>. Elle est indicative : tout ce qui est livré est compté.</p>
                ${ma.part ? `<p class="o_chaineCompteur"><span>${ma.part < 0 ? `Envoyé, arrivé aujourd'hui ou en route : <span>${nb(ma.envoye)}</span>` : `Reçu aujourd'hui : <span>${nb(ma.recu)}</span>${ma.route ? `, en route : <span>${nb(ma.route)}</span>` : ""}`}</span><span>${avance} %</span></p>
                <div class="o_chaineBarre" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, avance)}"><div style="width:${Math.min(100, avance)}%"></div></div>` : ""}
                ${ma.libre === null ? `<p class="o_chaineDetail o_red">Place libre de votre entrepôt de bois inconnue : ouvrez la page Construction. Sans elle, aucun montant à vous livrer n'est proposé.</p>`
                    : `<p class="o_chaineDetail">Place libre dans votre entrepôt : <b>${nb(ma.libre)}</b>${ma.route > ma.libre ? ` <span class="o_red">(${nb(ma.route)} en route : ${nb(ma.route - ma.libre)} de trop)</span>` : ""}</p>`}`;
        }
        const court = (v) => numeral(v).format("0[.]0a"),
            place = (e) => e.capacite ? `<span title="${nb(e.libre)} libre sur ${nb(e.capacite)}">${court(e.libre)} / ${court(e.capacite)}</span>` : nb(e.libre);
        const lignes = etats.map((e) => {
            const route = e.enRoute.map((c) => `<span><span>${c.bois ? nb(c.bois) : nb(c.nourriture) + " pommes"}</span> <span>· ${Chaine.heureParis(c.arrivee, maintenant)}</span></span> <small>(${Texte.echapper(c.donneur)})</small>`).join("<br/>") || "-",
                action = e.mien || !(e.aLivrer > 0) || !(this._lu || this._apercu) ? "" : `<span class="o_chaineAction"><button type="button" class="o_livrerPart" ${this._lu ? "" : `disabled title="Lecture du forum en cours"`} data-pseudo="${Texte.echapper(e.pseudo)}"${this._lu ? ` title="Livrer ${nb(e.aLivrer)} de bois"` : ""}>Livrer<span class="o_livrerQte"> ${numeral(e.aLivrer).format(String(Math.round(e.aLivrer)).length % 3 ? "0[.]0a" : "0a")}</span></button></span>`;
            // place inconnue : seule la part, théorique, est affichée
            const inconnu = e.part >= 0 && e.libre === null && e.recu + e.route < e.part;
            return `<tr class="${e.mien ? "o_mienne" : ""}"><td>${Texte.echapper(e.pseudo)}</td><td class="o_right ${e.part > 0 ? "o_green" : e.part < 0 ? "o_red" : ""}" data-t="Part du jour">${signe(e.part)}</td>
                <td class="o_right${e.libre === null && !(e.part > 0) ? " o_cVide" : ""}" data-t="Place libre / capacité">${e.libre !== null ? place(e) : e.part > 0 ? `<small title="${e.equipe ? "Dernière mise à jour il y a plus de 24 h" : "Joueur sans l'extension Allianzzz"}">${e.equipe ? "ancienne" : "inconnue"}</small>` : "-"}</td>
                <td class="o_right o_chaineRoute${e.recu > 0 ? "" : " o_cVide"}" data-t="Reçu">${e.recu > 0 ? `<span>${nb(e.recu)}</span>` + pourcent(e.recu, e.part) : "-"}</td><td class="o_right o_chaineRoute${e.route > 0 ? "" : " o_cVide"}" data-t="En route">${route}</td>
                <td class="o_right o_cALivrer${inconnu || (e.part < 0 && !e.envoye) ? " o_cVide" : ""}"${e.part >= 0 && e.aLivrer > 0 ? ` data-t="À livrer"` : ""}>${e.part < 0 ? (e.envoye ? `<small>envoyé</small> ${nb(e.envoye)}` : "-") : e.aLivrer > 0 ? `<span class="o_cQte">${nb(e.aLivrer)}</span>` + action : inconnu ? "-" : `<small>${e.libre !== null && e.libre <= e.route && e.recu + e.route < e.part ? "entrepôt plein" : "complet"}</small>`}</td></tr>`;
        }).join("");
        const total = (cle) => { const t = etats.reduce((s, e) => s + (e[cle] || 0), 0); return t ? nb(t) : "-"; };
        return `<div class="o_chaine"><p class="o_chaineTitre">Votre part du jour</p>${bloc}
            ${this._lu ? "" : this._apercu ? "" : `<p class="o_chaineDetail o_red">Le forum n'a été lu qu'en partie : rechargez la page avant de livrer.</p>`}
            <div class="o_chaineAlliance"><p class="o_chaineTitre">Chaîne de l'alliance (${etats.length} membres)${this._apercu ? ` <small class="o_chaineApercu">Derniers chiffres connus, mise à jour en cours…</small>` : ""}</p>
            <div class="o_chaineDefile"><table class="o_maxWidth" cellspacing=0><thead><tr class="ligne_paire"><th>Membre</th><th class="o_right">Part du jour</th><th class="o_right">Place libre / capacité</th><th class="o_right">Reçu aujourd'hui</th><th class="o_right">En route (arrivée)</th><th class="o_right">À livrer</th></tr></thead>
            <tbody>${lignes}</tbody>
            <tfoot><tr><td colspan="3">Total de l'alliance</td>${[["recu", "Reçu"], ["route", "En route"], ["aLivrer", "À livrer"]].map(([cle, nom]) => `<td class="o_right${total(cle) === "-" ? " o_cVide" : ""}" data-t="${nom}">${total(cle)}</td>`).join("")}</tr></tfoot></table></div>
            <p class="o_chaineNote">Part : terrain de chasse × ${Chaine.BOIS_PAR_CM2} bois par jour, partagé en parts égales (« + » à recevoir, « − » à envoyer). À livrer : ce qui manque à la part, sans dépasser la place libre, une fois déduit tout ce qui est en route.
            Un convoi compte le jour de son arrivée. Place libre « inconnue » : joueur sans l'extension, seule sa part théorique est affichée. Seuls les convois dont l'expéditeur ou le destinataire a l'extension sont vus.</p></div></div>`;
    }
    /* ------------------------------------------------------------------ */
    /* ---- Historique -------------------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Historique jour par jour, sous le tableau. Les 7 derniers jours sont déjà lus ; une période plus longue l'est au clic (les
    * sujets gardés sont montrés en attendant). Un clic rapide sur une autre période annule la lecture précédente.
    */
    async chargerHistorique(jours = this._joursHistorique || CommerceConvois.JOURS)
    {
        this._joursHistorique = jours;
        const enCours = this._apercu;
        const jeton = this._jetonHistorique = (this._jetonHistorique || 0) + 1, maintenant = Date.now(), debut = ForumConvois.jourAvant(Chaine.jour(maintenant), jours - 1),
            periode = (n) => `<button type="button" class="o_button o_ar_filtre o_histo_periode${jours === n ? " o_ar_filtreActif" : ""}" aria-pressed="${jours === n}" data-jours="${n}">${n} jours</button>`,
            dessiner = (notes, attente = "") => {
                const convois = this.convois(notes, maintenant).filter((c) => c.jour >= debut);
                $("#o_convoisHistorique").html(`<p class="o_chaineTitre">Historique des convois</p><p class="o_ar_filtres"><span class="o_segments">${periode(7)}${periode(14)}${periode(30)}</span>
                    <button type="button" id="o_histoActualiser" class="o_button" ${enCours ? "disabled" : ""}>Actualiser</button></p><div id="o_histoEtat">${attente}</div>${VueChaine.historiqueDetaille(convois, CommerceConvois.moi(), maintenant)}
                    <p class="o_chaineNote">Tous les convois entre membres repérés grâce à l'extension, au jour de leur arrivée et avec leur chargement réel. Votre nom est en gras.</p>`);
                VueChaine.brancher($("#o_convoisHistorique"));
                $("#o_convoisHistorique .o_histo_periode").click((e) => this.chargerHistorique(Number($(e.currentTarget).attr("data-jours"))));
                $("#o_histoActualiser").click(() => {
                    this._forum.oublierListe();
                    this.charger();
                });
            };
        if(jours <= CommerceConvois.JOURS){
            dessiner(this._notes);
            return this;
        }
        dessiner(ForumConvois.convoisEnCache(debut, maintenant), `<p class="o_ar_vide">Lecture de l'historique sur le forum…</p>`);
        // client à part : l'état du tableau (fiches, lecture complète) reste celui des derniers jours
        const forum = new ForumConvois(this._forum._client), progression = forum.progression = new Progression();
        Progression.afficher(progression, "#o_histoEtat");
        let message = "";
        try{
            const notes = await forum.convois(debut, "", maintenant);
            if(jeton === this._jetonHistorique && notes) dessiner(notes, forum.incomplet ? `<p class="o_ar_vide">Un sujet du forum n'a pas pu être lu : l'historique est incomplet.</p>` : "");
        }catch(erreur){
            console.warn("Allianzzz : historique des convois non affiché", erreur);
            message = "Le forum n'a pas pu être lu (erreur réseau ou session expirée) : l'historique est incomplet.";
        }
        progression.terminer();
        if(message && jeton === this._jetonHistorique) $("#o_histoEtat").html(`<p class="o_ar_vide">${message}</p>`);
        return this;
    }
    /* ------------------------------------------------------------------ */
    /* ---- Livrer ------------------------------------------------------ */
    /* ------------------------------------------------------------------ */
    /**
    * « Livrer » : remplit le formulaire du jeu avec ce qu'il est utile d'envoyer au membre, dans la limite du stock et des
    * ouvrières disponibles. Le forum est relu juste avant : un autre livreur a pu passer entre-temps.
    */
    async livrer(pseudo, relire = true, bouton = $())
    {
        if(!pseudo) return this;
        if(this._horsCommerce){
            Donnees.ecrireStockage(CommerceConvois.CLE_LIVRER, {pseudo, date : Date.now()}, sessionStorage);
            Jeu.naviguer("commerce.php");
            return this;
        }
        if(relire){
            bouton.prop("disabled", true);
            this._forum.oublierListe();
            const lu = await this._lire();
            bouton.prop("disabled", false);
            if(lu) this.afficher();
        }
        if(!this._lu){
            Toast.afficher({...TOAST_WARNING, text : "Le forum n'a pas pu être lu en entier : rien n'est préparé (un autre membre a pu livrer entre-temps). Rechargez la page."});
            return this;
        }
        const etat = this.etats().find((e) => ForumConvois.egal(e.pseudo, pseudo)), ouvrieres = PageCommerce.ouvrieresDisponibles(), stock = PageCommerce.variableScript("max_materiaux");
        // place devenue inconnue depuis le clic (dernière mise à jour de plus de 24 h)
        if(etat && etat.libre === null){
            Toast.afficher({...TOAST_WARNING, text : `La place libre de ${Texte.echapper(pseudo)} n'est pas connue : rien n'est préparé.`});
            return this;
        }
        if(!etat || !(etat.aLivrer > 0)){
            Toast.afficher({...TOAST_INFO, text : `${Texte.echapper(pseudo)} n'a plus besoin de bois pour l'instant : rien n'est préparé.`});
            return this;
        }
        const bois = Math.floor(Math.min(etat.aLivrer, stock ?? Infinity, ouvrieres ? ouvrieres.disponibles * Couts.chargeOuvriere() : Infinity));
        if(!(bois > 0)){
            Toast.afficher({...TOAST_WARNING, text : "Pas de bois ni d'ouvrière disponible pour ce convoi."});
            return this;
        }
        CommerceConvois.remplir("pseudo_convoi", pseudo, false);
        CommerceConvois.remplir("input_nbNourriture", 0);
        CommerceConvois.remplir("input_nbMateriaux", bois);
        $("input[name='convoi']")[0]?.scrollIntoView({block : "center"});
        Toast.afficher({...TOAST_INFO, text : `Convoi de bois pour ${Texte.echapper(pseudo)} prêt : vérifiez puis lancez-le.`});
        return this;
    }
    /**
    * Remplit un champ du formulaire du jeu et prévient ses scripts (calcul des ouvrières requises).
    */
    static remplir(id, valeur, signaler = true)
    {
        const champ = document.getElementById(id);
        if(!champ) return;
        champ.value = String(valeur);
        if(signaler) for(const type of ["keyup", "change"]) champ.dispatchEvent(new Event(type, {bubbles : true}));
    }
    /* ------------------------------------------------------------------ */
    /* ---- Convois envoyés --------------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * À l'envoi du formulaire du jeu : retient les convois déjà en cours, pour reconnaître le nouveau au chargement suivant.
    * Gardé pour l'onglet seulement (sessionStorage).
    */
    _surveillerEnvoi()
    {
        $("input[name='convoi']").closest("form").on("submit", () => Donnees.ecrireStockage(CommerceConvois.CLE_PREVU,
            {date : Date.now(), avant : this._convois.filter((c) => c.envoi).map((c) => ({joueur : c.joueur, n : c.nourriture, m : c.materiaux, fin : c.fin.valueOf()}))}, sessionStorage));
        return this;
    }
    /**
    * Convoi que le joueur vient d'envoyer à un membre : suivi jusqu'à son arrivée (fin), dans la durée affichée par le jeu.
    * Un convoi envoyé d'un appareil sans l'extension est relevé par son destinataire.
    */
    suivreEnvois(maintenant = Date.now())
    {
        const prevu = Donnees.lireStockage(CommerceConvois.CLE_PREVU, null, sessionStorage), envoyes = Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []);
        sessionStorage.removeItem(CommerceConvois.CLE_PREVU);
        if(!prevu || !prevu.avant || maintenant - prevu.date > CommerceConvois.DUREE_PREVU) return this;
        const nouveaux = CommerceConvois.nouveaux([...prevu.avant, ...envoyes.filter((e) => !prevu.avant.some((a) => ForumConvois.egal(a.joueur, e.joueur) && a.n === e.n && a.m === e.m && Math.abs(a.fin - e.fin) < 120000))], this._convois)
            .filter((c) => (c.materiaux > 0 || c.nourriture > 0) && CommerceConvois.estMembreConnu(c.joueur));
        if(nouveaux.length) Donnees.ecrireStockage(CommerceConvois.CLE_ENVOYES, [...envoyes, ...nouveaux.map((c, i) => ({id : maintenant.toString(36) + (i || ""), sujet : null, joueur : c.joueur, n : c.nourriture, m : c.materiaux,
            fin : c.fin.valueOf()}))]);
        return this;
    }
    /**
    * Clic sur « Annuler » d'un convoi suivi : retenu, pour poster son annulation au chargement suivant.
    */
    _surveillerAnnulation()
    {
        for(const convoi of this._convois.filter((c) => c.envoi)){
            const lien = $(convoi.elt).nextAll("a").filter((i, a) => /annul/i.test($(a).text() + $(a).attr("href"))).first();
            lien.on("click", () => {
                const envoyes = Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []);
                for(const e of envoyes) if(CommerceConvois.estEnCours(e, [convoi])) e.annule = true;
                Donnees.ecrireStockage(CommerceConvois.CLE_ENVOYES, envoyes);
            });
        }
        return this;
    }
    /**
    * Au chargement de la page : retient les envois que la page montre annulés. L'annulation est publiée ensuite, même si
    * la page est quittée avant la lecture du forum et que l'heure d'arrivée prévue est passée entre-temps.
    */
    constaterAnnulations(maintenant = Date.now())
    {
        const envoyes = Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []), annules = CommerceConvois.annules(envoyes, this._convois, maintenant, this._envoisLisibles).filter((e) => !e.constate);
        if(!annules.length) return this;
        for(const e of annules) e.constate = true;
        Donnees.ecrireStockage(CommerceConvois.CLE_ENVOYES, envoyes);
        return this;
    }
    /**
    * Retire du forum les convois du joueur annulés dans le jeu, et oublie ceux qui sont arrivés, sauf s'ils ne
    * sont pas encore notés (page quittée juste après l'envoi) : ils le seront ensuite. L'annulation n'est publiée
    * que si le convoi figure encore dans les journaux qui viennent d'être lus : publiée lors d'un chargement interrompu
    * (page quittée, relecture ratée), elle ne l'est pas à nouveau. Un convoi que son destinataire a noté avant le joueur est
    * retiré aussi.
    *
    * @return {Promise<Boolean>} vrai si un message a été posté
    */
    async annulations(maintenant = Date.now())
    {
        const envoyes = Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []).filter((e) => e.fin > maintenant || (e.constate ? maintenant - e.fin < CommerceConvois.DUREE_CONSTAT : !e.sujet && !e.annule && maintenant - e.fin < CommerceConvois.DUREE_NON_NOTE)),
            annules = CommerceConvois.annules(envoyes, this._convois, maintenant, this._envoisLisibles);
        // « Annuler » cliqué mais convoi toujours en cours : pas annulé
        for(const e of envoyes) if(e.annule && !annules.includes(e)) delete e.annule;
        Donnees.ecrireStockage(CommerceConvois.CLE_ENVOYES, envoyes);
        let poste = false;
        for(const e of annules){
            const moi = CommerceConvois.moi(), convoi = {donneur : moi, destinataire : e.joueur, bois : e.m, nourriture : e.n, arrivee : e.fin, jour : ForumConvois.jour(e.fin)},
                note = this._notes.find((c) => c.id === e.id && (c.ancien || ForumConvois.egal(c.auteur, moi)))
                    || (!e.sujet && this._notes.find((c) => !c.ancien && c.arrivee > maintenant && ForumConvois.egal(c.auteur, e.joueur) && ForumConvois.memeConvoi(c, convoi)));
            Donnees.ecrireStockage(CommerceConvois.CLE_ANNONCES, CommerceConvois.sansAnnonce(Donnees.lireStockage(CommerceConvois.CLE_ANNONCES, []), convoi));
            if(note){
                await (note.ancien ? this._forum.ajouter({sujet : note.sujet}, DemandeConvoi.messageAnnulation(e.id)) : this._forum.retirer(note));
                poste = true;
                Toast.afficher({...TOAST_INFO, text : `Convoi pour ${Texte.echapper(e.joueur)} annulé : retiré du suivi.`});
            }
            // enregistré aussitôt : une page quittée en cours de route ne le retire pas deux fois
            Donnees.ecrireStockage(CommerceConvois.CLE_ENVOYES, Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []).filter((x) => x.id !== e.id));
        }
        return poste;
    }
    /**
    * Convois notés par cet appareil, sans celui qui vient d'être annulé : renvoyé à l'identique dans les minutes qui suivent,
    * il serait pris pour celui déjà noté.
    */
    static sansAnnonce(notes, convoi)
    {
        const i = notes.findIndex((a) => a.donneur && !a.retire && ForumConvois.memeConvoi(a, convoi));
        return i < 0 ? notes : notes.filter((a, k) => k !== i);
    }
    /* ------------------------------------------------------------------ */
    /* ---- Écriture sur le forum --------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Après l'affichage : note les convois relevés, retire ceux qui sont annulés, met à jour le stockage du joueur. Rien n'est
    * écrit si le forum n'a été lu qu'en partie. Une erreur est retentée au prochain affichage.
    */
    async _enregistrer()
    {
        if(!this._lu) return;
        try{
            // convois de la page relevés à son chargement : après « Actualiser », un convoi parti ou annoncé depuis n'y est
            // pas, et ne doit pas passer pour annulé
            const juger = !this._horsCommerce && !this._juge;
            this._juge = true;
            const poste = await Donnees.avecVerrou([CommerceConvois.CLE_ANNONCES], async () => [
                juger && await this.annulations(), juger && await this.retirerAnnules(), await this.noterReleves(), await this._forum.cloreAnciennes()].some(Boolean));
            await this._forum.publierFiche(Chaine.entrepot(CONSTR.ENTREPOT_MATERIAUX), Chaine.entrepot(CONSTR.ENTREPOT_NOURRITURE), Date.now(), {releve : Chaine.RELEVE});
            if(poste && await this._lire()) this.afficher();
        }catch(erreur){
            console.warn("Allianzzz : suivi des convois non mis à jour sur le forum", erreur);
            if(!this._horsCommerce) Toast.afficher({...TOAST_ERROR, text : `${CommerceConvois.raison(erreur)} Nouvel essai au prochain chargement de la page.`});
        }
    }
    /**
    * Note sur le forum les convois relevés ici qui n'y sont pas. Un convoi en route ne l'est que depuis la page Commerce, qui
    * vient de le montrer. Les convois notés sont retenus : un autre onglet, qui a lu le forum avant, ne les note pas à nouveau.
    *
    * @return {Promise<Boolean>} vrai si un message a été posté
    */
    async noterReleves(maintenant = Date.now())
    {
        const convois = this.convois(this._notes, maintenant), moi = CommerceConvois.moi(), limite = maintenant - (ForumConvois.JOURS_RELEVE + 2) * 86400000,
            notes = Donnees.lireStockage(CommerceConvois.CLE_ANNONCES, []).filter((a) => a.donneur && a.arrivee > limite);
        let poste = false;
        // envoi déjà sur le forum : son message est retenu, pour le retirer s'il est annulé
        const lier = (id, sujet, idForum) => Donnees.ecrireStockage(CommerceConvois.CLE_ENVOYES, Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []).map((e) => e.id === id && !e.sujet ? {...e, sujet, id : idForum} : e));
        for(const c of convois.filter((x) => !x.local && x.envoi && ForumConvois.egal(x.auteur, moi))) lier(c.envoi, c.sujet, c.id);
        const libres = [...notes];
        for(const c of convois.filter((x) => x.local && (x.bois > 0 || x.nourriture > 0))){
            if((c.local === "entrant" && this._horsCommerce) || !CommerceConvois.estMembreConnu(c.donneur) || !CommerceConvois.estMembreConnu(c.destinataire)) continue;
            const i = libres.findIndex((a) => !a.retire && ForumConvois.memeConvoi(a, c));
            if(i >= 0){
                libres.splice(i, 1);
                continue;
            }
            // le même convoi noté avec une autre quantité que celle reçue : la quantité reçue fait foi
            const faux = c.local === "recu" && convois.find((x) => !x.local && !x.ancien && !x.recu && x.arrivee && ForumConvois.egal(x.donneur, c.donneur) && ForumConvois.egal(x.destinataire, moi) && Math.abs(x.arrivee - c.arrivee) <= DemandeConvoi.ECART_RECU);
            if(faux){
                await this._forum.retirer(faux);
                faux.recu = true;
            }
            const id = c.local === "envoi" ? c.envoi : c.local === "recu" ? "r" + c.idJeu : "e" + Math.round(c.arrivee / 1000).toString(36) + Math.random().toString(36).slice(2, 6),
                sujet = await this._forum.noter(c.arrivee, c.local === "envoi" ? DemandeConvoi.messageLivraison({id, materiaux : c.bois, nourriture : c.nourriture, arrivee : c.arrivee}, c.destinataire) : DemandeConvoi.messageReleve({...c, id}));
            notes.push({donneur : c.donneur, destinataire : c.destinataire, bois : c.bois, nourriture : c.nourriture, arrivee : c.arrivee, jour : c.jour});
            Donnees.ecrireStockage(CommerceConvois.CLE_ANNONCES, notes);
            if(c.local === "envoi"){
                lier(c.envoi, sujet, id);
                Toast.afficher({...TOAST_SUCCESS, text : `Convoi pour ${Texte.echapper(c.destinataire)} noté sur le forum.`});
            }
            poste = true;
        }
        return poste;
    }
    /**
    * Retire du forum les convois en route vers le joueur que la page Commerce ne montre plus : annulés dans le jeu. Un convoi
    * noté par son expéditeur n'est retiré que si la page montre d'autres convois à recevoir (le jeu ne les montre pas toujours).
    *
    * @return {Promise<Boolean>} vrai si un message a été posté
    */
    async retirerAnnules(maintenant = Date.now())
    {
        if(!this._entrantsLisibles) return false;
        const moi = CommerceConvois.moi(), [page, recus] = this.releves(maintenant),
            // déjà reçu d'après les messages du jeu : arrivé un peu avant l'heure notée, pas annulé
            libres = [...page, ...recus];
        let notes = Donnees.lireStockage(CommerceConvois.CLE_ANNONCES, []), poste = false;
        for(const c of this._notes.filter((x) => !x.ancien && ForumConvois.egal(x.destinataire, moi) && x.arrivee > maintenant + DemandeConvoi.ECART_RECU)){
            const i = libres.findIndex((p) => ForumConvois.memeConvoi(p, c));
            if(i >= 0){
                libres.splice(i, 1);
                continue;
            }
            if((!ForumConvois.egal(c.auteur, moi) && !page.length) || notes.some((a) => a.retire === c.id)) continue;
            await this._forum.retirer(c);
            notes = CommerceConvois.sansAnnonce(notes, c);
            notes.push({retire : c.id, donneur : c.donneur, destinataire : moi, bois : c.bois, nourriture : c.nourriture, arrivee : c.arrivee, jour : c.jour});
            Donnees.ecrireStockage(CommerceConvois.CLE_ANNONCES, notes);
            this._notes = this._notes.filter((x) => x !== c);
            poste = true;
        }
        return poste;
    }
    /**
    * Tous les convois envoyés (ou à recevoir) de la page ont-ils été lus ? Sinon (ligne écrite autrement par le jeu), un
    * convoi absent de la lecture ne peut pas être dit annulé.
    */
    static lisibles(convois, envoi)
    {
        const page = $("#centre").clone();
        page.find("script, style, [id^='o_']").remove();
        return page.length > 0 && $("input[name='convoi']").length > 0 && (page.text().match(envoi ? /Vous allez livrer/g : /Vous allez recevoir/g) || []).length === convois.filter((c) => !!c.envoi === envoi).length;
    }
    /* ------------------------------------------------------------------ */
    /* ---- Rappel dans la colonne de gauche ---------------------------- */
    /* ------------------------------------------------------------------ */
    static memoriserResume(resume)
    {
        Donnees.ecrireStockage(CommerceConvois.CLE_RESUME, resume);
        CommerceConvois.dessinerResume(resume);
    }
    /**
    * Membres à livrer et convois en route vers le joueur : pastille de l'icône Convois du bandeau, et rappel sous les
    * membres de l'alliance (si la préférence l'affiche).
    *
    * @param {Object|null} r résumé
    * @param {jQuery} conteneur zone du rappel (#o_rappelConvois par défaut)
    */
    static dessinerResume(r, conteneur = $("#o_rappelConvois"))
    {
        const vide = !r || r.absente || (!r.aLivrer && !r.enRoute), parametre = typeof monProfil !== "undefined" && monProfil && monProfil.parametre ? monProfil.parametre["rappelConvois"] : null;
        $("#o_badgeConvois").text(vide ? "" : (r.aLivrer || 0) + (r.enRoute || 0)).toggle(!vide);
        if(vide || (parametre && !parametre.valeur)){
            conteneur.empty();
            return;
        }
        const parts = [];
        if(r.aLivrer) parts.push(`${r.aLivrer} à livrer`);
        if(r.enRoute) parts.push(`${r.enRoute} en route vers vous`);
        conteneur.html(`<button class="o_membresTitre" data-o-href="commerce.php" title="Membres à livrer et convois en route vers vous">Convois : ${parts.join(", ")}</button>`);
    }
    /**
    * Rappel sous les membres de l'alliance. Les convois sont relus du forum au plus tous les quarts d'heure (et à chaque
    * passage sur la page Commerce). Rien n'est écrit sur le forum.
    *
    * @param {jQuery} conteneur
    */
    static async afficherRappel(conteneur)
    {
        let resume = Donnees.lireStockage(CommerceConvois.CLE_RESUME);
        CommerceConvois.dessinerResume(resume, conteneur);
        if(location.pathname === "/commerce.php" || (resume && Date.now() - resume.date < CommerceConvois.DUREE_RESUME)) return;
        // lecture réservée une minute : un autre onglet ne relit pas en même temps, et une page quittée avant la fin
        // n'empêche pas la suivante de relire (la date entière n'est posée qu'une fois le forum lu)
        Donnees.ecrireStockage(CommerceConvois.CLE_RESUME, {...(resume || {}), date : Date.now() - CommerceConvois.DUREE_RESUME + CommerceConvois.RESERVE_RESUME});
        try{
            const vue = new CommerceConvois([], new ForumConvois(), {horsCommerce : true}), notes = await vue._forum.convois(Chaine.jour());
            if(notes) vue._notes = notes;
            resume = notes === null ? {date : Date.now(), absente : true} : CommerceConvois.resume(vue.etats());
            Donnees.ecrireStockage(CommerceConvois.CLE_RESUME, resume);
            CommerceConvois.dessinerResume(resume, conteneur);
        }catch(erreur){
            console.warn("Allianzzz : rappel des convois non mis à jour", erreur);
            // forum illisible : nouvel essai dans 10 minutes, pas à chaque page
            Donnees.ecrireStockage(CommerceConvois.CLE_RESUME, {...(Donnees.lireStockage(CommerceConvois.CLE_RESUME) || {}), date : Date.now() - CommerceConvois.DUREE_RESUME + ForumConvois.PAUSE_ECHEC});
        }
    }
}
// jours lus à l'affichage : ceux de l'historique par défaut
CommerceConvois.JOURS = 7;
// convois en cours à l'envoi du formulaire : {date, avant}
CommerceConvois.CLE_PREVU = "allianzzz_convoiPrevu";
// convois envoyés par le joueur, jusqu'à leur arrivée : [{id, sujet (null : pas encore noté), joueur, n, m, fin (arrivée, ms)}]
CommerceConvois.CLE_ENVOYES = "allianzzz_convoisEnvoyes";
// convois à recevoir lus sur la page Commerce : [{de, bois, nourriture, arrivee}]
CommerceConvois.CLE_ENTRANTS = "allianzzz_convoisEntrants";
// convois notés sur le forum (ou retirés) par cet appareil, gardés quelques jours
CommerceConvois.CLE_ANNONCES = "allianzzz_convoisAnnonces";
CommerceConvois.CLE_RESUME = "allianzzz_convoisResume";
// « Livrer » cliqué hors de la page Commerce : membre à livrer à l'arrivée sur la page
CommerceConvois.CLE_LIVRER = "allianzzz_convoiALivrer";
// relecture des convois pour le rappel : au plus tous les quarts d'heure
CommerceConvois.DUREE_RESUME = 15 * 60 * 1000;
CommerceConvois.RESERVE_RESUME = 60 * 1000;
// une livraison prévue est oubliée au bout de 30 minutes
CommerceConvois.DUREE_PREVU = 30 * 60 * 1000;
// un convoi arrivé sans avoir été noté peut encore l'être pendant 2 jours
CommerceConvois.DUREE_NON_NOTE = 2 * 86400000;
// une annulation constatée mais pas encore publiée le reste pendant 7 jours (durée des journaux lus)
CommerceConvois.DUREE_CONSTAT = 7 * 86400000;

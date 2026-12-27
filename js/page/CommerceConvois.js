/*
 * page/CommerceConvois.js
 * Demandes de convois de l'alliance sur la page commerce.php : liste des demandes, bouton « Livrer », mes demandes
 * (création, clôture), et rattachement du convoi envoyé à sa demande une fois accepté par le jeu.
 **********************************************************************/

/**
* « Livrer » pré-remplit le formulaire du jeu et retient la livraison prévue. À l'envoi du formulaire, elle est marquée
* soumise ; au rechargement de la page, le nouveau convoi vers le demandeur est cherché parmi les convois en cours : trouvé,
* il est posté dans le sujet de la demande ; absent (refusé par le jeu), rien n'est compté. Un convoi compté qui disparaît
* des convois en cours avant son retour a été annulé dans le jeu : son annulation est postée. Une demande du joueur
* entièrement livrée d'après le forum est signalée au demandeur, qui la clôt lui-même après vérification (n'importe quel
* membre peut écrire un message de convoi sur le forum). Le nombre de demandes ouvertes est rappelé dans la colonne de gauche.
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
        this._demandes = [];
    }
    /* ------------------------------------------------------------------ */
    /* ---- Fonctions pures --------------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Quantités à livrer pour une demande : son reste, borné par les stocks et par ce que les ouvrières disponibles
    * transportent (pommes d'abord, bois avec la place restante).
    *
    * @param {Object} reste {n, m}
    * @param {Object} limites {nourriture, materiaux, transport}
    * @return {Object} {n, m}
    */
    static aLivrer(reste, limites)
    {
        const borne = (v) => Math.max(0, Math.floor(Number.isFinite(v) ? v : Infinity));
        const n = Math.min(reste.n, borne(limites.nourriture), borne(limites.transport));
        const m = Math.min(reste.m, borne(limites.materiaux), borne(limites.transport) - n);
        return {n : Math.max(0, n), m : Math.max(0, m)};
    }
    /**
    * Convoi apparu depuis « Livrer » : un envoi vers le demandeur qui n'était pas déjà en cours (même chargement et même
    * retour à 2 minutes près). Parmi plusieurs, celui qui a le chargement soumis.
    *
    * @param {Object} prevu {demandeur, avant : [{n, m, fin}], n, m}
    * @param {Array} convois PageCommerce.lireConvois (fin : moment)
    * @param {Array} comptes convois déjà comptés (CLE_ENVOYES) : écartés, un par entrée
    * @return {Object|null} le convoi
    */
    static nouveauConvoi(prevu, convois, comptes = [])
    {
        const memeJoueur = (a, b) => String(a).toLowerCase() === String(b).toLowerCase(),
            // convois déjà comptés (autre onglet, autre « Livrer ») : jamais repris pour cette livraison
            avant = [...(prevu.avant || []), ...comptes.filter((e) => memeJoueur(e.joueur, prevu.demandeur)).map((e) => ({n : e.n, m : e.m, fin : e.fin}))];
        const nouveaux = convois.filter((c) => c.envoi && memeJoueur(c.joueur, prevu.demandeur)).filter((c) => {
            const i = avant.findIndex((a) => a.n === c.nourriture && a.m === c.materiaux && Math.abs(a.fin - c.fin.valueOf()) < 120000);
            if(i < 0) return true;
            avant.splice(i, 1);
            return false;
        });
        return nouveaux.find((c) => c.nourriture === prevu.n && c.materiaux === prevu.m) || nouveaux[0] || null;
    }
    /**
    * Arrivée d'un convoi envoyé : la durée affichée par le jeu va jusqu'au retour des ouvrières, l'arrivée est à mi-chemin.
    *
    * @return {Number} ms
    */
    static arrivee(convoi, maintenant = Date.now())
    {
        return maintenant + Math.round(convoi.secondes / 2) * 1000;
    }
    /**
    * Convoi compté toujours en cours : même destinataire, même chargement et même retour à 2 minutes près.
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
    * Convois comptés annulés dans le jeu : absents des convois en cours plus de 2 minutes avant leur retour. Une absence
    * n'est retenue que si la page a montré d'autres envois (lecture des convois réussie) ou si le joueur a cliqué sur
    * « Annuler » pour ce convoi.
    *
    * @param {Array} envoyes convois comptés {id, sujet, joueur, n, m, fin, annule}
    * @param {Array} convois PageCommerce.lireConvois
    * @return {Array} les convois annulés
    */
    static annules(envoyes, convois, maintenant = Date.now())
    {
        const lecture = convois.some((c) => c.envoi), libres = convois.filter((c) => c.envoi);
        // chaque convoi en cours ne justifie qu'un convoi compté : de deux convois identiques vers le même joueur, celui
        // qui a été annulé n'est pas masqué par l'autre
        return envoyes.filter((e) => {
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
    * Résumé pour le rappel : demandes des autres qui attendent encore des ressources, et demandes du joueur.
    */
    /**
    * Le joueur est-il membre de l'alliance d'après la liste des membres enregistrée ? Vrai si la liste est inconnue :
    * seule une demande d'un ancien membre (qui a quitté l'alliance) n'est plus proposée à la livraison.
    */
    static estMembre(pseudo)
    {
        const membres = typeof Alliance !== "undefined" ? Object.keys(Alliance.membresActuels() || {}) : [];
        if(!membres.length) return true;
        const cherche = String(pseudo).toLowerCase();
        return membres.some((p) => p.toLowerCase() === cherche);
    }
    static resume(toutes, maintenant = Date.now())
    {
        // seules les demandes de part (chaîne) sont affichées : les autres ne sont pas comptées
        const demandes = toutes.filter((d) => d.part && !d.estExpiree(maintenant));
        const moi = String(monProfil.pseudo).toLowerCase(), miennes = demandes.filter((d) => d.demandeur.toLowerCase() === moi);
        const autres = demandes.filter((d) => d.demandeur.toLowerCase() !== moi && CommerceConvois.estMembre(d.demandeur)
            && (d.bilan(maintenant).reste.n > 0 || d.bilan(maintenant).reste.m > 0));
        return {date : maintenant, autres : autres.length, miennes : miennes.length};
    }
    /* ------------------------------------------------------------------ */
    /* ---- Page -------------------------------------------------------- */
    /* ------------------------------------------------------------------ */
    async executer()
    {
        $("#centre .Bas").first().before(`<div id="o_convois" class="simulateur o_centre o_marginT15"><h2>Demandes de convois de l'alliance</h2>
            <div id="o_convoisEtat">Chargement des demandes…</div><div id="o_convoisListes"></div></div>`);
        this._surveillerEnvoi()._surveillerAnnulation();
        // convois à recevoir : gardés pour la boîte Convois des autres pages
        this._entrantsLisibles = CommerceConvois.entrantsLisibles(this._convois);
        Donnees.ecrireStockage(CommerceConvois.CLE_ENTRANTS, this._convois.filter((c) => !c.envoi).map((c) => ({de : c.joueur, bois : c.materiaux, arrivee : c.fin.valueOf()})));
        // sous verrou : deux onglets de la page Commerce ne postent ni ne comptent deux fois le même convoi
        await Donnees.avecVerrou([CommerceConvois.CLE_ENVOYES], async () => {
            await this.rattacher();
            await this.rattraperDirects();
            await this.annulations();
        });
        await this.charger();
        // « Livrer » cliqué dans la boîte Convois d'une autre page
        const demandee = Donnees.lireStockage(CommerceConvois.CLE_LIVRER, null, sessionStorage);
        if(demandee){
            sessionStorage.removeItem(CommerceConvois.CLE_LIVRER);
            if(Date.now() - demandee.date < 5 * 60 * 1000 && !this._lu)
                Toast.afficher({...TOAST_WARNING, text : "Le forum n'a pas pu être lu en entier : rien n'est préparé (la part a pu être livrée entre-temps). Rechargez la page."});
            else if(Date.now() - demandee.date < 5 * 60 * 1000){
                if(demandee.pseudo){
                    // la boîte a pu être affichée avant une livraison d'un autre donneur : recalculé d'après le forum relu
                    const bois = this.partDirecte(demandee.pseudo);
                    if(bois > 0) this.livrerPart(demandee.pseudo, bois);
                    else Toast.afficher({...TOAST_INFO, text : `La part de ${Texte.echapper(demandee.pseudo)} a déjà été livrée ou demandée : rien n'est préparé.`});
                }
                else this.livrer(this._trouver(demandee.sujet));
            }
        }
        return this;
    }
    /**
    * Lit les demandes sur le forum et les affiche, avec l'avancement des requêtes pendant la lecture.
    */
    async charger()
    {
        const progression = this._forum.progression = new Progression();
        Progression.afficher(progression, "#o_convoisEtat");
        try{
            return await this._charger();
        }finally{
            progression.terminer();
            if(this._forum.progression === progression) this._forum.progression = null;
        }
    }
    async _charger()
    {
        // vrai une fois le forum lu en entier : « Livrer » demandé depuis la boîte n'est préparé qu'après une lecture réussie
        this._lu = false;
        let demandes;
        try{
            demandes = await this._forum.demandes();
        }catch(erreur){
            console.warn("Allianzzz : demandes de convois illisibles", erreur);
            $("#o_convoisEtat").text("Les demandes de convois n'ont pas pu être lues sur le forum (erreur réseau ou session expirée : rechargez la page).");
            return this;
        }
        if(demandes === null){
            $("#o_convoisEtat").text(`La section « ${ForumConvois.NOM_SECTION} » n'existe pas encore sur le forum : un administrateur du forum doit ouvrir le forum avec Allianzzz pour la créer.`);
            $("#o_convoisListes").empty();
            return this;
        }
        // convois reçus d'après les messages du jeu : notés dans les demandes du joueur, qui sont closes une fois reçues
        // convois en route vers le joueur, pas annoncés par leur expéditeur : notés dans sa demande
        const relire = !this._forum.incomplet && [await this.confirmerRecus(demandes), await this.annoncerEntrants(demandes)].some(Boolean);
        if(relire){
            try{
                demandes = await this._forum.demandes();
            }catch(erreur){
                console.warn("Allianzzz : demandes de convois illisibles", erreur);
                demandes = undefined;
            }
            // relecture ratée après une clôture : rien n'est affiché plutôt qu'un état périmé (demande close avec « Clore »)
            if(!demandes){
                $("#o_convoisEtat").text("Les demandes de convois n'ont pas pu être relues sur le forum (erreur réseau ou session expirée : rechargez la page).");
                $("#o_convoisListes").empty();
                return this;
            }
        }
        this._demandes = demandes;
        this._lu = !this._forum.incomplet;
        CommerceConvois.memoriserResume(this._demandes);
        $("#o_convoisEtat").empty();
        // l'historique, lu ensuite, a son propre texte d'attente
        this._forum.progression = null;
        this.afficher();
        // après l'affichage : un bilan ou un titre en retard n'empêche rien. Bilan des mois passés sur la page Commerce seulement
        if(this._lu && this._forum.actualiserTitres) (this._horsCommerce ? Promise.resolve() : this._forum.cloreMois()).then(() => this._forum.actualiserTitres()).catch((erreur) => console.warn("Allianzzz : titre du sujet non mis à jour", erreur));
        return this;
    }
    afficher()
    {
        // la chaîne de l'alliance suffit à suivre convois et demandes de part (page Commerce et boîte Convois)
        $("#o_convoisListes").html(this.blocChaine(Date.now()) + (this._horsCommerce ? "" : `<div id="o_convoisHistorique" class="o_chaineHistorique"></div>`));
        this._lier();
        if(!this._horsCommerce) this.chargerHistorique();
        return this;
    }
    /**
    * Boutons des demandes et de la chaîne : Livrer (demande ou part directe), Demander ma part, Clore.
    */
    _lier()
    {
        $("#o_convoisListes .o_livrer").click((e) => this.livrer(this._trouver($(e.currentTarget).attr("data-sujet"))));
        $("#o_convoisListes .o_livrerPart").click((e) => this.livrerPart($(e.currentTarget).attr("data-pseudo"), Number($(e.currentTarget).attr("data-bois"))));
        $("#o_demanderPart").click((e) => this.demanderPart(Number($(e.currentTarget).attr("data-bois")), $(e.currentTarget)));
        $("#o_convoisListes .o_clore").click((e) => this.clore(this._trouver($(e.currentTarget).attr("data-sujet")), $(e.currentTarget)));
        return this;
    }
    /**
    * Historique détaillé des convois de la chaîne, affiché sous le tableau de la chaîne sur la page Commerce.
    * Lecture asynchrone du forum (historiqueChaine) : le tableau de la chaîne s'affiche d'abord, l'historique
    * charge ensuite. Un clic rapide sur une autre période annule la lecture précédente.
    */
    chargerHistorique(jours = this._joursHistorique || 7)
    {
        if(typeof ForumConvois === "undefined" || typeof VueChaine === "undefined") return this;
        this._joursHistorique = jours;
        const jeton = this._jetonHistorique = (this._jetonHistorique || 0) + 1, conteneur = $("#o_convoisHistorique"),
            moi = typeof monProfil !== "undefined" && monProfil ? monProfil.pseudo : "", maintenant = Date.now(),
            periode = (n) => `<button type="button" class="o_button o_ar_filtre o_histo_periode${jours === n ? " o_ar_filtreActif" : ""}" aria-pressed="${jours === n}" data-jours="${n}">${n} jours</button>`;
        conteneur.html(`<p class="o_chaineTitre">Historique détaillé des convois</p><p class="o_ar_filtres"><span class="o_segments">${periode(7)}${periode(14)}${periode(30)}</span></p>
            <p class="o_ar_vide">Lecture de l'historique sur le forum…</p>`);
        conteneur.find(".o_histo_periode").click((e) => this.chargerHistorique(Number($(e.currentTarget).data("jours"))));
        // affichage immédiat des données en cache, puis rafraîchissement en arrière-plan
        const cache = Donnees.lireStockage(ForumConvois.CLE_CACHE, {}),
            afficherSuivi = (lu) => {
                const suivi = {...lu, convois : [...lu.convois, ...this.entrantsNonAnnonces(maintenant).map((c) => ({jour : Chaine.jour(maintenant), type : "jeu", donneur : c.de, destinataire : moi, bois : c.bois, arrivee : c.arrivee}))]};
                conteneur.html(`<p class="o_chaineTitre">Historique détaillé des convois</p><p class="o_ar_filtres"><span class="o_segments">${periode(7)}${periode(14)}${periode(30)}</span>
                    <button type="button" id="o_histoActualiser" class="o_button">Actualiser</button></p>${VueChaine.historiqueDetaille(suivi, moi, maintenant)}
                    <p class="o_chaineNote">D'après le forum de l'alliance : convois des demandes faites avec « Demander ma part » et livraisons directes (« Livrer » du tableau de la chaîne).
                    Un convoi est rangé au jour de sa demande ou de sa livraison, un convoi en route dans le tableau d'aujourd'hui. Les quantités sont celles des convois, même au-delà de la part demandée. Votre nom est en gras.</p>`);
                conteneur.find(".o_histo_periode").click((e) => this.chargerHistorique(Number($(e.currentTarget).data("jours"))));
                $("#o_histoActualiser").click(() => this.chargerHistorique());
            };
        if(Object.keys(cache).length) try{
            const apercu = ForumConvois.extraireHistorique(cache, jours, maintenant);
            if(apercu) afficherSuivi(apercu);
        }catch(e){}
        this._forum.historiqueChaine(jours, maintenant).then((suivi) => {
            if(jeton !== this._jetonHistorique) return;
            if(!suivi){
                conteneur.html(`<p class="o_chaineTitre">Historique détaillé des convois</p><p class="o_ar_vide">La section « ${ForumConvois.NOM_SECTION} » n'existe pas encore sur le forum.</p>`);
                return;
            }
            afficherSuivi(suivi);
        }).catch((erreur) => {
            if(jeton !== this._jetonHistorique) return;
            console.warn("Allianzzz : historique des convois non affiché", erreur);
            conteneur.html(`<p class="o_chaineTitre">Historique détaillé des convois</p><p class="o_ar_vide">Le forum n'a pas pu être lu (erreur réseau ou session expirée).</p>`);
        });
        return this;
    }
    /**
    * Bois en route vers le joueur d'après la page Commerce du jeu, envoyé par un membre de l'alliance et pas annoncé sur le
    * forum (expéditeur sans l'extension). Un convoi annoncé (demande de part ou livraison directe) n'y est pas.
    *
    * @return {Array} [{de, bois, arrivee (ms)}]
    */
    entrantsNonAnnonces(maintenant = Date.now(), demandes = [...(this._demandes || []), ...this.closesDuJour()])
    {
        const moi = String(monProfil.pseudo).toLowerCase(),
            annonces = [
                ...demandes.filter((d) => d.demandeur.toLowerCase() === moi)
                    .flatMap((d) => d.convois.map((c) => ({de : c.expediteur, bois : c.annonce ? c.annonce.m : c.materiaux, arrivee : c.arrivee}))),
                ...this.livraisonsDuJour().filter((l) => l.pseudo.toLowerCase() === moi).map((l) => ({de : l.donneur, bois : l.bois, arrivee : l.arrivee}))
            ];
        return Donnees.lireStockage(CommerceConvois.CLE_ENTRANTS, []).filter((c) => {
            if(!(c.bois > 0) || !(c.arrivee > maintenant) || !CommerceConvois.estMembre(c.de)) return false;
            const i = annonces.findIndex((a) => a.bois === c.bois && String(a.de).toLowerCase() === String(c.de).toLowerCase()
                && (!a.arrivee || Math.abs(a.arrivee - c.arrivee) <= DemandeConvoi.ECART_RECU));
            if(i >= 0) annonces.splice(i, 1);
            return i < 0;
        });
    }
    /**
    * Demandes de part d'aujourd'hui déjà closes : un convoi peut encore être en route pour elles.
    */
    closesDuJour()
    {
        return (this._forum && this._forum.closesAujourdhui) || [];
    }
    /**
    * Tous les convois à recevoir de la page ont-ils été lus ? Sinon (ligne écrite autrement par le jeu), un convoi absent de
    * la lecture ne peut pas être dit annulé.
    */
    static entrantsLisibles(convois)
    {
        const page = $("#centre").clone();
        page.find("script, style, [id^='o_']").remove();
        return page.length > 0 && (page.text().match(/Vous allez recevoir/g) || []).length === convois.filter((c) => !c.envoi).length;
    }
    /**
    * Note dans la demande de part du joueur les convois en route vers lui que leur expéditeur n'a pas annoncés (les autres
    * donneurs voient ce qui reste vraiment), et retire ceux que la page Commerce ne montre plus avant leur arrivée
    * (annulés). Page Commerce seulement : elle seule montre les convois en cours.
    *
    * @return {Promise<Boolean>} vrai si un message a été posté
    */
    async annoncerEntrants(demandes, maintenant = Date.now())
    {
        const moi = String(monProfil.pseudo).toLowerCase(),
            // demandes ouvertes, puis celles d'aujourd'hui déjà closes : un second convoi arrive parfois après la clôture
            suivies = [...demandes.filter((d) => !d.close), ...demandes.filter((d) => d.close), ...this.closesDuJour().filter((d) => !demandes.some((x) => x.sujet === d.sujet))],
            miennes = suivies.filter((d) => d.part && d.demandeur.toLowerCase() === moi && !d.estExpiree(maintenant));
        if(this._horsCommerce || !miennes.length) return false;
        const enCours = this._convois.filter((c) => !c.envoi).map((c) => ({expediteur : c.joueur, annonce : {n : c.nourriture, m : c.materiaux}, arrivee : c.fin.valueOf()}));
        let poste = false;
        try{
            await Donnees.avecVerrou([CommerceConvois.CLE_ANNONCES], async () => {
                // annonces de cet appareil : un autre onglet, qui a lu le forum avant, ne les poste pas une seconde fois
                const notes = Donnees.lireStockage(CommerceConvois.CLE_ANNONCES, []).filter((a) => a.arrivee > maintenant),
                    noter = (note) => { notes.push(note); Donnees.ecrireStockage(CommerceConvois.CLE_ANNONCES, notes); };
                for(const demande of miennes) for(const c of demande.convois.filter((x) => x.entrant && !x.recu && x.arrivee > maintenant + DemandeConvoi.ECART_RECU)){
                    if(!this._entrantsLisibles || enCours.some((e) => DemandeConvoi.memeConvoi(e, c)) || notes.some((a) => a.retire === c.id)) continue;
                    await this._forum.ajouter(demande, DemandeConvoi.messageAnnulation(c.id));
                    noter({retire : c.id, arrivee : c.arrivee});
                    demande.convois = demande.convois.filter((x) => x !== c);
                    poste = true;
                }
                for(const entrant of this.entrantsNonAnnonces(maintenant, suivies)){
                    // demande déjà couverte par un autre convoi : noté quand même, l'alliance voit tout ce qui est en route
                    const demande = miennes.find((d) => !d.close && d.bilan(maintenant).reste.m > 0) || miennes[0],
                        vu = enCours.find((e) => e.expediteur === entrant.de && e.annonce.m === entrant.bois && e.arrivee === entrant.arrivee);
                    if(!vu) continue;
                    const convoi = {id : "e" + Math.round(vu.arrivee / 1000).toString(36) + Math.random().toString(36).slice(2, 6), expediteur : vu.expediteur, nourriture : vu.annonce.n, materiaux : vu.annonce.m,
                        annonce : vu.annonce, arrivee : vu.arrivee, entrant : true};
                    if(notes.some((a) => a.annonce && !notes.some((r) => r.retire === a.id) && DemandeConvoi.memeConvoi(a, convoi))) continue;
                    await this._forum.ajouter(demande, DemandeConvoi.messageEntrant({...convoi, de : convoi.expediteur}));
                    noter(convoi);
                    demande.convois.push(convoi);
                    poste = true;
                }
            });
        }catch(erreur){
            // forum injoignable : réessayé au prochain affichage de la page Commerce
            console.warn("Allianzzz : convois en route non annoncés", erreur);
        }
        return poste;
    }
    /**
    * Bloc « Votre part du jour » (Chaine) : receveur, part à recevoir et bouton « Demander ma part » ; donneur, part à
    * envoyer et bois envoyé aujourd'hui pour les demandes. En dessous, la part de chaque membre et le reste de ses
    * demandes de bois ouvertes. Toujours affiché (pas de préférence : un membre ne peut pas sortir de la chaîne).
    *
    * @return {String} HTML
    */
    blocChaine(maintenant = Date.now())
    {
        if(typeof Chaine === "undefined") return "";
        const parts = Chaine.partsAlliance(), moi = typeof monProfil !== "undefined" && monProfil ? monProfil.pseudo : "",
            ma = Chaine.maPart(parts, moi), nb = (v) => numeral(Math.round(v)).format("0,0");
        if(!ma) return `<div class="o_chaine"><p class="o_chaineTitre">Votre part du jour</p><p>${parts
            ? "Votre terrain n'est pas encore connu de l'extension : rechargez la page."
            : "Part du jour inconnue : ouvrez la page des membres de l'alliance (Alliance → Membres) pour que l'extension lise les terrains."}</p></div>`;
        // demandes de la part du jour pas encore closes, par membre : leur reste, et le fait qu'il y en ait une. Une demande
        // tout en route ou livrée mais pas close compte : sans cela, « Demander ma part » et « Livrer » revenaient avant la
        // clôture (part reçue deux fois). Les autres demandes de bois (pour une construction…) ne font pas partie de la chaîne.
        const resteBois = new Map(), demandeBois = new Set(),
            servis = (this._forum && this._forum.servisAujourdhui) || new Set(),
            // bois déjà livré directement aujourd'hui à chacun (sujet des livraisons du jour)
            directs = (this._forum && this._forum.directsAujourdhui) || new Map(),
            restePartDe = (m) => Math.max(0, m.part - (directs.get(m.pseudo.toLowerCase()) || 0));
        for(const d of this._demandes){
            // demande de part d'un jour passé : plus servie (son demandeur la clôt) ; la part du jour peut être livrée
            if(!d.part || !(d.materiaux > 0) || d.estExpiree(maintenant)) continue;
            const cle = d.demandeur.toLowerCase();
            demandeBois.add(cle);
            resteBois.set(cle, (resteBois.get(cle) || 0) + d.bilan(maintenant).reste.m);
        }
        // convois à recevoir vus dans le jeu sans annonce sur le forum : ils servent ma demande de part
        const entrants = this.entrantsNonAnnonces(maintenant), boisEntrant = entrants.reduce((t, c) => t + c.bois, 0), cleMoi = String(moi).toLowerCase();
        if(resteBois.has(cleMoi)) resteBois.set(cleMoi, Math.max(0, resteBois.get(cleMoi) - boisEntrant));
        const incomplet = !!(this._forum && this._forum.incomplet);
        const production = `<p class="o_chaineDetail">Vous produisez ${nb(ma.production)} bois par jour, la part de chacun est de ${nb(parts.base)}.</p>`;
        let bloc;
        if(ma.part > 0){
            // ce qui a déjà été livré directement aujourd'hui est déduit de la part à demander
            const cle = String(moi).toLowerCase(), recu = directs.get(cle) || 0, aRecevoir = Math.max(0, restePartDe(ma) - boisEntrant),
                // place libre, moins le bois déjà en route vers le joueur (livraisons directes, convois vus dans le jeu) : il remplira l'entrepôt
                enRouteVersMoi = this.livraisonsDuJour().filter((l) => l.pseudo.toLowerCase() === cle && l.arrivee > maintenant).reduce((t, l) => t + l.bois, boisEntrant),
                libreBrut = Chaine.placeLibre(), libre = libreBrut === null ? null : Math.max(0, libreBrut - enRouteVersMoi), bois = Chaine.aDemander(aRecevoir, libre),
                ouverte = demandeBois.has(cle), reste = resteBois.get(cle) || 0;
            // part demandée aujourd'hui, retenue aussi d'après le forum (autre appareil, publication incertaine) : demande de
            // part faite aujourd'hui, ouverte ou déjà close (une demande d'hier close aujourd'hui ne compte pas)
            const faiteAujourdhui = this._demandes.some((d) => d.part && d.demandeur.toLowerCase() === cle
                && typeof ForumConvois !== "undefined" && ForumConvois.estAujourdhui(d.date, maintenant));
            if(faiteAujourdhui || servis.has(cle)){
                if(!Chaine.demandeeAujourdhui(maintenant)) Chaine.noterDemande(maintenant);
            }
            // forum lu en entier sans demande de part du jour (sujets supprimés…) : la note locale ne bloque plus le bouton
            else if(!incomplet && !ouverte) Chaine.oublierDemande(maintenant);
            bloc = `<p class="o_chaineMontant o_green">+ ${nb(ma.part)} bois</p>${production}
                ${libre === null
                    ? `<p class="o_chaineDetail o_red">Place libre de votre entrepôt de bois inconnue : ouvrez la page Construction, sinon la demande portera sur toute la part (le bois qui ne tient pas dans l'entrepôt serait perdu).</p>`
                    : `<p class="o_chaineDetail">Place libre dans votre entrepôt : <b>${nb(libre)}</b></p>`}
                ${recu > 0 ? `<p class="o_chaineDetail">Reçu directement aujourd'hui (tableau de la chaîne) : <b>${nb(recu)}</b></p>` : ""}
                ${incomplet
                    ? `<p class="o_chaineDetail o_red">Le forum n'a été lu qu'en partie : rechargez la page avant de demander votre part.</p>`
                    : ouverte
                    ? `<p class="o_chaineDetail">${reste > 0 ? `Votre demande est ouverte : il reste ${nb(reste)} bois à recevoir.`
                        : "Votre demande de bois est en route ou livrée : clôturez-la une fois reçue, pour pouvoir demander à nouveau."}</p>`
                    : Chaine.demandeeAujourdhui(maintenant)
                        ? `<p class="o_chaineDetail">Vous avez déjà demandé votre part aujourd'hui : prochaine demande demain.</p>`
                    : !aRecevoir
                        ? `<p class="o_chaineDetail">Votre part du jour est ${boisEntrant ? "en route ou déjà livrée" : "livrée directement"} : rien à demander.</p>`
                    : bois > 0
                        ? `<button type="button" id="o_demanderPart" class="o_button" data-bois="${bois}">Demander ma part : ${nb(bois)} bois</button>
                            <p class="o_chaineNote">Limitée à la place libre de l'entrepôt.</p>`
                        : `<p class="o_chaineDetail">Votre entrepôt de bois est plein : rien à demander.</p>`}`;
        }else if(ma.part < 0){
            const envoye = CommerceConvois.envoyePourDemandes(maintenant, this.envoisForum()) + this.envoyeDirect(), pourcent = Math.min(100, Math.round(envoye / -ma.part * 100));
            bloc = `<p class="o_chaineMontant o_red">− ${nb(-ma.part)} bois à envoyer</p>${production}
                <p class="o_chaineCompteur"><span>Envoyé aujourd'hui pour la chaîne : ${nb(envoye)}</span><span>${pourcent} %</span></p>
                <div class="o_chaineBarre" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pourcent}"><div style="width:${pourcent}%"></div></div>`;
        }else{
            bloc = `<p class="o_chaineMontant">0 bois</p>${production}`;
        }
        // action de chaque ligne : servir sa demande de part (Livrer), lui livrer sa part directement s'il ne l'a pas
        // demandée (Livrer), ou clore ma demande de part. Colonne « En route » : convois de sa demande de part et livraisons
        // directes du jour pas encore arrivés, avec leur expéditeur (un convoi inventé se repère à qui l'annonce)
        const livraisons = this.livraisonsDuJour(), totaux = {route : 0, recu : 0};
        const lignes = parts.membres.map((m) => {
            const cleM = m.pseudo.toLowerCase(), reste = resteBois.get(cleM) || 0, aLivrer = restePartDe(m), recu = directs.get(cleM) || 0,
                direct = this.partDirecte(m.pseudo) > 0, mienne = cleM === String(moi).toLowerCase(),
                demande = this._demandes.find((d) => d.part && d.materiaux > 0 && d.demandeur.toLowerCase() === cleM && !d.estExpiree(maintenant)),
                enRoute = [
                    // convois de ses demandes de part, y compris celle d'hier encore ouverte (convoi parti avant minuit) et
                    // celles d'aujourd'hui déjà closes
                    ...[...this._demandes, ...this.closesDuJour()].filter((d) => d.part && d.demandeur.toLowerCase() === cleM)
                        .flatMap((d) => d.convois.map((c) => ({de : c.expediteur, bois : DemandeConvoi.reel(c).m, arrivee : c.arrivee})).filter((c) => c.arrivee > maintenant && c.bois > 0)),
                    ...livraisons.filter((l) => l.pseudo.toLowerCase() === cleM && l.arrivee > maintenant).map((l) => ({de : l.donneur, bois : l.bois, arrivee : l.arrivee})),
                    ...(mienne ? entrants : [])
                ].sort((a, b) => a.arrivee - b.arrivee),
                heure = (t) => Chaine.heureParis(t, maintenant),
                colonneRoute = enRoute.map((c) => `<span class="o_chaineRoute">${nb(c.bois)} · ${heure(c.arrivee)} <small>(${Texte.echapper(c.de)})</small></span>`).join("<br/>") || "-",
                // reçu : convois arrivés de sa demande de part, et livraisons directes du jour moins celles encore en route (une
                // livraison à l'arrivée inconnue, rattrapée d'une version précédente, compte comme arrivée)
                directsEnRoute = livraisons.filter((l) => l.pseudo.toLowerCase() === cleM && l.arrivee > maintenant).reduce((t, l) => t + l.bois, 0),
                aujourdhui = Chaine.jour(maintenant),
                recuTotal = (demande ? demande.convois.filter((c) => c.arrivee <= maintenant && Chaine.jour(c.arrivee) === aujourdhui).reduce((t, c) => t + DemandeConvoi.reel(c).m, 0) : 0)
                    + Math.max(0, recu - directsEnRoute) + Math.max(0, (servis.get ? servis.get(cleM) || 0 : 0) - this.closesDuJour().filter((d) => d.demandeur.toLowerCase() === cleM).reduce((t, d) => t + d.bilanReel(maintenant).route.m, 0)),
                pourcent = m.part > 0 && recuTotal > 0 ? Math.round(recuTotal / m.part * 100) : null;
            totaux.route += enRoute.reduce((t, c) => t + c.bois, 0);
            totaux.recu += recuTotal;
            const action = direct ? `<button type="button" class="o_livrerPart" data-pseudo="${Texte.echapper(m.pseudo)}" data-bois="${aLivrer}">Livrer</button>`
                : demande && mienne ? `<button type="button" class="o_clore${demande.estComplete(maintenant) ? " o_highlight_success" : ""}" data-sujet="${Texte.echapper(demande.sujet)}">Clore</button>`
                : demande && reste > 0 && !incomplet && CommerceConvois.estMembre(demande.demandeur) ? `<button type="button" class="o_livrer" data-sujet="${Texte.echapper(demande.sujet)}">Livrer</button>`
                : "";
            // état de sa demande de part, et l'action de la ligne dessous (Livrer, Clore)
            const etat = demandeBois.has(cleM) ? (reste > 0 ? `reste ${nb(reste)}` : (demande && demande.estComplete(maintenant) ? "livrée" : "en route"))
                : servis.has(cleM) ? "reçue aujourd'hui" : recu > 0 && !aLivrer ? "livrée directement" : m.part > 0 ? "non demandée" : "-";
            return `<tr class="${mienne ? "o_mienne" : ""}"><td>${Texte.echapper(m.pseudo)}</td><td class="o_right ${m.part > 0 ? "o_green" : m.part < 0 ? "o_red" : ""}">${m.part > 0 ? "+ " : m.part < 0 ? "− " : ""}${nb(Math.abs(m.part))}</td>
                <td class="o_right">${etat}${action ? `<span class="o_chaineAction">${action}</span>` : ""}</td>
                <td class="o_right">${colonneRoute}</td>
                <td class="o_right">${recuTotal > 0 ? nb(recuTotal) + (pourcent !== null ? ` <small>(${pourcent} %)</small>` : "") : "-"}</td></tr>`;
        }).join("");
        return `<div class="o_chaine"><p class="o_chaineTitre">Votre part du jour</p>${bloc}
            <div class="o_chaineAlliance"><p class="o_chaineTitre">Chaîne de l'alliance (${parts.membres.length} membres)</p>
            <table class="o_maxWidth" cellspacing=0><thead><tr class="ligne_paire"><th>Membre</th><th class="o_right">Part du jour</th><th class="o_right">Demande de sa part</th><th class="o_right">En route (arrivée)</th><th class="o_right">Reçu (total)</th></tr></thead>
            <tbody>${lignes}</tbody>
            <tfoot><tr><td colspan="3">Total de l'alliance</td><td class="o_right">${totaux.route ? nb(totaux.route) : "-"}</td><td class="o_right">${totaux.recu ? nb(totaux.recu) : "-"}</td></tr></tfoot></table>
            <p class="o_chaineNote">Production : terrain de chasse × ${Chaine.BOIS_PAR_CM2} bois par jour, partagée en parts égales. « + » : à recevoir, « − » : à envoyer. « Livrer » sert sa demande de part, ou lui envoie sa part directement s'il ne l'a pas demandée ; « Clore » ferme votre demande une fois reçue. « En route » : bois, heure d'arrivée et expéditeur des convois pas encore arrivés (pour vous, aussi ceux que la page Commerce du jeu affiche sans annonce sur le forum) ; « Reçu » : bois arrivé, et la part de sa part reçue (demande de part et livraisons directes du jour). Une livraison directe est notée sur le forum (sujet « livraisons directes » du jour) : les autres donneurs ne livrent que ce qui manque. La part de la colonie d'un membre colonisé n'est pas comptée.</p></div></div>`;
    }
    /**
    * « Demander ma part » : publie une demande de bois du montant de la part, limitée à la place libre de l'entrepôt.
    */
    async demanderPart(bois, bouton)
    {
        if(!(bois > 0)) return this;
        bouton.prop("disabled", true);
        return this.publier(new DemandeConvoi({nourriture : 0, materiaux : bois, echeance : "", commentaire : Chaine.COMMENTAIRE, part : true}), bouton, () => Chaine.noterDemande());
    }
    _trouver(sujet)
    {
        return this._demandes.find((d) => String(d.sujet) === String(sujet)) || null;
    }
    /* ------------------------------------------------------------------ */
    /* ---- Actions ----------------------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Publie une demande du joueur (« Demander ma part »).
    *
    * @param {DemandeConvoi} demande
    * @param {jQuery} bouton désactivé pendant l'envoi
    * @param {Function} publiee appelée une fois la demande publiée
    */
    async publier(demande, bouton, publiee = null)
    {
        bouton.prop("disabled", true);
        try{
            try{
                await this._forum.creerDemande(demande);
            }catch(erreur){
                if(erreur.code !== "doublon") throw erreur;
                if(!confirm("Vous avez déjà une demande identique ouverte sur le forum. En publier une autre ?")){
                    bouton.prop("disabled", false);
                    return this;
                }
                await this._forum.creerDemande(demande, {doublon : true});
            }
            if(publiee) publiee();
            Toast.afficher({...TOAST_SUCCESS, text : "Demande publiée sur le forum de l'alliance."});
        }catch(erreur){
            Toast.afficher({...TOAST_ERROR, text : CommerceConvois.raison(erreur, "Une erreur réseau a empêché la publication de la demande.")});
            // envoi peut-être enregistré : pas de nouveau clic avant d'avoir relu le forum
            if(erreur.code === "incertain") return this.charger();
            bouton.prop("disabled", false);
            return this;
        }
        return this.charger();
    }
    /**
    * Clôt une demande du joueur : message de clôture avec ce qui a été livré, puis titre « [Close] ».
    */
    async clore(demande, bouton)
    {
        if(!demande) return this;
        const {livre} = demande.bilanReel(), maintenant = Date.now();
        // convois annoncés sur le forum, par expéditeur : à comparer avec ce que le jeu a vraiment livré
        const annonces = demande.convois.map((c) => `- ${c.expediteur} : ${DemandeConvoi.quantites(DemandeConvoi.reel(c).n, DemandeConvoi.reel(c).m)}${c.arrivee > maintenant ? " (en route)" : ""}`).join("\n");
        if(!confirm(`Clore la demande ? Reçu d'après le forum : ${DemandeConvoi.quantites(livre.n, livre.m)}.`
            + (annonces ? `\n\nConvois annoncés sur le forum :\n${annonces}\n\nVérifiez que vous les avez bien reçus dans le jeu.` : ""))) return this;
        bouton.prop("disabled", true);
        try{
            await CommerceConvois.cloreDemande(demande, this._forum, true);
        }catch(erreur){
            bouton.prop("disabled", false);
            Toast.afficher({...TOAST_ERROR, text : CommerceConvois.raison(erreur, "Une erreur réseau a empêché la clôture de la demande.")});
            return this;
        }
        Toast.afficher({...TOAST_SUCCESS, text : "Demande close."});
        return this.charger();
    }
    /**
    * Convois reçus par le joueur pour ses demandes ouvertes, lus dans les messages du jeu : chacun est noté dans le
    * sujet de sa demande (les autres donneurs voient le vrai reste, y compris les convois des membres sans l'extension),
    * et une demande entièrement reçue est close. Un convoi annoncé sur le forum sans message du jeu ne clôt jamais.
    *
    * @return {Promise<Boolean>} vrai si un message a été posté (les demandes sont à relire)
    */
    async confirmerRecus(demandes)
    {
        const moi = String(monProfil.pseudo).toLowerCase(),
            miennes = demandes.filter((d) => d.demandeur.toLowerCase() === moi && !d.close);
        if(!miennes.length || typeof ConvoisRecus === "undefined") return false;
        for(const d of miennes) d.creation = ForumConvois.instantForum(d.date);
        const depuis = Math.min(...miennes.map((d) => d.creation || Infinity));
        // dates illisibles : pas de relevé des convois reçus, mais les demandes de part des jours passés sont closes
        if(!isFinite(depuis)) return Donnees.avecVerrou([ConvoisRecus.CLE], () => this.cloreExpirees(miennes, ConvoisRecus.notes().closes)).catch(() => false);
        let poste = false;
        try{
            await Donnees.avecVerrou([ConvoisRecus.CLE], async () => {
                const {recus} = await ConvoisRecus.lire(depuis, Date.now(), this._forum.progression),
                    // livraisons directes au joueur, du jour et de la veille (convoi envoyé la veille, arrivé aujourd'hui)
                    directs = [...(this._forum.livraisonsAujourdhui || []), ...(this._forum.livraisonsHier || [])].filter((l) => String(l.pseudo).toLowerCase() === moi),
                    // relus sous le verrou : un autre onglet a pu noter ces convois ou clore la demande entre-temps
                    {postes, closes} = ConvoisRecus.notes(),
                    membresAlliance = typeof Alliance !== "undefined" && Alliance.membresActuels ? Object.keys(Alliance.membresActuels() || {}) : [];
                const notes = new Set([...Object.keys(postes), ...(this._forum.recusNotes || [])]),
                    membres = new Set(membresAlliance.map((p) => p.toLowerCase()));
                for(const {demande, recus : nouveaux} of ConvoisRecus.repartir(miennes, recus, directs, {notes, membres})){
                    for(const recu of nouveaux){
                        await this._forum.ajouter(demande, DemandeConvoi.messageRecu(recu));
                        ConvoisRecus.noter({poste : recu.id, sujet : demande.sujet});
                        poste = true;
                        demande.recus.push(recu);
                        demande.recu.n += recu.nourriture;
                        demande.recu.m += recu.materiaux;
                    }
                }
                for(const demande of miennes.filter((d) => d.estRecue() && !closes.some((c) => String(c.sujet) === String(d.sujet)))){
                    if(await CommerceConvois.cloreDemande(demande, this._forum, false, true)){
                        ConvoisRecus.noter({close : demande.sujet});
                        demande.close = true;
                        poste = true;
                        const de = [...new Set(demande.recus.map((r) => r.de))].map(Texte.echapper).join(", ");
                        Toast.afficher({...TOAST_SUCCESS, text : `Demande close automatiquement : reçu ${DemandeConvoi.quantites(demande.recu.n, demande.recu.m)} (${de}).`});
                    }
                }
                // demandes de part d'un jour passé encore incomplètes : closes, le reste est abandonné
                poste = (await this.cloreExpirees(miennes, closes)) || poste;
            });
        }catch(erreur){
            // messagerie ou forum injoignable : réessayé au prochain affichage
            console.warn("Allianzzz : convois reçus non relevés", erreur);
        }
        return poste;
    }
    /**
    * Clôt les demandes de part du joueur faites un jour passé et pas encore closes (« journée terminée ») : la part de la
    * veille n'est plus attendue, celle du jour peut être demandée.
    *
    * @return {Promise<Boolean>} vrai si une demande a été close
    */
    async cloreExpirees(miennes, closes = [], maintenant = Date.now())
    {
        let close = false;
        for(const demande of miennes.filter((d) => !d.close && d.estExpiree(maintenant) && !closes.some((c) => String(c.sujet) === String(d.sujet)))){
            if(await CommerceConvois.cloreDemande(demande, this._forum, false, "fin")){
                ConvoisRecus.noter({close : demande.sujet});
                close = true;
                Toast.afficher({...TOAST_INFO, text : `Demande de part d'hier close (journée terminée) : reçu ${DemandeConvoi.quantites(0, Math.max(demande.bilanReel(maintenant).livre.m, demande.recu.m))}. Vous pouvez demander votre part du jour.`});
            }
        }
        return close;
    }
    /**
    * Clôt une demande : message de clôture avec ce qui a été livré, puis titre « [Close] » (un titre refusé ne bloque
    * pas : la clôture est enregistrée par le message).
    *
    * @param {Boolean} lever lever l'erreur d'envoi au lieu de renvoyer faux
    * @return {Promise<Boolean>} faux si le message n'a pas pu être posté (refus, erreur réseau, message non retrouvé)
    */
    static async cloreDemande(demande, forum, lever = false, auto = false)
    {
        const {livre} = demande.bilanReel(), recu = auto === true ? demande.recu
            : auto === "fin" ? {n : Math.max(livre.n, demande.recu.n), m : Math.max(livre.m, demande.recu.m)} : {n : livre.n, m : livre.m};
        try{
            await forum.ajouter(demande, DemandeConvoi.messageCloture(recu.n, recu.m, auto));
        }catch(erreur){
            console.warn("Allianzzz : demande non close", erreur);
            if(lever) throw erreur;
            return false;
        }
        try{
            await forum.renommerClose(demande);
        }catch(erreur){
            console.warn("Allianzzz : titre de la demande close non modifié", erreur);
        }
        demande.close = true;
        return true;
    }
    /**
    * Pré-remplit le formulaire du jeu pour une demande et retient la livraison prévue.
    */
    livrer(demande)
    {
        if(!demande || !CommerceConvois.estMembre(demande.demandeur)) return this;
        if(this._horsCommerce){
            CommerceConvois.ecrireOnglet(CommerceConvois.CLE_LIVRER, {sujet : demande.sujet, date : Date.now()});
            Jeu.naviguer("commerce.php");
            return this;
        }
        const ouvrieres = PageCommerce.ouvrieresDisponibles();
        let {n, m} = CommerceConvois.aLivrer(demande.bilan().reste, {
                nourriture : PageCommerce.variableScript("max_nourriture"),
                materiaux : PageCommerce.variableScript("max_materiaux"),
                transport : ouvrieres ? ouvrieres.disponibles * Couts.chargeOuvriere() : Infinity
            });
        // donneur de la chaîne : le bois proposé ne dépasse pas ce qu'il reste à envoyer de sa part (modifiable dans le formulaire)
        // seulement pour une demande de la part du jour : une autre demande de bois ne fait pas partie de la chaîne
        const restePart = demande.part ? CommerceConvois.restePart(Date.now(), this.envoyeDirect(), this.envoisForum()) : null;
        if(CommerceConvois.partEnvoyee(restePart)) return this;
        if(restePart !== null && m > restePart) m = restePart;
        if(!n && !m){
            Toast.afficher({...TOAST_WARNING, text : "Aucune ressource ni ouvrière disponible pour cette demande."});
            return this;
        }
        CommerceConvois.remplir("pseudo_convoi", demande.demandeur, false);
        CommerceConvois.remplir("input_nbNourriture", n);
        CommerceConvois.remplir("input_nbMateriaux", m);
        CommerceConvois.ecrireOnglet(CommerceConvois.CLE_PREVU, {sujet : demande.sujet, demandeur : demande.demandeur, part : !!demande.part, date : Date.now(), soumis : false,
            avant : this._convois.filter((c) => c.envoi).map((c) => ({n : c.nourriture, m : c.materiaux, fin : c.fin.valueOf()}))});
        $("input[name='convoi']")[0]?.scrollIntoView({block : "center"});
        Toast.afficher({...TOAST_INFO, text : `Convoi pour ${Texte.echapper(demande.demandeur)} prêt : vérifiez puis lancez-le. Il sera compté une fois accepté par le jeu.`});
        return this;
    }
    /**
    * Convoi compté puis annulé : son bois est retiré du compteur, s'il a été envoyé aujourd'hui (le compteur d'un autre
    * jour est déjà remis à zéro).
    */
    static decompter(envoye)
    {
        if(typeof Chaine === "undefined" || envoye.jour !== Chaine.jour()) return;
        Chaine.compter(-envoye.m);
    }
    /**
    * Bois qu'il reste au joueur à envoyer aujourd'hui pour sa part (donneur de la chaîne), sinon 0.
    */
    static restePart(maintenant = Date.now(), directs = 0, envoisForum = 0)
    {
        if(typeof Chaine === "undefined") return null;
        const ma = Chaine.maPart(Chaine.partsAlliance(), typeof monProfil !== "undefined" && monProfil ? monProfil.pseudo : "");
        return ma && ma.part < 0 ? Math.max(0, -ma.part - CommerceConvois.envoyePourDemandes(maintenant, envoisForum) - directs) : null;
    }
    /**
    * Bois envoyé aujourd'hui pour les demandes de part : le compteur de cet appareil, ou les convois du joueur notés
    * aujourd'hui sur le forum s'ils sont plus nombreux (envoyés depuis un autre appareil). Le plus grand des deux : un
    * même convoi n'est pas compté deux fois.
    */
    static envoyePourDemandes(maintenant = Date.now(), envoisForum = 0)
    {
        return Math.max(Chaine.envoyeAujourdhui(maintenant), envoisForum || 0);
    }
    /**
    * Bois des convois du joueur notés aujourd'hui sur le forum pour des demandes de part.
    */
    envoisForum()
    {
        const moi = typeof monProfil !== "undefined" && monProfil ? String(monProfil.pseudo).toLowerCase() : "";
        return (this._forum && this._forum.envoisAujourdhui && this._forum.envoisAujourdhui.get(moi)) || 0;
    }
    /**
    * Donneur qui a déjà envoyé toute sa part aujourd'hui : prévenu, rien n'est préparé.
    */
    static partEnvoyee(restePart)
    {
        if(restePart !== 0) return false;
        Toast.afficher({...TOAST_WARNING, text : "Vous avez déjà envoyé toute votre part du jour : rien à livrer pour la chaîne avant demain."});
        return true;
    }
    /**
    * Bois qu'on peut livrer directement à un membre (tableau de la chaîne) : sa part moins ce qu'il a reçu directement
    * aujourd'hui, 0 s'il a une demande de part en cours, a déjà reçu sa part par une demande aujourd'hui, est le joueur,
    * ou si le forum n'a été lu qu'en partie.
    */
    partDirecte(pseudo)
    {
        if(typeof Chaine === "undefined" || !pseudo || (this._forum && this._forum.incomplet)) return 0;
        const parts = Chaine.partsAlliance(), cle = String(pseudo).toLowerCase(),
            moi = typeof monProfil !== "undefined" && monProfil ? String(monProfil.pseudo).toLowerCase() : "",
            m = parts && parts.membres.find((x) => x.pseudo.toLowerCase() === cle);
        if(!m || !(m.part > 0) || cle === moi) return 0;
        if((this._demandes || []).some((d) => d.part && d.materiaux > 0 && d.demandeur.toLowerCase() === cle && !d.estExpiree())) return 0;
        if(this._forum && this._forum.servisAujourdhui && this._forum.servisAujourdhui.has(cle)) return 0;
        const directs = (this._forum && this._forum.directsAujourdhui) || new Map();
        return Math.max(0, m.part - (directs.get(cle) || 0));
    }
    /**
    * Livraisons directes du jour lues sur le forum (sujet du jour), toutes ou celles d'un donneur.
    */
    livraisonsDuJour(donneur = null)
    {
        const toutes = (this._forum && this._forum.livraisonsAujourdhui) || [];
        return donneur ? toutes.filter((l) => l.donneur.toLowerCase() === String(donneur).toLowerCase()) : toutes;
    }
    /**
    * Bois livré directement aujourd'hui par le joueur, d'après le forum : compté où qu'il ait été envoyé (autre appareil).
    */
    envoyeDirect()
    {
        const moi = typeof monProfil !== "undefined" && monProfil ? monProfil.pseudo : "";
        return moi ? this.livraisonsDuJour(moi).reduce((t, l) => t + l.bois, 0) : 0;
    }
    /**
    * « Livrer » du tableau de la chaîne : la part d'un membre sans demande ouverte, sans passer par le forum. Bois proposé :
    * sa part, limitée au reste de la part du joueur (donneur), aux stocks et aux ouvrières disponibles. Le convoi accepté par
    * le jeu est compté dans le bois envoyé aujourd'hui (rattacher).
    */
    livrerPart(pseudo, part)
    {
        if(!pseudo || !(part > 0) || !CommerceConvois.estMembre(pseudo)) return this;
        if(this._horsCommerce){
            CommerceConvois.ecrireOnglet(CommerceConvois.CLE_LIVRER, {pseudo, bois : part, date : Date.now()});
            Jeu.naviguer("commerce.php");
            return this;
        }
        const restePart = CommerceConvois.restePart(Date.now(), this.envoyeDirect(), this.envoisForum()), ouvrieres = PageCommerce.ouvrieresDisponibles();
        if(CommerceConvois.partEnvoyee(restePart)) return this;
        const {m} = CommerceConvois.aLivrer({n : 0, m : restePart !== null ? Math.min(part, restePart) : part}, {
            nourriture : 0,
            materiaux : PageCommerce.variableScript("max_materiaux"),
            transport : ouvrieres ? ouvrieres.disponibles * Couts.chargeOuvriere() : Infinity
        });
        if(!m){
            Toast.afficher({...TOAST_WARNING, text : "Pas de bois ni d'ouvrière disponible pour ce convoi."});
            return this;
        }
        CommerceConvois.remplir("pseudo_convoi", pseudo, false);
        CommerceConvois.remplir("input_nbNourriture", 0);
        CommerceConvois.remplir("input_nbMateriaux", m);
        CommerceConvois.ecrireOnglet(CommerceConvois.CLE_PREVU, {sujet : null, demandeur : pseudo, date : Date.now(), soumis : false,
            avant : this._convois.filter((c) => c.envoi).map((c) => ({n : c.nourriture, m : c.materiaux, fin : c.fin.valueOf()}))});
        $("input[name='convoi']")[0]?.scrollIntoView({block : "center"});
        Toast.afficher({...TOAST_INFO, text : `Convoi de bois pour ${Texte.echapper(pseudo)} prêt : vérifiez puis lancez-le.`});
        return this;
    }
    /**
    * Livraison préparée (« Livrer ») : gardée pour l'onglet seulement (sessionStorage). Deux onglets qui préparent chacun
    * un convoi ne se remplacent pas l'un l'autre, et le convoi envoyé est rattaché à la demande préparée dans son onglet.
    */
    static ecrireOnglet(cle, valeur)
    {
        Donnees.ecrireStockage(cle, valeur, sessionStorage);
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
    /**
    * À l'envoi du formulaire du jeu : la livraison prévue est soumise si le destinataire est toujours le demandeur,
    * oubliée sinon.
    */
    _surveillerEnvoi()
    {
        $("input[name='convoi']").closest("form").on("submit", () => {
            const prevu = Donnees.lireStockage(CommerceConvois.CLE_PREVU, null, sessionStorage);
            if(!prevu) return;
            if(String($("#pseudo_convoi").val()).trim().toLowerCase() !== String(prevu.demandeur).toLowerCase()){
                sessionStorage.removeItem(CommerceConvois.CLE_PREVU);
                return;
            }
            // le délai de rattachement part de l'envoi du formulaire, pas du clic sur « Livrer »
            CommerceConvois.ecrireOnglet(CommerceConvois.CLE_PREVU, {...prevu, soumis : true, date : Date.now(),
                n : parseInt($("#nbNourriture").val()) || 0, m : parseInt($("#nbMateriaux").val()) || 0});
        });
        return this;
    }
    /**
    * Après l'envoi d'un convoi prévu : poste le convoi dans le sujet de la demande s'il apparaît dans les convois en cours.
    * Un convoi qui n'a pas pu être posté (erreur réseau) l'est au chargement suivant.
    */
    async rattacher()
    {
        const prevu = Donnees.lireStockage(CommerceConvois.CLE_PREVU, null, sessionStorage);
        if(!prevu) return this;
        // un convoi déjà trouvé (pas encore noté : forum injoignable) est gardé jusqu'au retour des ouvrières
        if(prevu.convoi ? !(prevu.convoi.fin > Date.now()) : Date.now() - prevu.date > CommerceConvois.DUREE_PREVU){
            sessionStorage.removeItem(CommerceConvois.CLE_PREVU);
            return this;
        }
        if(!prevu.soumis && !prevu.convoi) return this;
        const comptes = Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []);
        // déjà noté (onglet dupliqué avec sa livraison préparée) : rien à refaire
        if(prevu.convoi && comptes.some((e) => e.id === prevu.convoi.id)){
            sessionStorage.removeItem(CommerceConvois.CLE_PREVU);
            return this;
        }
        let convoi = prevu.convoi;
        if(!convoi){
            const trouve = CommerceConvois.nouveauConvoi(prevu, this._convois, comptes);
            if(!trouve){
                sessionStorage.removeItem(CommerceConvois.CLE_PREVU);
                Toast.afficher({...TOAST_WARNING, text : "Le convoi n'apparaît pas dans les convois en cours : il n'a pas été compté pour la demande."});
                return this;
            }
            convoi = {id : Date.now().toString(36), nourriture : trouve.nourriture, materiaux : trouve.materiaux, arrivee : CommerceConvois.arrivee(trouve), fin : trouve.fin.valueOf()};
            CommerceConvois.ecrireOnglet(CommerceConvois.CLE_PREVU, {...prevu, convoi});
        }
        // livraison directe de la part d'un membre (tableau de la chaîne) : notée dans le sujet des livraisons du jour, pour
        // que les autres donneurs ne lui livrent pas sa part une seconde fois, et comptée
        if(!prevu.sujet){
            let sujet;
            try{
                sujet = await this._forum.livraisonDirecte(convoi, prevu.demandeur);
            }catch(erreur){
                console.warn("Allianzzz : livraison directe non notée sur le forum", erreur);
                Toast.afficher({...TOAST_ERROR, text : `${CommerceConvois.raison(erreur, "Une erreur réseau a empêché de noter la livraison sur le forum.")} Nouvel essai au prochain chargement de la page.`});
                return this;
            }
            sessionStorage.removeItem(CommerceConvois.CLE_PREVU);
            // gardé pour noter son annulation et retirer son bois du compteur s'il est annulé dans le jeu
            const directs = Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []).filter((c) => c.fin > Date.now());
            // compté d'après le sujet du jour (envoyeDirect), pas dans le compteur de l'appareil : pas de double compte
            directs.push({id : convoi.id, sujet, direct : true, joueur : prevu.demandeur, n : convoi.nourriture, m : convoi.materiaux, fin : convoi.fin});
            Donnees.ecrireStockage(CommerceConvois.CLE_ENVOYES, directs);
            Toast.afficher({...TOAST_SUCCESS, text : `Convoi pour ${Texte.echapper(prevu.demandeur)} compté et noté dans les livraisons du jour.`});
            return this;
        }
        try{
            await this._forum.ajouter({sujet : prevu.sujet}, DemandeConvoi.messageConvoi(convoi));
        }catch(erreur){
            // la livraison prévue est gardée : nouvel essai au chargement suivant (tant qu'elle n'a pas expiré)
            console.warn("Allianzzz : convoi non enregistré sur le forum", erreur);
            Toast.afficher({...TOAST_ERROR, text : `${CommerceConvois.raison(erreur, "Une erreur réseau a empêché d'enregistrer le convoi sur le forum.")} Nouvel essai au prochain chargement de la page.`});
            return this;
        }
        sessionStorage.removeItem(CommerceConvois.CLE_PREVU);
        // convois envoyés pour des demandes, pour repérer ceux annulés dans le jeu
        const envoyes = Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []).filter((c) => c.fin > Date.now());
        // seul le bois d'une demande de la part du jour compte dans le bois envoyé pour la chaîne (jour : compté ce jour-là)
        const compte = prevu.part && typeof Chaine !== "undefined";
        envoyes.push({id : convoi.id, sujet : prevu.sujet, joueur : prevu.demandeur, n : convoi.nourriture, m : convoi.materiaux, fin : convoi.fin,
            ...(compte ? {jour : Chaine.jour()} : {})});
        Donnees.ecrireStockage(CommerceConvois.CLE_ENVOYES, envoyes);
        if(compte) Chaine.compter(convoi.materiaux);
        Toast.afficher({...TOAST_SUCCESS, text : `Convoi compté pour la demande de ${Texte.echapper(prevu.demandeur)}.`});
        return this;
    }
    /**
    * Livraisons directes comptées par une version qui ne les notait pas sur le forum : notées dans le sujet des livraisons
    * du jour tant que le convoi est en cours, pour que les autres donneurs et le tableau de la chaîne les voient.
    * Un échec réseau est retenté au chargement suivant.
    */
    async rattraperDirects()
    {
        const envoyes = Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []);
        let modifie = false;
        for(const e of envoyes){
            // livraison directe comptée dans le compteur de l'appareil par la version précédente : retirée du compteur,
            // elle est comptée d'après le forum
            if(e.direct && e.jour){
                if(typeof Chaine !== "undefined" && e.jour === Chaine.jour()) Chaine.compter(-e.m);
                delete e.jour;
                modifie = true;
                continue;
            }
            if(e.sujet || e.direct || e.annule || !(e.fin > Date.now())) continue;
            const enCours = this._convois.find((c) => CommerceConvois.estEnCours(e, [c]));
            if(!enCours) continue;
            try{
                // l'heure d'envoi n'est pas connue : l'arrivée (mi-chemin) ne peut pas être calculée, elle n'est pas notée
                e.sujet = await this._forum.livraisonDirecte({id : e.id, nourriture : e.n, materiaux : e.m, arrivee : 0, fin : e.fin}, e.joueur);
            }catch(erreur){
                console.warn("Allianzzz : livraison directe non notée sur le forum", erreur);
                break;
            }
            e.direct = true;
            // compté par l'ancienne version dans le compteur de l'appareil : il l'est désormais d'après le forum
            if(typeof Chaine !== "undefined") Chaine.compter(-e.m);
            delete e.jour;
            modifie = true;
            Toast.afficher({...TOAST_SUCCESS, text : `Convoi pour ${Texte.echapper(e.joueur)} noté dans les livraisons du jour.`});
        }
        if(modifie) Donnees.ecrireStockage(CommerceConvois.CLE_ENVOYES, envoyes);
        return this;
    }
    /**
    * Clic sur « Annuler » d'un convoi compté : retenu, pour poster son annulation au chargement suivant.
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
    * Poste l'annulation des convois comptés annulés dans le jeu, et oublie les convois revenus. Arrêt au premier échec :
    * cette annulation et les suivantes sont gardées pour un nouvel essai au prochain chargement.
    */
    async annulations()
    {
        const maintenant = Date.now(), envoyes = Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []).filter((e) => e.fin > maintenant),
            annules = CommerceConvois.annules(envoyes, this._convois, maintenant), restants = envoyes.filter((e) => !annules.includes(e));
        // chaque annulation traitée est enregistrée aussitôt : une page quittée en cours de route ne la retire pas deux
        // fois du compteur au chargement suivant
        const traites = [], enregistrer = () => Donnees.ecrireStockage(CommerceConvois.CLE_ENVOYES, envoyes.filter((e) => !traites.includes(e)));
        for(const [i, e] of annules.entries()){
            // convoi direct enregistré par une version qui ne le notait pas sur le forum : seulement retiré du compteur
            if(!e.sujet){
                traites.push(e);
                enregistrer();
                CommerceConvois.decompter(e);
                Toast.afficher({...TOAST_INFO, text : `Convoi pour ${Texte.echapper(e.joueur)} annulé : retiré du bois envoyé aujourd'hui.`});
                continue;
            }
            try{
                await this._forum.ajouter({sujet : e.sujet}, DemandeConvoi.messageAnnulation(e.id));
                traites.push(e);
                enregistrer();
                CommerceConvois.decompter(e);
                Toast.afficher({...TOAST_INFO, text : `Convoi pour ${Texte.echapper(e.joueur)} annulé : ${e.direct ? "retiré des livraisons du jour" : "retiré de sa demande"}.`});
            }catch(erreur){
                console.warn("Allianzzz : annulation de convoi non enregistrée sur le forum", erreur);
                restants.push(...annules.slice(i));
                break;
            }
        }
        Donnees.ecrireStockage(CommerceConvois.CLE_ENVOYES, restants);
        return this;
    }
    /* ------------------------------------------------------------------ */
    /* ---- Rappel dans la colonne de gauche ---------------------------- */
    /* ------------------------------------------------------------------ */
    static memoriserResume(demandes)
    {
        const resume = CommerceConvois.resume(demandes);
        Donnees.ecrireStockage(CommerceConvois.CLE_RESUME, resume);
        CommerceConvois.dessinerResume(resume);
    }
    /**
    * Nombre de demandes ouvertes : pastille de l'icône Convois du bandeau, et rappel sous les membres de l'alliance
    * (si la préférence l'affiche).
    *
    * @param {Object|null} r résumé
    * @param {jQuery} conteneur zone du rappel (#o_rappelConvois par défaut)
    */
    static dessinerResume(r, conteneur = $("#o_rappelConvois"))
    {
        const vide = !r || r.absente || (!r.autres && !r.miennes), parametre = typeof monProfil !== "undefined" && monProfil && monProfil.parametre ? monProfil.parametre["rappelConvois"] : null;
        $("#o_badgeConvois").text(vide ? "" : (r.autres || 0) + (r.miennes || 0)).toggle(!vide);
        if(vide || (parametre && !parametre.valeur)){
            conteneur.empty();
            return;
        }
        const parts = [];
        if(r.autres) parts.push(`${r.autres} demande(s) à livrer`);
        if(r.miennes) parts.push(`${r.miennes} à vous`);
        conteneur.html(`<button class="o_membresTitre" data-o-href="commerce.php" title="Demandes de convois ouvertes sur le forum de l'alliance">Convois : ${parts.join(", ")}</button>`);
    }
    /**
    * Rappel des demandes ouvertes sous les membres de l'alliance. Les demandes sont relues du forum au plus tous les
    * quarts d'heure (et à chaque passage sur la page Commerce). Rien n'est écrit sur le forum.
    *
    * @param {jQuery} conteneur
    */
    static async afficherRappel(conteneur)
    {
        const dessiner = (r) => CommerceConvois.dessinerResume(r, conteneur);
        let resume = Donnees.lireStockage(CommerceConvois.CLE_RESUME);
        dessiner(resume);
        if(location.pathname === "/commerce.php" || (resume && Date.now() - resume.date < CommerceConvois.DUREE_RESUME)) return;
        // date posée avant la lecture : un autre onglet ne relit pas en même temps
        Donnees.ecrireStockage(CommerceConvois.CLE_RESUME, {...(resume || {autres : 0, miennes : 0}), date : Date.now()});
        try{
            const forum = new ForumConvois(), demandes = await forum.demandes();
            if(demandes === null) resume = {date : Date.now(), absente : true};
            else resume = CommerceConvois.resume(demandes);
            Donnees.ecrireStockage(CommerceConvois.CLE_RESUME, resume);
            dessiner(resume);
        }catch(erreur){
            console.warn("Allianzzz : rappel des demandes de convois non mis à jour", erreur);
        }
    }
}
CommerceConvois.CLE_PREVU = "allianzzz_convoiPrevu";
CommerceConvois.CLE_ENVOYES = "allianzzz_convoisEnvoyes";
// convois à recevoir lus sur la page Commerce : [{de, bois, arrivee}]
CommerceConvois.CLE_ENTRANTS = "allianzzz_convoisEntrants";
// convois en route annoncés (ou retirés) par cet appareil dans la demande du joueur, gardés jusqu'à leur arrivée
CommerceConvois.CLE_ANNONCES = "allianzzz_convoisAnnonces";
CommerceConvois.CLE_RESUME = "allianzzz_convoisResume";
// « Livrer » cliqué hors de la page Commerce : demande à préparer à l'arrivée sur la page
CommerceConvois.CLE_LIVRER = "allianzzz_convoiALivrer";
// relecture des demandes pour le rappel : au plus tous les quarts d'heure
CommerceConvois.DUREE_RESUME = 15 * 60 * 1000;
// une livraison prévue est oubliée au bout de 30 minutes
CommerceConvois.DUREE_PREVU = 30 * 60 * 1000;

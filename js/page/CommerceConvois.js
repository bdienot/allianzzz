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
        this._forum = forum || new ForumConvois();
        this._demandes = [];
    }
    /* ------------------------------------------------------------------ */
    /* ---- Fonctions pures --------------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Quantité saisie : « 400000 », « 400 000 », « 400.000 », « 400k », « 2M », « 1,5M ».
    *
    * @return {Number} NaN si illisible
    */
    static lireQuantite(texte)
    {
        const brut = String(texte || "").replace(/\s/g, "");
        // « 400.000 » ou « 1,500,000 » sans suffixe : séparateurs de milliers (groupes d'exactement 3 chiffres)
        if(/^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*$/.test(brut)) return parseInt(brut.replace(/[.,]/g, ""));
        const m = brut.match(/^(\d+(?:[.,]\d+)?)([kKmM]?)$/);
        if(!m) return brut ? NaN : 0;
        const mult = {k : 1e3, m : 1e6}[m[2].toLowerCase()] || 1;
        return Math.round(parseFloat(m[1].replace(",", ".")) * mult);
    }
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
    * @return {Object|null} le convoi
    */
    static nouveauConvoi(prevu, convois)
    {
        const avant = [...(prevu.avant || [])], memeJoueur = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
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
        const lecture = convois.some((c) => c.envoi);
        return envoyes.filter((e) => e.fin - maintenant > 120000 && (lecture || e.annule) && !CommerceConvois.estEnCours(e, convois));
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
    static resume(demandes, maintenant = Date.now())
    {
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
        await this.rattacher();
        await this.annulations();
        await this.charger();
        // « Livrer » cliqué dans la boîte Convois d'une autre page
        const demandee = Donnees.lireStockage(CommerceConvois.CLE_LIVRER);
        if(demandee){
            localStorage.removeItem(CommerceConvois.CLE_LIVRER);
            if(Date.now() - demandee.date < 5 * 60 * 1000) this.livrer(this._trouver(demandee.sujet));
        }
        return this;
    }
    /**
    * Lit les demandes sur le forum et les affiche.
    */
    async charger()
    {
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
        this._demandes = demandes;
        CommerceConvois.memoriserResume(this._demandes);
        $("#o_convoisEtat").empty();
        this.afficher();
        return this;
    }
    afficher()
    {
        const maintenant = Date.now(), moi = String(monProfil.pseudo).toLowerCase(),
            autres = this._demandes.filter((d) => d.demandeur.toLowerCase() !== moi),
            miennes = this._demandes.filter((d) => d.demandeur.toLowerCase() === moi),
            q = (n, m) => DemandeConvoi.quantites(n, m) === "rien" ? "-" : DemandeConvoi.quantites(n, m),
            echeance = (d) => d.echeance ? `<span class="${d.estEnRetard(maintenant) ? "o_red" : ""}">${moment(d.echeance, "YYYY-MM-DD").format("DD/MM/YYYY")}</span>` : "-";
        let html = `<table class="o_maxWidth" cellspacing=0><thead><tr class="ligne_paire"><th>Demandeur</th><th>Reste à envoyer</th><th>En route</th><th>Échéance</th><th></th></tr></thead><tbody>`;
        html += autres.map((d, i) => {
            const {reste, route} = d.bilan(maintenant), rien = !reste.n && !reste.m, membre = CommerceConvois.estMembre(d.demandeur);
            return `<tr class="${i % 2 ? "ligne_paire" : ""}"><td title="${Texte.echapper(d.commentaire)}">${Texte.echapper(d.demandeur)}${d.commentaire ? " *" : ""}</td>
                <td>${q(reste.n, reste.m)}</td><td>${q(route.n, route.m)}</td><td>${echeance(d)}</td>
                <td>${rien ? "" : membre ? `<button class="o_livrer" data-sujet="${Texte.echapper(d.sujet)}">Livrer</button>` : `<span class="o_red_light">N'est plus dans l'alliance</span>`}</td></tr>`;
        }).join("") || `<tr><td colspan=5>Aucune demande ouverte.</td></tr>`;
        html += `</tbody></table><h3 class="o_marginT15">Mes demandes</h3><table class="o_maxWidth" cellspacing=0><thead><tr class="ligne_paire"><th>Demandé</th><th>Livré</th><th>En route</th><th>Reste</th><th>Échéance</th><th></th></tr></thead><tbody>`;
        html += miennes.map((d, i) => {
            const {livre, route, reste} = d.bilan(maintenant),
                convois = d.convois.filter((c) => c.arrivee > maintenant).map((c) => `${Texte.echapper(c.expediteur)} : ${q(c.nourriture, c.materiaux)}, arrivée le ${moment(c.arrivee).format("DD/MM à HH[h]mm")}`).join("<br/>");
            return `<tr class="${i % 2 ? "ligne_paire" : ""}"><td>${q(d.nourriture, d.materiaux)}</td><td>${q(livre.n, livre.m)}</td>
                <td>${convois || "-"}</td><td>${q(reste.n, reste.m)}</td><td>${echeance(d)}</td>
                <td>${d.estComplete(maintenant) ? `<span class="o_green" title="D'après les messages du forum : vérifiez ce que vous avez reçu dans le jeu, puis closez la demande">Tout semble livré</span> ` : ""}<button class="o_clore${d.estComplete(maintenant) ? " o_highlight_success" : ""}" data-sujet="${Texte.echapper(d.sujet)}">Clore</button></td></tr>`;
        }).join("") || `<tr><td colspan=6>Aucune demande ouverte.</td></tr>`;
        html += `</tbody></table><div class="o_marginT15"><button id="o_nouvelleDemande">Nouvelle demande</button></div>
            <form id="o_formDemande" class="o_marginT15" style="display:none"><table style="margin:auto;text-align:left">
            <tr><td>Pommes</td><td><input id="o_demandeN" type="text" placeholder="ex. 400k" style="width:200px"/></td></tr>
            <tr><td>Bois</td><td><input id="o_demandeM" type="text" placeholder="ex. 2M" style="width:200px"/></td></tr>
            <tr><td>Pour le</td><td><input id="o_demandeE" type="date" min="${moment().format("YYYY-MM-DD")}" style="width:200px"/> (facultatif)</td></tr>
            <tr><td>Commentaire</td><td><input id="o_demandeC" type="text" maxlength="300" style="width:300px"/></td></tr>
            <tr><td colspan=2 style="text-align:center"><button id="o_publierDemande" type="submit">Publier sur le forum</button></td></tr></table></form>`;
        $("#o_convoisListes").html(html);
        $("#o_convoisListes .o_livrer").click((e) => this.livrer(this._trouver($(e.currentTarget).attr("data-sujet"))));
        $("#o_convoisListes .o_clore").click((e) => this.clore(this._trouver($(e.currentTarget).attr("data-sujet")), $(e.currentTarget)));
        $("#o_nouvelleDemande").click(() => {
            const formulaire = $("#o_formDemande");
            // à l'ouverture, champs vides seulement : une saisie en cours n'est pas écrasée
            if(!formulaire.is(":visible")){
                const quantites = CommerceConvois.quantitesPreremplies();
                if(quantites){
                    if(!$("#o_demandeN").val()) $("#o_demandeN").val(quantites.n ? numeral(quantites.n).format("0,0") : "");
                    if(!$("#o_demandeM").val()) $("#o_demandeM").val(quantites.m ? numeral(quantites.m).format("0,0") : "");
                }
            }
            formulaire.toggle();
        });
        $("#o_formDemande").on("submit", (e) => {
            e.preventDefault();
            this.publier();
        });
        return this;
    }
    /**
    * Quantités proposées dans une nouvelle demande, selon la préférence « Préremplir une nouvelle demande avec » :
    * capacité totale des entrepôts (0), place restante = capacité - stock (1, par défaut), rien (2).
    * La capacité vient du niveau des entrepôts (formule du jeu) ; un niveau inconnu laisse le champ vide.
    *
    * @return {Object|null} {n, m} (0 : champ laissé vide), null pour ne rien préremplir
    */
    static quantitesPreremplies()
    {
        const parametre = typeof monProfil !== "undefined" && monProfil && monProfil.parametre ? monProfil.parametre["preremplirConvoi"] : null,
            choix = parametre ? Number(parametre.valeur) : 1;
        if(choix !== 0 && choix !== 1) return null;
        const niveaux = (typeof monProfil !== "undefined" && monProfil && monProfil.niveauConstruction) || [],
            quantite = (construction, stock) => {
                const niveau = parseInt(niveaux[construction]);
                if(!Number.isInteger(niveau) || niveau < 0) return 0;
                const capacite = Couts.capaciteEntrepot(niveau);
                return choix === 0 ? capacite : Math.max(0, capacite - (Number(stock) || 0));
            };
        return {n : quantite(CONSTR.ENTREPOT_NOURRITURE, Jeu.nourriture), m : quantite(CONSTR.ENTREPOT_MATERIAUX, Jeu.materiaux)};
    }
    _trouver(sujet)
    {
        return this._demandes.find((d) => String(d.sujet) === String(sujet)) || null;
    }
    /* ------------------------------------------------------------------ */
    /* ---- Actions ----------------------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Publie une nouvelle demande du joueur.
    */
    async publier()
    {
        const n = CommerceConvois.lireQuantite($("#o_demandeN").val()), m = CommerceConvois.lireQuantite($("#o_demandeM").val());
        if(isNaN(n) || isNaN(m) || n + m <= 0){
            Toast.afficher({...TOAST_WARNING, text : "Indiquez une quantité de pommes ou de bois (ex. 400000, 400k, 2M)."});
            return this;
        }
        const bouton = $("#o_publierDemande").prop("disabled", true),
            demande = new DemandeConvoi({nourriture : n, materiaux : m, echeance : $("#o_demandeE").val() || "", commentaire : $("#o_demandeC").val()});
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
        const {livre} = demande.bilan(), maintenant = Date.now();
        // convois annoncés sur le forum, par expéditeur : à comparer avec ce que le jeu a vraiment livré
        const annonces = demande.convois.map((c) => `- ${c.expediteur} : ${DemandeConvoi.quantites(c.nourriture, c.materiaux)}${c.arrivee > maintenant ? " (en route)" : ""}`).join("\n");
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
    * Clôt une demande : message de clôture avec ce qui a été livré, puis titre « [Close] » (un titre refusé ne bloque
    * pas : la clôture est enregistrée par le message).
    *
    * @param {Boolean} lever lever l'erreur d'envoi au lieu de renvoyer faux
    * @return {Promise<Boolean>} faux si le message n'a pas pu être posté (refus, erreur réseau, message non retrouvé)
    */
    static async cloreDemande(demande, forum, lever = false)
    {
        const {livre} = demande.bilan();
        try{
            await forum.ajouter(demande, DemandeConvoi.messageCloture(livre.n, livre.m));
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
            Donnees.ecrireStockage(CommerceConvois.CLE_LIVRER, {sujet : demande.sujet, date : Date.now()});
            Jeu.naviguer("commerce.php");
            return this;
        }
        const ouvrieres = PageCommerce.ouvrieresDisponibles(),
            {n, m} = CommerceConvois.aLivrer(demande.bilan().reste, {
                nourriture : PageCommerce.variableScript("max_nourriture"),
                materiaux : PageCommerce.variableScript("max_materiaux"),
                transport : ouvrieres ? ouvrieres.disponibles * Couts.chargeOuvriere() : Infinity
            });
        if(!n && !m){
            Toast.afficher({...TOAST_WARNING, text : "Aucune ressource ni ouvrière disponible pour cette demande."});
            return this;
        }
        CommerceConvois.remplir("pseudo_convoi", demande.demandeur, false);
        CommerceConvois.remplir("input_nbNourriture", n);
        CommerceConvois.remplir("input_nbMateriaux", m);
        Donnees.ecrireStockage(CommerceConvois.CLE_PREVU, {sujet : demande.sujet, demandeur : demande.demandeur, date : Date.now(), soumis : false,
            avant : this._convois.filter((c) => c.envoi).map((c) => ({n : c.nourriture, m : c.materiaux, fin : c.fin.valueOf()}))});
        $("input[name='convoi']")[0]?.scrollIntoView({block : "center"});
        Toast.afficher({...TOAST_INFO, text : `Convoi pour ${Texte.echapper(demande.demandeur)} prêt : vérifiez puis lancez-le. Il sera compté une fois accepté par le jeu.`});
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
    /**
    * À l'envoi du formulaire du jeu : la livraison prévue est soumise si le destinataire est toujours le demandeur,
    * oubliée sinon.
    */
    _surveillerEnvoi()
    {
        $("input[name='convoi']").closest("form").on("submit", () => {
            const prevu = Donnees.lireStockage(CommerceConvois.CLE_PREVU);
            if(!prevu) return;
            if(String($("#pseudo_convoi").val()).trim().toLowerCase() !== String(prevu.demandeur).toLowerCase()){
                localStorage.removeItem(CommerceConvois.CLE_PREVU);
                return;
            }
            Donnees.ecrireStockage(CommerceConvois.CLE_PREVU, {...prevu, soumis : true,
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
        const prevu = Donnees.lireStockage(CommerceConvois.CLE_PREVU);
        if(!prevu) return this;
        if(Date.now() - prevu.date > CommerceConvois.DUREE_PREVU){
            localStorage.removeItem(CommerceConvois.CLE_PREVU);
            return this;
        }
        if(!prevu.soumis && !prevu.convoi) return this;
        let convoi = prevu.convoi;
        if(!convoi){
            const trouve = CommerceConvois.nouveauConvoi(prevu, this._convois);
            if(!trouve){
                localStorage.removeItem(CommerceConvois.CLE_PREVU);
                Toast.afficher({...TOAST_WARNING, text : "Le convoi n'apparaît pas dans les convois en cours : il n'a pas été compté pour la demande."});
                return this;
            }
            convoi = {id : Date.now().toString(36), nourriture : trouve.nourriture, materiaux : trouve.materiaux, arrivee : CommerceConvois.arrivee(trouve), fin : trouve.fin.valueOf()};
            Donnees.ecrireStockage(CommerceConvois.CLE_PREVU, {...prevu, convoi});
        }
        try{
            await this._forum.ajouter({sujet : prevu.sujet}, DemandeConvoi.messageConvoi(convoi));
        }catch(erreur){
            // la livraison prévue est gardée : nouvel essai au chargement suivant (tant qu'elle n'a pas expiré)
            console.warn("Allianzzz : convoi non enregistré sur le forum", erreur);
            Toast.afficher({...TOAST_ERROR, text : `${CommerceConvois.raison(erreur, "Une erreur réseau a empêché d'enregistrer le convoi sur le forum.")} Nouvel essai au prochain chargement de la page.`});
            return this;
        }
        localStorage.removeItem(CommerceConvois.CLE_PREVU);
        // convois envoyés pour des demandes, pour repérer ceux annulés dans le jeu
        const envoyes = Donnees.lireStockage(CommerceConvois.CLE_ENVOYES, []).filter((c) => c.fin > Date.now());
        envoyes.push({id : convoi.id, sujet : prevu.sujet, joueur : prevu.demandeur, n : convoi.nourriture, m : convoi.materiaux, fin : convoi.fin});
        Donnees.ecrireStockage(CommerceConvois.CLE_ENVOYES, envoyes);
        Toast.afficher({...TOAST_SUCCESS, text : `Convoi compté pour la demande de ${Texte.echapper(prevu.demandeur)}.`});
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
        for(const [i, e] of annules.entries()){
            try{
                await this._forum.ajouter({sujet : e.sujet}, DemandeConvoi.messageAnnulation(e.id));
                Toast.afficher({...TOAST_INFO, text : `Convoi pour ${Texte.echapper(e.joueur)} annulé : retiré de sa demande.`});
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
CommerceConvois.CLE_RESUME = "allianzzz_convoisResume";
// « Livrer » cliqué hors de la page Commerce : demande à préparer à l'arrivée sur la page
CommerceConvois.CLE_LIVRER = "allianzzz_convoiALivrer";
// relecture des demandes pour le rappel : au plus tous les quarts d'heure
CommerceConvois.DUREE_RESUME = 15 * 60 * 1000;
// une livraison prévue est oubliée au bout de 30 minutes
CommerceConvois.DUREE_PREVU = 30 * 60 * 1000;

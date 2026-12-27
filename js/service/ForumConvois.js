/*
 * service/ForumConvois.js
 * Section des demandes de convois du forum d'alliance : création par un administrateur, lecture des demandes, écriture
 * des demandes, convois et clôtures (DemandeConvoi).
 **********************************************************************/

/**
* La section « Convois Allianzzz » est visible de tous les membres : les demandes et les convois en cours se lisent aussi
* sur le forum. Elle est créée par l'extension du premier administrateur du forum qui ouvre le forum (les autres membres ne
* tentent jamais de la créer). Chaque membre retrouve la section par son nom.
*
* Chaque joueur a un sujet par mois, « Convois de Pseudo (12/2026) : état ». Ses demandes, les convois et les clôtures y sont
* des messages ajoutés à la suite, jamais modifiés (le forum ne signale pas une modification) ; seul le titre change, tenu à
* jour par l'extension du joueur (actualiserTitres). Une demande y va de son message « d » au suivant ; son id est
* « sujet#message », et les messages qui la concernent portent s=message. Les sujets des versions précédentes (un par
* demande, « [Ouverte] » ou « [Close] ») sont encore lus et complétés, sans être convertis. Le mois passé, l'extension du
* joueur y ajoute un bilan (cloreMois) et le titre devient « terminé, reçu 212M » : ce qui suit le bilan ne compte pas.
*
* Lecture : une requête pour la liste des sujets de la section, puis une par demande ouverte dont le sujet a changé
* depuis la dernière lecture (nombre de réponses et dernier message), l'une après l'autre. Les sujets closes
* (titre « [Close] ») ne sont pas relus.
*
* @class ForumConvois
* @constructor
* @param {ForumAlliance} client client du forum (window.forumGlobal par défaut)
*/
class ForumConvois
{
    constructor(client = null, {priorite = false} = {})
    {
        this._priorite = priorite;
        // avancement des requêtes (Progression), posé par CommerceConvois le temps d'un chargement affiché
        this.progression = null;
        this._client = client || (priorite ? new ForumAlliance({priorite : true}) : (window.forumGlobal || new ForumAlliance()));
    }
    /* ------------------------------------------------------------------ */
    /* ---- Lecture des réponses du forum (fonctions pures) -------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Sections listées dans une page ou une réponse du forum.
    *
    * @param {jQuery} racine document analysé
    * @return {Array} [{id, nom}]
    */
    static lireSections(racine)
    {
        const sections = [];
        racine.find("span[class*='forum']").each((i, span) => {
            const id = (String($(span).attr("class")).match(/\bforum(\d+)\b/) || [])[1];
            if(id && !sections.some((s) => s.id === id)) sections.push({id, nom : $(span).text().replace(/\s+/g, " ").trim()});
        });
        return sections;
    }
    /**
    * Une section porte-t-elle le nom de la section des convois (nom actuel ou nom d'une version précédente) ?
    */
    static estSection(nom)
    {
        return nom === ForumConvois.NOM_SECTION || ForumConvois.ANCIENS_NOMS.includes(nom);
    }
    /**
    * Id de la section des convois parmi des sections, la plus ancienne (plus petit id) si plusieurs portent son nom
    * ou un ancien nom : c'est celle où les demandes ont commencé, que tous les membres retrouvent.
    *
    * @return {String|null}
    */
    static idSection(sections)
    {
        const ids = sections.filter((s) => ForumConvois.estSection(s.nom)).map((s) => Number(s.id)).sort((a, b) => a - b);
        return ids.length ? String(ids[0]) : null;
    }
    /**
    * Sujets d'une section (réponse de callGetForum) : chaque sujet occupe deux lignes du tableau.
    *
    * @param {jQuery} racine réponse analysée
    * @return {Array} [{id, titre, auteur, reponses, dernier}] (dernier : auteur et date du dernier message)
    */
    static lireListe(racine)
    {
        const sujets = [];
        racine.find("#form_cat a.topic_forum").each((i, lien) => {
            const ligne = $(lien).closest("tr"), suivante = ligne.next("tr"),
                id = (String($(lien).attr("onclick") || "").match(/\d+/) || [])[0];
            if(!id) return;
            sujets.push({
                id,
                titre : $(lien).text().replace(/\s+/g, " ").trim(),
                auteur : suivante.find("a[href^='Membre.php']").first().text().trim(),
                reponses : parseInt(suivante.find("strong").first().text()) || 0,
                // sans le pseudo de l'auteur du dernier message (un membre nommé « Hier » fausserait la date)
                dernier : (() => { const d = ligne.find("td[rowspan] div").last().clone(); d.find("a").remove(); return d.text().replace(/\s+/g, " ").trim(); })()
            });
        });
        return sujets;
    }
    /**
    * Sujet (réponse de callGetTopic) : titre, fermé ou non, messages avec leur id, auteur et texte.
    *
    * @param {jQuery} racine réponse analysée
    * @param {String} id id du sujet
    * @return {Object} {id, titre, ferme, messages : [{id, auteur, date, texte}]} (date : « 07 déc. à 16h33 », heure de Paris)
    */
    static lireSujet(racine, id)
    {
        const messages = [];
        racine.find(".auteurForum").each((i, auteur) => {
            const contenu = $(auteur).nextAll(".messageForum").first().find("div[id^='editTopic'], div[id^='editMessage']").first();
            if(!contenu.length) return;
            const copie = contenu.clone();
            // crayon « Modifier » que le jeu ajoute dans ses propres messages
            copie.find("a[onclick*='editMessage'], a[onclick*='editTopic']").closest("span").remove();
            copie.find("br").replaceWith("\n");
            messages.push({
                id : contenu.attr("id").replace(/\D/g, ""),
                auteur : $(auteur).find("a[href^='Membre.php']").first().text().trim(),
                date : $(auteur).find("span").last().text().replace(/\s+/g, " ").trim(),
                texte : copie.text().split("\n").map((l) => l.trim()).join("\n").trim()
            });
        });
        // cadenas « Sujet Fermé » que le jeu met en fin de sujet ; une image dans un message ne compte pas
        const ferme = racine.find("img[src$='images/icone/lock.png']").filter((i, img) => !$(img).closest(".messageForum").length).length > 0;
        return {id, titre : racine.find("h2").first().text().trim(), ferme, messages};
    }
    /* ------------------------------------------------------------------ */
    /* ---- Sujet mensuel d'un joueur ----------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Mois (MM/AAAA, heure de Paris) d'un instant.
    */
    static moisSujet(instant = Date.now())
    {
        const [annee, mois] = (typeof Chaine !== "undefined" ? Chaine.jour(instant) : moment(instant).format("YYYY-MM-DD")).split("-");
        return `${mois}/${annee}`;
    }
    static titreJoueur(pseudo, etat, mois = ForumConvois.moisSujet())
    {
        return `Convois de ${pseudo} (${mois}) : ${etat}`.replace(/\s+/g, " ").trim();
    }
    /**
    * @return {Object|null} {pseudo, mois (MM/AAAA), moisIso (AAAA-MM), etat, ouverte, termine} d'après le titre, null pour un autre sujet
    */
    static sujetJoueur(titre)
    {
        const m = String(titre || "").replace(/\s+/g, " ").trim().match(/^Convois de (.+) \((\d{2}\/\d{4})\)(?: : ?(.*))?$/);
        return m ? {pseudo : m[1], mois : m[2], moisIso : m[2].slice(3) + "-" + m[2].slice(0, 2), etat : m[3] || "", ouverte : /^ouverte/.test(m[3] || ""), termine : /^terminé/.test(m[3] || "")} : null;
    }
    /**
    * État écrit dans le titre : « ouverte, reste 3M, en route 12,1M », « close, en route 9,2M » ou « aucune demande ».
    *
    * @param {Array} demandes DemandeConvoi du sujet
    */
    static etatJoueur(demandes, maintenant = Date.now(), bilan = null)
    {
        const court = (n) => numeral(n).format("0.[0]a").replace(/\s/g, "");
        if(bilan) return "terminé, reçu " + court(bilan.total);
        const ouvertes = demandes.filter((d) => !d.close),
            total = (liste, valeur) => liste.reduce((t, d) => { const v = valeur(d); return t + v.n + v.m; }, 0),
            route = total(demandes, (d) => d.bilanReel(maintenant).route), reste = total(ouvertes, (d) => d.bilan(maintenant).reste),
            suite = [reste ? "reste " + court(reste) : "", route ? "en route " + court(route) : ""].filter(Boolean);
        if(ouvertes.length) return ["ouverte", ...(suite.length ? suite : ["livrée"])].join(", ");
        return route ? "close, " + suite.join(", ") : "aucune demande";
    }
    /**
    * Demandes d'un sujet lu, chacune sous la forme d'un sujet (DemandeConvoi.depuisSujet). Sujet d'une version précédente :
    * lui-même. Sujet mensuel : une par message « d » de son auteur ; les autres messages vont à la demande qu'ils citent
    * (s), sinon à la dernière.
    */
    static demandesDuSujet(lu)
    {
        if(!lu || !lu.messages || !lu.messages.length) return [];
        if(!ForumConvois.sujetJoueur(lu.titre)) return [lu];
        const messages = [...lu.messages].sort((a, b) => Number(a.id) - Number(b.id)), demandes = [];
        for(const message of messages){
            const ligne = DemandeConvoi.lireLigne(message.texte);
            if(!ligne) continue;
            // mois terminé : rien ne compte après le bilan du joueur
            if(ligne.type === "b" && message.auteur === messages[0].auteur) break;
            if(ligne.type === "d"){
                if(message.auteur === messages[0].auteur) demandes.push({id : lu.id + "#" + message.id, titre : lu.titre, ferme : lu.ferme, messages : [message]});
                continue;
            }
            const demande = ligne.champs.s ? demandes.find((d) => d.id === lu.id + "#" + ligne.champs.s) : demandes[demandes.length - 1];
            if(demande) demande.messages.push(message);
        }
        return demandes;
    }
    /**
    * Bilan de fin de mois écrit par le joueur dans son sujet, null s'il n'y en a pas.
    */
    static bilanDuSujet(lu)
    {
        const messages = [...((lu && lu.messages) || [])].sort((a, b) => Number(a.id) - Number(b.id)),
            message = messages.find((m) => m.auteur === messages[0].auteur && DemandeConvoi.lireBilan(m.texte));
        return message ? DemandeConvoi.lireBilan(message.texte) : null;
    }
    /**
    * Date du forum sans « aujourd'hui » ni « hier » : elle reste juste dans un sujet gardé plusieurs jours.
    */
    static dateAbsolue(texte, quand = Date.now())
    {
        const jour = /aujourd|\bhier\b/i.test(texte || "") ? ForumConvois.jourForum(texte, quand) : null, heure = String(texte || "").match(/\d{1,2}\s*h\s*\d{2}/);
        if(!jour) return texte;
        const [a, m, j] = jour.split("-");
        return `${j} ${["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."][Number(m) - 1]} ${a}${heure ? " à " + heure[0] : ""}`;
    }
    /**
    * Lit un sujet sur le forum.
    */
    async _lire(id)
    {
        const lu = ForumConvois.lireSujet(ForumAlliance.contenuReponse(await this._client.consulterSujet(id)), id), quand = Date.now();
        if(ForumConvois.sujetJoueur(lu.titre)) for(const m of lu.messages) m.date = ForumConvois.dateAbsolue(m.date, quand);
        return lu;
    }
    /**
    * Signature d'un sujet de la liste : change à chaque message ajouté. Sujet mensuel : date du dernier message en absolu,
    * pour ne pas tout relire quand « aujourd'hui » devient « hier ».
    */
    static signature(sujet, maintenant = Date.now())
    {
        return sujet.reponses + "|" + ((ForumConvois.sujetJoueur(sujet.titre) && ForumConvois.instantForum(sujet.dernier, maintenant)) || sujet.dernier);
    }
    /* ------------------------------------------------------------------ */
    /* ---- Section ----------------------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Vrai si la page du forum affichée montre les outils d'administration (seul un administrateur peut créer une section).
    */
    static peutCreer()
    {
        return $("img[src='images/icone/outil.gif']").length > 0;
    }
    /**
    * Sur la page du forum : retient l'id de la section des convois si elle est listée ; sinon, pour un administrateur
    * seulement, la crée (visible). Un échec n'est pas retenté avant 24 h.
    *
    * @return {Promise<String|null>} id de la section
    */
    async preparer()
    {
        const id = ForumConvois.idSection(ForumConvois.lireSections($("#cat_forum")));
        if(id){
            ForumConvois.memoriserSection(id);
            return id;
        }
        const tentee = Number(localStorage.getItem(ForumConvois.CLE_CREATION)) || 0;
        if(!ForumConvois.peutCreer() || !$("#cat_forum").length || ForumConvois._enCreation || Date.now() - tentee < 24 * 3600 * 1000) return null;
        ForumConvois._enCreation = true;
        localStorage.setItem(ForumConvois.CLE_CREATION, String(Date.now()));
        try{
            const reponse = await this._client.creerSection(ForumConvois.NOM_SECTION),
                cree = ForumConvois.idSection(ForumConvois.lireSections(ForumAlliance.contenuReponse(reponse)));
            if(!cree) throw new Error("section absente de la réponse");
            ForumConvois.memoriserSection(cree);
            localStorage.removeItem(ForumConvois.CLE_CREATION);
            Toast.afficher({...TOAST_SUCCESS, text : `Section « ${ForumConvois.NOM_SECTION} » créée sur le forum : les membres y font leurs demandes de convois.`});
            return cree;
        }catch(erreur){
            console.warn("Allianzzz : section des convois non créée", erreur);
            return null;
        }finally{
            ForumConvois._enCreation = false;
        }
    }
    static memoriserSection(id)
    {
        if(localStorage.getItem(ForumConvois.CLE_SECTION) !== id) localStorage.setItem(ForumConvois.CLE_SECTION, id);
    }
    /**
    * Id de la section des convois : retenu, sinon cherché dans la liste des sections du forum.
    *
    * @param {Boolean} chercher ignorer l'id retenu
    * @return {Promise<String|null>}
    */
    async section(chercher = false)
    {
        const retenu = localStorage.getItem(ForumConvois.CLE_SECTION);
        // l'id retenu est revérifié une fois par session : une section plus ancienne a pu être retrouvée
        let verifiee = false;
        try{ verifiee = sessionStorage.getItem(ForumConvois.CLE_VERIFIEE) === "1"; }catch(e){}
        if(retenu && !chercher && verifiee) return retenu;
        const page = await this._suivre("Sections du forum", () => RequeteJeu.fetch({url : location.origin + "/alliance.php?forum_menu", priorite : this._priorite}));
        let sections = ForumConvois.lireSections(Dom.parseHtml(page));
        if(!sections.length){
            // liste des sections chargée par le forum après la page, comme le fait le jeu : callGetForum(), avec la
            // section citée dans la page s'il y en a une, sans argument sinon
            const autre = (String(page).match(/callGetForum\('?(\d+)/) || [])[1];
            sections = ForumConvois.lireSections(ForumAlliance.contenuReponse(await this._suivre("Sections du forum", () => this._client.consulterSection(autre))));
        }
        // aucune section lue (forum injoignable, page inattendue) : rien n'est conclu, l'id retenu reste
        if(!sections.length) return chercher ? null : retenu;
        const id = ForumConvois.idSection(sections);
        try{ sessionStorage.setItem(ForumConvois.CLE_VERIFIEE, "1"); }catch(e){}
        if(id) ForumConvois.memoriserSection(id);
        else localStorage.removeItem(ForumConvois.CLE_SECTION);
        return id;
    }
    /**
    * Fait une requête et la compte dans l'avancement affiché, s'il y en a un.
    */
    async _suivre(libelle, requete)
    {
        const progression = this.progression;
        progression?.prevoir(1, libelle);
        try{
            return await requete();
        }finally{
            progression?.avancer();
        }
    }
    /* ------------------------------------------------------------------ */
    /* ---- Lecture des demandes ---------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Demandes ouvertes de la section, relues des sujets qui ont changé depuis la dernière lecture.
    *
    * @return {Promise<Array|null>} DemandeConvoi, null si la section n'existe pas (ou plus)
    */
    async demandes()
    {
        let id = await this.section();
        if(!id) return null;
        let liste = await this._liste(id);
        if(!liste){
            // section retenue supprimée ou renommée : on la cherche à nouveau
            id = await this.section(true);
            if(!id) return null;
            liste = (await this._liste(id)) || [];
        }
        const cache = Donnees.lireStockage(ForumConvois.CLE_CACHE, {}), garde = {}, demandes = [], maintenant = Date.now(),
            aujourdhui = typeof Chaine !== "undefined" ? Chaine.jour(maintenant) : moment(maintenant).format("YYYY-MM-DD");
        // état de cette lecture, rangé dans this seulement à la fin : une lecture interrompue (erreur réseau) ne laisse pas
        // un état à moitié rempli (membres servis perdus, part livrée deux fois)
        // membres dont une demande de la part du jour, faite aujourd'hui, est déjà close : leur part du jour est reçue
        // (pseudo en minuscules → bois reçu pour elle)
        const servis = new Map();
        // un sujet de demande ouverte, de demande close aujourd'hui ou des livraisons du jour lu sans message : la lecture est
        // incomplète (les boutons de la chaîne sont masqués pour ce passage, une part pourrait sinon être livrée deux fois)
        let incomplet = false;
        // convois reçus (messages du jeu) déjà notés dans un sujet lu, ouvert ou clos ; bois envoyé aujourd'hui par chacun
        // pour des demandes de part (lignes c postées aujourd'hui)
        const recusNotes = new Set(), envois = new Map(), closes = [], miens = [],
            moi = typeof monProfil !== "undefined" && monProfil ? String(monProfil.pseudo).toLowerCase() : "";
        // sujet mensuel à lire : demande ouverte, message d'aujourd'hui, ou le mien dont le titre annonce encore un convoi ou
        // dont le mois est passé sans être terminé
        const joueurALire = (s) => {
            const joueur = ForumConvois.sujetJoueur(s.titre);
            return !!joueur && (joueur.ouverte || ForumConvois.estAujourdhui(s.dernier) || ((/en route/.test(joueur.etat) || (joueur.moisIso < aujourdhui.slice(0, 7) && !joueur.termine)) && String(s.auteur).toLowerCase() === moi));
        };
        const closeAujourdhui = (s) => s.titre.startsWith(DemandeConvoi.CLOSE) && ForumConvois.estAujourdhui(s.dernier),
            titreDuJour = ForumConvois.titreLivraisons(maintenant),
            titreHier = ForumConvois.titreLivraisons(typeof Chaine !== "undefined" ? Chaine.instantParis(ForumConvois.jourAvant(aujourdhui, 1), 12, 0) : maintenant - 86400000),
            livraisons = [], livraisonsHier = [];
        // une modification de message ne change pas la signature : un sujet gardé plus d'une heure, ou lu un autre jour
        // (ses dates « aujourd'hui » sont devenues « hier »), est relu
        const enCache = (s) => {
            const g = cache[s.id];
            return ForumConvois.estFrais(g, s, maintenant) && g.sujet && g.sujet.messages && g.sujet.messages[0] && typeof g.sujet.messages[0].date === "string" ? g : null;
        };
        const sujets = liste.filter((s) => s.titre.startsWith(DemandeConvoi.OUVERTE) || closeAujourdhui(s) || joueurALire(s) || s.titre === titreDuJour || s.titre === titreHier),
            progression = this.progression;
        progression?.prevoir(sujets.filter((s) => !enCache(s)).length, "Sujets du forum");
        for(const sujet of sujets){
            const signature = ForumConvois.signature(sujet, maintenant), connu = enCache(sujet), quand = connu ? connu.lu : maintenant;
            let lu = connu ? connu.sujet : null;
            if(!lu){
                lu = await this._lire(sujet.id);
                progression?.avancer();
            }
            // un sujet lu sans aucun message (réponse inattendue) n'est pas gardé : il sera relu la prochaine fois
            if(lu && lu.messages && lu.messages.length) garde[sujet.id] = {signature, sujet : lu, lu : quand};
            else{
                if(sujet.titre !== titreHier) incomplet = true;
                continue;
            }
            // sujets des livraisons directes du jour (tableau de la chaîne) et de la veille (convois arrivés aujourd'hui)
            if(sujet.titre === titreDuJour || sujet.titre === titreHier){
                (sujet.titre === titreDuJour ? livraisons : livraisonsHier).push(lu);
                continue;
            }
            const duSujet = ForumConvois.demandesDuSujet(lu).map((s) => DemandeConvoi.depuisSujet(s)).filter(Boolean);
            if(ForumConvois.sujetJoueur(sujet.titre) && String(sujet.auteur).toLowerCase() === moi) miens.push({sujet, lu, demandes : duSujet, bilan : ForumConvois.bilanDuSujet(lu)});
            for(const demande of duSujet){
                for(const r of demande.recus) recusNotes.add(r.id);
                if(demande.part) for(const c of demande.convois)
                    if(!String(c.id).startsWith("r") && c.poste && ForumConvois.estAujourdhui(c.poste)){
                        const cle = c.expediteur.toLowerCase();
                        envois.set(cle, (envois.get(cle) || 0) + DemandeConvoi.reel(c).m);
                    }
                if(!demande.close) demandes.push(demande);
                else if(demande.part && ForumConvois.estAujourdhui(demande.date)){
                    const cle = demande.demandeur.toLowerCase(), {livre, route} = demande.bilanReel(maintenant);
                    servis.set(cle, (servis.get(cle) || 0) + Math.max(demande.recu.m, livre.m + route.m));
                    closes.push(demande);
                }
            }
        }
        // demandes de part d'aujourd'hui déjà closes : un convoi peut encore être en route pour elles
        this.closesAujourdhui = closes;
        this._sujetsMiens = miens;
        this.servisAujourdhui = servis;
        this.incomplet = incomplet;
        this.recusNotes = recusNotes;
        this.envoisAujourdhui = envois;
        // bois livré directement aujourd'hui à chaque membre, d'après le sujet du jour ; livraisons de la veille
        this.livraisonsAujourdhui = ForumConvois.livraisons(livraisons);
        this.directsAujourdhui = ForumConvois.lireLivraisons(livraisons);
        this.livraisonsHier = ForumConvois.livraisons(livraisonsHier);
        ForumConvois.garderSujets(garde, cache, liste, maintenant);
        return demandes;
    }
    /* ------------------------------------------------------------------ */
    /* ---- Livraisons directes de la chaîne ----------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Titre du sujet des livraisons directes d'un jour (heure de Paris) : « Chaîne : livraisons directes du 22/12/2026 ».
    */
    static titreLivraisons(instant = Date.now())
    {
        const jour = typeof Chaine !== "undefined" ? Chaine.jour(instant) : moment(instant).format("YYYY-MM-DD"),
            [annee, mois, j] = jour.split("-");
        return `${ForumConvois.TITRE_LIVRAISONS} ${j}/${mois}/${annee}`;
    }
    /**
    * Bois livré directement à chaque membre d'après les sujets des livraisons du jour (plusieurs si deux membres l'ont
    * créé en même temps) : lignes « l » (livraison, de l'auteur du message), moins celles annulées par leur auteur (« x »).
    * Une même livraison (même auteur, même id) n'est comptée qu'une fois.
    *
    * @param {Array} sujets sujets lus (lireSujet)
    * @return {Map} pseudo en minuscules → bois
    */
    static lireLivraisons(sujets)
    {
        const directs = new Map();
        for(const {pseudo, bois} of ForumConvois.livraisons(sujets)) directs.set(pseudo.toLowerCase(), (directs.get(pseudo.toLowerCase()) || 0) + bois);
        return directs;
    }
    /**
    * Livraisons directes du jour, d'après le sujet du jour : une par convoi (auteur et id), sans les convois annulés par
    * leur auteur.
    *
    * @param {Array} sujets sujets lus (lireSujet)
    * @return {Array} [{donneur, pseudo, bois, arrivee (ms, 0 : inconnue)}], dans l'ordre du forum
    */
    static livraisons(sujets)
    {
        const vues = new Map();
        const messages = sujets.filter((s) => s && s.messages).flatMap((s) => s.messages).sort((a, b) => Number(a.id) - Number(b.id));
        for(const message of messages){
            const ligne = DemandeConvoi.lireLigne(message.texte);
            if(!ligne || !ligne.champs.i) continue;
            const cle = String(message.auteur).toLowerCase() + "|" + ligne.champs.i;
            if(ligne.type === "l" && !vues.has(cle)){
                const pseudo = DemandeConvoi.decoderPseudo(ligne.champs.j), bois = Math.max(0, parseInt(ligne.champs.m) || 0);
                if(pseudo && bois) vues.set(cle, {donneur : String(message.auteur), pseudo, bois, arrivee : ForumConvois.arriveeLivraison(ligne, message.texte)});
            }else if(ligne.type === "x") vues.delete(cle);
        }
        return [...vues.values()];
    }
    /**
    * Heure d'arrivée d'une livraison directe : champ a de la ligne, sinon « arrivée le JJ/MM à HHhMM » du texte (lignes
    * écrites avant le champ a). 0 si inconnue.
    */
    static arriveeLivraison(ligne, texte, maintenant = Date.now())
    {
        const a = parseInt(ligne.champs.a);
        if(a > 0) return a;
        const m = String(texte).match(/arrivée le (\d{2})\/(\d{2}) à (\d{2})h(\d{2})/);
        if(!m) return 0;
        const date = moment(maintenant).month(Number(m[2]) - 1).date(Number(m[1])).hours(Number(m[3])).minutes(Number(m[4])).seconds(0).milliseconds(0);
        // fin décembre, une arrivée début janvier est de l'année suivante
        if(date.valueOf() < maintenant - 180 * 86400000) date.add(1, "year");
        else if(date.valueOf() > maintenant + 180 * 86400000) date.subtract(1, "year");
        return date.valueOf();
    }
    /**
    * Note une livraison directe dans le sujet du jour, créé s'il n'existe pas encore.
    *
    * @param {Object} convoi {id, materiaux, arrivee (ms)}
    * @param {String} pseudo destinataire
    * @return {Promise<String>} id du sujet
    */
    async livraisonDirecte(convoi, pseudo)
    {
        this._listeCache = null;
        let id = await this.section();
        if(!id) throw new Error("Section des convois introuvable : la livraison n'a pas été notée sur le forum.");
        let liste = await this._liste(id);
        if(!liste){
            id = await this.section(true);
            liste = id ? await this._liste(id) : null;
            if(!liste) throw new Error("Section des convois introuvable sur le forum : la livraison n'a pas été notée.");
        }
        const titre = ForumConvois.titreLivraisons(), message = DemandeConvoi.messageLivraison(convoi, pseudo),
            premier = (l) => (l || []).filter((s) => s.titre === titre).map((s) => s.id).sort((a, b) => Number(a) - Number(b))[0];
        const sujet = premier(liste);
        if(sujet){
            await this.ajouter({sujet}, message);
            return sujet;
        }
        await this._client.creerSujet(titre, message, id);
        // le sujet créé : le plus récent de ce titre ouvert par le joueur (un autre membre a pu créer le sien en même temps)
        const moi = typeof monProfil !== "undefined" && monProfil ? String(monProfil.pseudo).toLowerCase() : "", apres = (await this._liste(id)) || [],
            miens = apres.filter((s) => s.titre === titre && String(s.auteur).toLowerCase() === moi).map((s) => s.id).sort((a, b) => Number(b) - Number(a));
        const cree = miens[0] || premier(apres);
        if(!cree) throw new Error("Le sujet des livraisons du jour n'apparaît pas sur le forum : la livraison n'a pas été notée.");
        return cree;
    }
    /**
    * Date d'un message du forum (« 17 déc. à 21h47 », ou « Pseudo 17 déc. à 21h47 » dans la liste des sujets, heure de
    * Paris) : est-ce aujourd'hui à Paris ?
    */
    /**
    * Jour (YYYY-MM-DD, heure de Paris) d'une date du forum : « aujourd'hui… », « hier… » ou « 07 déc. à 16h33 » (année
    * déduite : la plus récente qui ne soit pas dans le futur). null si illisible.
    */
    static jourForum(texte, maintenant = Date.now())
    {
        const t = String(texte || "").toLowerCase(), jour = (i) => typeof Chaine !== "undefined" ? Chaine.jour(i) : moment(i).format("YYYY-MM-DD");
        if(/aujourd/.test(t)) return jour(maintenant);
        if(/\bhier\b/.test(t)) return ForumConvois.jourAvant(jour(maintenant), 1);
        const m = t.match(/(\d{1,2})\s+(janv|févr|fevr|mars|avr|mai|juin|juil|août|aout|sept|oct|nov|déc|dec)\.?(?:\s+(\d{4}))?/);
        if(!m) return null;
        const mois = {janv : 1, "févr" : 2, fevr : 2, mars : 3, avr : 4, mai : 5, juin : 6, juil : 7, "août" : 8, aout : 8, sept : 9, oct : 10, nov : 11, "déc" : 12, dec : 12}[m[2]];
        const aujourdhui = jour(maintenant), annee = Number(aujourdhui.slice(0, 4)),
            candidat = (a) => `${a}-${String(mois).padStart(2, "0")}-${String(Number(m[1])).padStart(2, "0")}`;
        // année écrite (le forum ne l'affiche pas d'ordinaire) : prise telle quelle
        if(m[3]) return candidat(Number(m[3]));
        return candidat(annee) <= aujourdhui ? candidat(annee) : candidat(annee - 1);
    }
    /**
    * Instant (ms) d'une date du forum avec son heure (« 07 déc. à 16h33 », « aujourd'hui à 08h05 ») ; null si illisible.
    */
    static instantForum(texte, maintenant = Date.now())
    {
        const jour = ForumConvois.jourForum(texte, maintenant), h = String(texte || "").match(/(\d{1,2})\s*h\s*(\d{2})/);
        return jour && h && typeof Chaine !== "undefined" ? Chaine.instantParis(jour, h[1], h[2]) : null;
    }
    /**
    * Jour (YYYY-MM-DD) n jours du calendrier avant un jour donné, sans passer par les heures (changements d'heure).
    */
    static jourAvant(jour, n)
    {
        const [a, m, j] = String(jour).split("-").map(Number), d = new Date(Date.UTC(a, m - 1, j - n));
        return d.toISOString().slice(0, 10);
    }
    /**
    * Jour (YYYY-MM-DD) d'un sujet des livraisons directes, d'après son titre ; null pour un autre sujet.
    */
    static jourLivraisons(titre)
    {
        const m = String(titre || "").match(/^Chaîne : livraisons directes du (\d{2})\/(\d{2})\/(\d{4})$/);
        return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
    }
    /**
    * Suivi de la chaîne sur les derniers jours, d'après le forum : convois des demandes de part du jour et livraisons
    * directes, et demandes de part. Les sujets clos ne changent plus : ils sont gardés (CLE_CACHE) et relus
    * seulement s'ils ont changé.
    *
    * @param {Number} jours nombre de jours, aujourd'hui compris
    * @return {Promise<Object|null>} {debut (premier jour de la période), convois : [{jour, type ("demande" | "direct"), donneur, destinataire, bois,
    *   arrivee}], demandes : [{jour, demandeur, demande, livre, route, reste, close}]}, null si la section n'existe pas
    */
    async historiqueChaine(jours = 7, maintenant = Date.now())
    {
        let id = await this.section();
        if(!id) return null;
        let liste = await this._liste(id);
        if(!liste){
            id = await this.section(true);
            if(!id) return null;
            liste = (await this._liste(id)) || [];
        }
        const aujourdhui = typeof Chaine !== "undefined" ? Chaine.jour(maintenant) : moment(maintenant).format("YYYY-MM-DD"),
            debut = ForumConvois.jourAvant(aujourdhui, jours - 1), dansPeriode = (j) => !!j && j >= debut,
            cache = Donnees.lireStockage(ForumConvois.CLE_CACHE, {}), garde = {}, convois = [], demandes = [], parJour = new Map();
        for(const sujet of liste){
            const jourLiv = ForumConvois.jourLivraisons(sujet.titre), ouverte = sujet.titre.startsWith(DemandeConvoi.OUVERTE),
                joueur = ForumConvois.sujetJoueur(sujet.titre), jourDernier = ForumConvois.jourForum(sujet.dernier, maintenant),
                estDemande = ouverte || !!joueur || sujet.titre.startsWith(DemandeConvoi.CLOSE);
            // une demande de part ne porte que du bois : les demandes de pommes ne sont pas lues
            // (quantités après « Pseudo : » : un pseudo qui contient « pommes » ne compte pas)
            if(estDemande && !joueur && /pommes/.test(sujet.titre.slice(sujet.titre.lastIndexOf(" : ") + 3))) continue;
            // demande ouverte (toujours), demande close dont le dernier message est dans la période, livraisons d'un jour de la période
            if(jourLiv ? !dansPeriode(jourLiv) : !(estDemande && (ouverte || (joueur && joueur.ouverte) || dansPeriode(jourDernier)))) continue;
            const lu = await this._lireGarde(sujet, {cache, garde, liste, maintenant});
            if(jourLiv){
                // tous les sujets d'un même jour lus ensemble : un convoi noté dans deux sujets n'y compte qu'une fois, et
                // son annulation l'efface où qu'elle soit écrite
                parJour.set(jourLiv, [...(parJour.get(jourLiv) || []), lu]);
                continue;
            }
            ForumConvois._historiqueSujet(lu, {quand : maintenant, jourDernier, dansPeriode, maintenant}, convois, demandes);
        }
        for(const [jourLiv, sujets] of parJour)
            for(const l of ForumConvois.livraisons(sujets)) convois.push({jour : jourLiv, type : "direct", donneur : l.donneur, destinataire : l.pseudo, bois : l.bois, arrivee : l.arrivee});
        ForumConvois.garderSujets(garde, cache, liste, maintenant);
        const ordre = (a, b) => b.jour.localeCompare(a.jour) || (b.arrivee || 0) - (a.arrivee || 0);
        return {debut, convois : convois.sort(ordre), demandes : demandes.sort(ordre)};
    }
    /**
    * Sujet gardé s'il peut servir, sinon lu sur le forum et gardé au fur et à mesure : une longue lecture interrompue (page
    * quittée) reprend où elle en était.
    */
    async _lireGarde(sujet, {cache, garde, liste, maintenant})
    {
        const garde0 = cache[sujet.id], frais = ForumConvois.estFrais(garde0, sujet, maintenant), lu = frais ? garde0.sujet : await this._suivre("Sujets du forum", () => this._lire(sujet.id));
        if(lu && lu.messages && lu.messages.length) garde[sujet.id] = {signature : ForumConvois.signature(sujet, maintenant), sujet : lu, lu : frais ? garde0.lu : maintenant};
        if(!frais) ForumConvois.garderSujets(garde, Donnees.lireStockage(ForumConvois.CLE_CACHE, {}), liste, maintenant);
        return lu;
    }
    /**
    * Convois de la chaîne reçus par un joueur pendant un mois : ses demandes de part (sujet du mois, et sujets des versions
    * précédentes) et les livraisons directes des sujets quotidiens.
    *
    * @param {String} moisIso AAAA-MM
    * @return {Promise<Array|null>} convois de historiqueChaine, null si un sujet n'a pas pu être lu
    */
    async _convoisDuMois(pseudo, moisIso, liste, maintenant)
    {
        const cle = String(pseudo).toLowerCase(), duMois = (j) => !!j && j.startsWith(moisIso), convois = [], directs = [],
            contexte = {cache : Donnees.lireStockage(ForumConvois.CLE_CACHE, {}), garde : {}, liste, maintenant};
        for(const sujet of liste){
            const jourLiv = ForumConvois.jourLivraisons(sujet.titre), joueur = ForumConvois.sujetJoueur(sujet.titre), sien = String(sujet.auteur).toLowerCase() === cle,
                jourDernier = ForumConvois.jourForum(sujet.dernier, maintenant),
                ancien = sien && (sujet.titre.startsWith(DemandeConvoi.OUVERTE) || sujet.titre.startsWith(DemandeConvoi.CLOSE)) && !/pommes/.test(sujet.titre.slice(sujet.titre.lastIndexOf(" : ") + 3))
                    && !!jourDernier && jourDernier >= moisIso + "-01";
            if(!(jourLiv ? duMois(jourLiv) : joueur ? sien && joueur.moisIso === moisIso : ancien)) continue;
            const lu = await this._lireGarde(sujet, contexte);
            if(!lu || !lu.messages || !lu.messages.length) return null;
            if(jourLiv) directs.push(lu);
            else ForumConvois._historiqueSujet(lu, {quand : maintenant, jourDernier, dansPeriode : duMois, maintenant}, convois, []);
        }
        return [...convois.filter((c) => duMois(c.jour)), ...ForumConvois.livraisons(directs).filter((l) => l.pseudo.toLowerCase() === cle)
            .map((l) => ({jour : moisIso, type : "direct", donneur : l.donneur, destinataire : l.pseudo, bois : l.bois, arrivee : l.arrivee}))];
    }
    /**
    * Bilan des mois passés du joueur, dans ses sujets lus par demandes() : à partir du 2 du mois suivant, une fois ses
    * demandes closes et tous ses convois arrivés. Un essai toutes les 6 heures au plus.
    */
    async cloreMois(maintenant = Date.now())
    {
        const aujourdhui = Chaine.jour(maintenant), moisCourant = aujourdhui.slice(0, 7), moisPrecedent = ForumConvois.jourAvant(moisCourant + "-01", 1).slice(0, 7), miens = this._sujetsMiens || [];
        for(const entree of miens){
            const {pseudo, mois, moisIso, termine} = ForumConvois.sujetJoueur(entree.sujet.titre), id = entree.sujet.id;
            if(entree.bilan || termine || moisIso >= moisCourant || (moisIso === moisPrecedent && aujourdhui.slice(8) < "02")) continue;
            if(entree.demandes.some((d) => !d.close || d.bilanReel(maintenant).route.m > 0)) continue;
            await Donnees.avecVerrou([ForumConvois.CLE_BILANS], async () => {
                const essais = Donnees.lireStockage(ForumConvois.CLE_BILANS, {});
                if(maintenant - ((essais.essais || {})[id] || 0) < 6 * 3600 * 1000) return;
                Donnees.ecrireStockage(ForumConvois.CLE_BILANS, {...essais, essais : {[id] : maintenant}});
                const section = await this.section(), liste = (section && await this._liste(section)) || [];
                // deux sujets du même mois (créés par deux appareils) : le bilan n'est écrit que dans le premier
                if(liste.some((s) => { const j = ForumConvois.sujetJoueur(s.titre); return j && j.moisIso === moisIso && s.auteur === entree.sujet.auteur && Number(s.id) < Number(id); })){
                    entree.fini = true;
                    return;
                }
                const convois = await this._convoisDuMois(pseudo, moisIso, liste, maintenant);
                if(!convois || convois.some((c) => c.arrivee > maintenant)) return;
                // relu juste avant d'écrire : un autre appareil a pu poster le bilan
                entree.bilan = ForumConvois.bilanDuSujet(await this._lire(id));
                if(entree.bilan) return;
                const message = DemandeConvoi.messageBilan(mois, convois);
                await this.ajouter({sujet : id}, message);
                entree.bilan = DemandeConvoi.lireBilan(message);
            });
        }
    }
    /**
    * Convois reçus par un joueur depuis son premier sujet mensuel, mois par mois. Un mois terminé vient de son bilan : une
    * seule lecture, gardée pour de bon (CLE_BILANS). Un mois sans bilan est recalculé ; ses livraisons directes ne sont
    * connues que sur les JOURS_HISTORIQUE derniers jours (partiel).
    *
    * @return {Promise<Array|null>} [{mois (AAAA-MM), total, nb, par : [{de, bois, nb}], route (bois pas encore arrivé, hors
    *   total), bilan (Boolean), partiel}] du plus récent au plus ancien, null si la section n'existe pas
    */
    async historiqueJoueur(pseudo, maintenant = Date.now())
    {
        const recent = await this.historiqueChaine(ForumConvois.JOURS_HISTORIQUE, maintenant), id = recent && await this.section(), liste = id && await this._liste(id);
        if(!liste) return null;
        const cle = String(pseudo).toLowerCase(), garde = Donnees.lireStockage(ForumConvois.CLE_BILANS, {}), bilans = garde.bilans || {}, mois = new Map(),
            convois = recent.convois.filter((c) => String(c.destinataire).toLowerCase() === cle && c.jour >= recent.debut), connus = new Set(),
            signe = (c) => [c.jour, c.type, String(c.donneur).toLowerCase(), c.bois, c.arrivee].join("|"),
            contexte = {cache : Donnees.lireStockage(ForumConvois.CLE_CACHE, {}), garde : {}, liste, maintenant};
        for(const c of convois) connus.add(signe(c));
        for(const sujet of liste){
            const joueur = ForumConvois.sujetJoueur(sujet.titre);
            if(!joueur || String(sujet.auteur).toLowerCase() !== cle) continue;
            let bilan = bilans[sujet.id];
            // mois ni terminé ni commencé avant la période récente : déjà entièrement dans l'historique récent
            if(!bilan && (joueur.termine || joueur.moisIso + "-01" < recent.debut)){
                const lu = await this._lireGarde(sujet, contexte);
                bilan = ForumConvois.bilanDuSujet(lu);
                if(bilan){
                    const actuel = Donnees.lireStockage(ForumConvois.CLE_BILANS, {});
                    Donnees.ecrireStockage(ForumConvois.CLE_BILANS, {...actuel, bilans : {...(actuel.bilans || {}), [sujet.id] : bilan}});
                }else if(lu){
                    const anciens = [];
                    ForumConvois._historiqueSujet(lu, {quand : maintenant, jourDernier : null, dansPeriode : (j) => !!j, maintenant}, anciens, []);
                    convois.push(...anciens.filter((c) => !connus.has(signe(c))));
                }
            }
            if(bilan) mois.set(joueur.moisIso, {mois : joueur.moisIso, ...bilan, route : 0, bilan : true, partiel : false});
        }
        const sansBilan = new Map();
        for(const c of convois){
            const m = c.jour.slice(0, 7);
            if(!mois.has(m)) sansBilan.set(m, [...(sansBilan.get(m) || []), c]);
        }
        const enRoute = (c) => c.arrivee > maintenant;
        for(const [m, duMois] of sansBilan) mois.set(m, {mois : m, ...DemandeConvoi.totaux(duMois.filter((c) => !enRoute(c))), route : duMois.filter(enRoute).reduce((t, c) => t + c.bois, 0), bilan : false, partiel : m + "-01" < recent.debut});
        return [...mois.values()].sort((a, b) => b.mois.localeCompare(a.mois));
    }
    /**
    * Ajoute à l'historique les demandes de part d'un sujet et leurs convois.
    *
    * @param {Object} contexte {quand (ms : jour auquel se rapportent « aujourd'hui » et « hier »), jourDernier, dansPeriode, maintenant}
    */
    static _historiqueSujet(lu, {quand, jourDernier, dansPeriode, maintenant}, convois, demandes)
    {
        for(const sujet of ForumConvois.demandesDuSujet(lu)){
            const demande = DemandeConvoi.depuisSujet(sujet, maintenant);
            if(!demande || !demande.part) continue;
            const jourDemande = ForumConvois.jourForum(demande.date, quand) || jourDernier;
            if(!demande.close ? !jourDemande : !dansPeriode(jourDemande)) continue;
            const {livre, route} = demande.bilanReel(maintenant), {reste} = demande.bilan(maintenant);
            demandes.push({jour : jourDemande, demandeur : demande.demandeur, demande : demande.materiaux, livre : livre.m, route : route.m, reste : reste.m, close : !!demande.close});
            for(const c of demande.convois) if(DemandeConvoi.reel(c).m > 0)
                convois.push({jour : jourDemande, type : "demande", donneur : c.expediteur, destinataire : demande.demandeur, bois : DemandeConvoi.reel(c).m, arrivee : c.arrivee});
        }
    }
    /**
    * Un sujet gardé peut-il servir sans relecture ? Même signature, et : lu aujourd'hui depuis moins de DUREE_CACHE, ou clos
    * ou livraisons directes d'avant-hier et plus (plus personne n'y écrit). Un tel sujet lu un autre jour est relu s'il porte
    * des dates relatives (« aujourd'hui »). Sujet mensuel d'un joueur (dates absolues, messages jamais modifiés) : tant que
    * sa signature est la même, et depuis moins de DUREE_CACHE si une demande y est ouverte.
    */
    static estFrais(entree, sujet, maintenant = Date.now())
    {
        if(!entree || !entree.sujet || entree.signature !== ForumConvois.signature(sujet, maintenant)) return false;
        const joueur = ForumConvois.sujetJoueur(sujet.titre);
        if(joueur) return !joueur.ouverte || maintenant - (entree.lu || 0) < ForumConvois.DUREE_CACHE;
        const memeJour = typeof Chaine === "undefined" || Chaine.jour(entree.lu || 0) === Chaine.jour(maintenant);
        const jourLiv = ForumConvois.jourLivraisons(sujet.titre), termine = jourLiv && typeof Chaine !== "undefined" && jourLiv < ForumConvois.jourAvant(Chaine.jour(maintenant), 1);
        if(termine || sujet.titre.startsWith(DemandeConvoi.CLOSE))
            return memeJour || !(entree.sujet.messages || []).some((m) => /aujourd|\bhier\b/i.test(m.date));
        return memeJour && maintenant - (entree.lu || 0) < ForumConvois.DUREE_CACHE;
    }
    /**
    * Enregistre les sujets lus, avec ceux déjà gardés par l'autre lecture (demandes ou historique) tant qu'ils sont dans la
    * section et dans la plus longue période de l'historique.
    */
    static garderSujets(lus, cache, liste, maintenant = Date.now())
    {
        const depuis = ForumConvois.jourAvant(typeof Chaine !== "undefined" ? Chaine.jour(maintenant) : moment(maintenant).format("YYYY-MM-DD"), ForumConvois.JOURS_HISTORIQUE - 1),
            garde = {...lus};
        for(const sujet of liste){
            const jour = ForumConvois.jourLivraisons(sujet.titre) || ForumConvois.jourForum(sujet.dernier, maintenant);
            if(!garde[sujet.id] && cache[sujet.id] && jour && jour >= depuis) garde[sujet.id] = cache[sujet.id];
        }
        try{ Donnees.ecrireStockage(ForumConvois.CLE_CACHE, garde); }catch(e){}
    }
    static extraireHistorique(cache, jours = 7, maintenant = Date.now())
    {
        const aujourdhui = typeof Chaine !== "undefined" ? Chaine.jour(maintenant) : moment(maintenant).format("YYYY-MM-DD"),
            debut = ForumConvois.jourAvant(aujourdhui, jours - 1), dansPeriode = (j) => !!j && j >= debut,
            convois = [], demandes = [], parJour = new Map();
        for(const [id, entree] of Object.entries(cache)){
            const lu = entree && entree.sujet;
            if(!lu || !lu.messages || !lu.messages.length) continue;
            const jourLiv = ForumConvois.jourLivraisons(lu.titre), ouverte = lu.titre && lu.titre.startsWith(DemandeConvoi.OUVERTE),
                joueur = ForumConvois.sujetJoueur(lu.titre), estDemande = ouverte || !!joueur || (lu.titre && lu.titre.startsWith(DemandeConvoi.CLOSE)),
                // « aujourd'hui » et « hier » valent pour le jour de la lecture gardée
                quand = entree.lu || maintenant, jourDernier = ForumConvois.jourForum(lu.messages[lu.messages.length - 1].date, quand);
            if(estDemande && !joueur && /pommes/.test(lu.titre.slice(lu.titre.lastIndexOf(" : ") + 3))) continue;
            if(jourLiv ? !dansPeriode(jourLiv) : !(estDemande && (ouverte || (joueur && joueur.ouverte) || dansPeriode(jourDernier)))) continue;
            if(jourLiv){ parJour.set(jourLiv, [...(parJour.get(jourLiv) || []), lu]); continue; }
            ForumConvois._historiqueSujet(lu, {quand, jourDernier, dansPeriode, maintenant}, convois, demandes);
        }
        for(const [jourLiv, sujets] of parJour)
            for(const l of ForumConvois.livraisons(sujets)) convois.push({jour : jourLiv, type : "direct", donneur : l.donneur, destinataire : l.pseudo, bois : l.bois, arrivee : l.arrivee});
        const ordre = (a, b) => b.jour.localeCompare(a.jour) || (b.arrivee || 0) - (a.arrivee || 0);
        return {debut, convois : convois.sort(ordre), demandes : demandes.sort(ordre)};
    }
    static estAujourdhui(dernier, maintenant = Date.now())
    {
        const jour = typeof Chaine !== "undefined" ? Chaine.jour(maintenant) : moment(maintenant).format("YYYY-MM-DD");
        return ForumConvois.jourForum(dernier, maintenant) === jour;
    }
    /**
    * Sujets de la section, null si la section n'est pas la nôtre (supprimée, renommée ou inaccessible).
    */
    async _liste(id)
    {
        if(this._listeCache && this._listeCache.id === id && Date.now() - this._listeCache.quand < ForumConvois.DUREE_CACHE_LISTE)
            return this._listeCache.sujets;
        const racine = ForumAlliance.contenuReponse(await this._suivre("Liste des demandes", () => this._client.consulterSection(id))),
            active = racine.find(`span.forum${id}`).first().text().replace(/\s+/g, " ").trim();
        if(ForumAlliance.accesRefuse(racine) || !ForumConvois.estSection(active)) return null;
        const sujets = ForumConvois.lireListe(racine);
        this._listeCache = {id, sujets, quand : Date.now()};
        return sujets;
    }
    /* ------------------------------------------------------------------ */
    /* ---- Écriture ---------------------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Publie une demande du joueur dans son sujet du mois, créé s'il n'existe pas encore.
    *
    * Une demande identique déjà ouverte (mêmes quantités) n'est republiée qu'avec options.doublon : sinon
    * l'erreur a le code "doublon". Si l'envoi est parti mais que la relecture échoue, l'erreur a le code "incertain" :
    * la demande est peut-être publiée, il ne faut pas la renvoyer sans relire le forum.
    *
    * @param {DemandeConvoi} demande nourriture, materiaux, echeance, commentaire
    * @param {Object} options doublon : publier même si une demande identique est déjà ouverte
    * @return {Promise}
    */
    async creerDemande(demande, options = {})
    {
        this._listeCache = null;
        let id = await this.section();
        if(!id) throw new Error("Section des convois introuvable : un administrateur du forum doit ouvrir le forum avec Allianzzz.");
        const titre = DemandeConvoi.titre(monProfil.pseudo, demande.nourriture, demande.materiaux),
            moi = String(monProfil.pseudo).toLowerCase(), espaces = (t) => String(t).replace(/\s+/g, " ").trim(),
            miens = (liste) => (liste || []).filter((s) => s.titre === espaces(titre) && s.auteur.toLowerCase() === moi).length;
        // le sujet créé doit apparaître dans la section : on compte les sujets du joueur au même titre avant et après
        const erreur = (message, code) => Object.assign(new Error(message), {code});
        // section retenue renommée ou supprimée depuis : elle est cherchée à nouveau, et rien n'est publié ailleurs
        let liste = await this._liste(id);
        if(!liste){
            id = await this.section(true);
            liste = id ? await this._liste(id) : null;
            if(!liste) throw new Error("Section des convois introuvable sur le forum : la demande n'a pas été publiée.");
        }
        const mois = ForumConvois.moisSujet(),
            duMois = (l) => (l || []).filter((s) => { const j = ForumConvois.sujetJoueur(s.titre); return j && j.mois === mois && s.auteur.toLowerCase() === moi; })
                .map((s) => s.id).sort((a, b) => Number(a) - Number(b))[0];
        let sujet = duMois(liste), double = miens(liste) > 0;
        if(sujet && !double) double = ForumConvois.demandesDuSujet(await this._lire(sujet)).map((s) => DemandeConvoi.depuisSujet(s))
            .some((d) => d && !d.close && d.nourriture === demande.nourriture && d.materiaux === demande.materiaux);
        if(double && !options.doublon) throw erreur("Une demande identique est déjà ouverte sur le forum.", "doublon");
        if(!sujet){
            await this._client.creerSujet(ForumConvois.titreJoueur(monProfil.pseudo, "ouverte", mois), DemandeConvoi.messageSujet(monProfil.pseudo, mois), id);
            this._listeCache = null;
            sujet = duMois(await this._liste(id));
            if(!sujet) throw new Error("Votre sujet du mois n'apparaît pas sur le forum : la demande n'a pas été publiée.");
        }
        // id propre à la demande : deux demandes identiques du mois ne se confondent pas à la vérification
        await this.ajouter({sujet}, DemandeConvoi.messageDemande({...demande, id : Date.now().toString(36)}));
    }
    /**
    * Met à jour le titre des sujets mensuels du joueur lus par demandes(), s'il ne dit plus leur état. Un même titre refusé
    * ou raccourci par le forum n'est pas renvoyé avant une heure.
    */
    async actualiserTitres(maintenant = Date.now())
    {
        for(const {sujet, lu, demandes, bilan, fini} of this._sujetsMiens || []){
            const {pseudo, mois} = ForumConvois.sujetJoueur(sujet.titre), titre = ForumConvois.titreJoueur(pseudo, fini ? "terminé" : ForumConvois.etatJoueur(demandes, maintenant, bilan), mois),
                essais = Donnees.lireStockage(ForumConvois.CLE_TITRES, {}), essai = essais[sujet.id];
            if(titre === sujet.titre || (essai && essai.titre === titre && maintenant - essai.date < ForumConvois.DUREE_CACHE)) continue;
            Donnees.ecrireStockage(ForumConvois.CLE_TITRES, {[sujet.id] : {titre, date : maintenant}});
            await this._client.modifierSujet(titre, lu.messages[0].texte, sujet.id);
            sujet.titre = titre;
            this._listeCache = null;
        }
    }
    /**
    * Ajoute un message (convoi, annulation, clôture) au sujet d'une demande, puis relit le sujet pour vérifier qu'il y
    * figure : un envoi accepté en apparence mais non enregistré lève une erreur.
    */
    async ajouter(demande, message)
    {
        this._listeCache = null;
        // demande d'un sujet mensuel (« sujet#message ») : la ligne pour l'extension, en fin de message, dit laquelle
        const [id, dans] = String(demande.sujet).split("#");
        if(dans) message += ";s=" + dans;
        await this._suivre("Mise à jour de la demande", () => this._client.envoyerMessage(id, message));
        // ligne « ALZ1;… » du message (motif de DemandeConvoi.lireLigne), à défaut le message entier
        const ligne = (String(message).match(/ALZ1;[a-z](?:;[a-z]=[0-9A-Za-z.\-]*)*/) || [String(message).trim()])[0], moi = String(monProfil.pseudo).toLowerCase();
        let lu;
        try{
            lu = await this._suivre("Mise à jour de la demande", () => this._lire(id));
        }catch(e){
            throw Object.assign(new Error("Le message a été envoyé mais le forum n'a pas pu être relu : rechargez la page pour vérifier qu'il est publié avant de le renvoyer."), {code : "incertain"});
        }
        // ligne retrouvée telle quelle (« ALZ1;x;i=12 » ne se confond pas avec un « ALZ1;x;i=123 » posté avant)
        const lignes = (t) => String(t).match(/ALZ1;[a-z](?:;[a-z]=[0-9A-Za-z.\-]*)*/g) || [String(t).trim()];
        if(!lu.messages.some((m) => m.auteur.toLowerCase() === moi && lignes(m.texte).includes(ligne)))
            throw new Error("Le message n'apparaît pas dans le sujet du forum : il n'a pas été enregistré.");
    }
    /**
    * Titre « [Close] » sur le sujet d'une demande close par le demandeur, avec son premier message inchangé. Le titre d'un
    * sujet mensuel est mis à jour par actualiserTitres.
    */
    renommerClose(demande)
    {
        if(String(demande.sujet).includes("#")) return Promise.resolve();
        return this._suivre("Clôture de la demande", () => this._client.modifierSujet(DemandeConvoi.titre(demande.demandeur, demande.nourriture, demande.materiaux, true), demande.texte, demande.sujet));
    }
}
ForumConvois.NOM_SECTION = "Convois Allianzzz";
// noms donnés à la section par des versions précédentes de l'extension
ForumConvois.ANCIENS_NOMS = ["Convois Alianzzz"];
// sessionStorage : id retenu déjà revérifié pendant cette session
ForumConvois.CLE_VERIFIEE = "allianzzz_convoisSectionVerifiee";
ForumConvois.CLE_SECTION = "allianzzz_convoisSection";
ForumConvois.CLE_CACHE = "allianzzz_convoisSujets";
// derniers titres envoyés pour les sujets du joueur : id → {titre, date}
ForumConvois.CLE_TITRES = "allianzzz_convoisTitres";
// migration : ancien cache séparé fusionné dans le cache unifié
try{
    const ancien = localStorage.getItem("allianzzz_chaineHistorique");
    if(ancien){
        const a = JSON.parse(ancien), c = JSON.parse(localStorage.getItem(ForumConvois.CLE_CACHE) || "{}");
        for(const [k, v] of Object.entries(a)) if(!c[k]) c[k] = v;
        localStorage.setItem(ForumConvois.CLE_CACHE, JSON.stringify(c));
        localStorage.removeItem("allianzzz_chaineHistorique");
    }
}catch(e){}
// bilans des mois terminés, gardés pour de bon (bilans : id du sujet → bilan), et derniers essais de clôture (essais)
ForumConvois.CLE_BILANS = "allianzzz_convoisBilans";
// durée de conservation des sujets lus (jours) : la plus longue période affichée est de 30 jours, un mois entier de 31
ForumConvois.JOURS_HISTORIQUE = 31;
ForumConvois.CLE_CREATION = "allianzzz_convoisCreationTentee";
// (la pause entre requêtes est assurée par RequeteJeu)
// début du titre du sujet des livraisons directes d'un jour
ForumConvois.TITRE_LIVRAISONS = "Chaîne : livraisons directes du";
// durée au-delà de laquelle un sujet gardé est relu même sans nouveau message (ms)
ForumConvois.DUREE_CACHE = 3600 * 1000;
ForumConvois.DUREE_CACHE_LISTE = 30000;
ForumConvois._enCreation = false;

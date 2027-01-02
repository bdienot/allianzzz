/*
 * service/ForumConvois.js
 * Section des convois du forum d'alliance : création par un administrateur, stockage des joueurs et journaux
 * des livraisons (lignes écrites et relues par DemandeConvoi).
 **********************************************************************/

/**
* La section « Convois Allianzzz » est visible de tous les membres. Elle est créée par l'extension du premier
* administrateur du forum qui ouvre le forum (les autres membres ne tentent jamais de la créer). Chaque membre retrouve la
* section par son nom. Elle contient deux sortes de sujets :
*
* - « *** STOCKAGE *** », un seul sujet, marqué important (il reste en haut de la liste) : un message par joueur, avec la
*   place libre et la capacité de ses deux entrepôts. L'extension du joueur modifie son message (publierFiche) ;
* - le journal des livraisons d'une semaine, « Livraisons du 28/12/2026 au 03/01/2027 » : un message par convoi qui arrive ces
*   jours-là, écrit par son expéditeur ou, s'il ne l'a pas fait, par son destinataire. Les messages ne sont jamais modifiés :
*   un convoi annulé est retiré par un message de plus. Un joueur ne peut pas supprimer un sujet : avant d'en créer un,
*   l'extension renomme un ancien sujet du joueur devenu inutile (reutiliser). Ses convois restent lus : le titre commence
*   alors à la date du plus ancien.
*
* Les journaux d'un jour (« Chaîne : livraisons directes du 28/12/2026 ») des versions précédentes sont encore lus.
* Les demandes de convoi des versions précédentes (un sujet par demande, ou un par joueur et par mois) ne sont plus écrites :
* leurs convois sont encore lus, comme des livraisons.
*
* Lecture : une requête pour la liste des sujets, puis une par sujet qui a changé depuis la dernière lecture (nombre de
* réponses et dernier message), l'une après l'autre.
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
    /* ---- Lecture des réponses du forum (fonctions pures) ------------ */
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
    /* ---- Dates du forum --------------------------------------------- */
    /* ------------------------------------------------------------------ */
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
    * Date du forum sans « aujourd'hui » ni « hier » : elle reste juste dans un sujet gardé plusieurs jours.
    */
    static dateAbsolue(texte, quand = Date.now())
    {
        const jour = /aujourd|\bhier\b/i.test(texte || "") ? ForumConvois.jourForum(texte, quand) : null, heure = String(texte || "").match(/\d{1,2}\s*h\s*\d{2}/);
        if(!jour) return texte;
        const [a, m, j] = jour.split("-");
        return `${j} ${["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."][Number(m) - 1]} ${a}${heure ? " à " + heure[0] : ""}`;
    }
    static jour(instant = Date.now())
    {
        return typeof Chaine !== "undefined" ? Chaine.jour(instant) : moment(instant).format("YYYY-MM-DD");
    }
    /* ------------------------------------------------------------------ */
    /* ---- Stockage des joueurs --------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Sujet du stockage, le plus ancien s'il y en a plusieurs. Le titre est reconnu même si le jeu en change la ponctuation.
    */
    static sujetStockage(liste)
    {
        return liste.filter((s) => ForumConvois.estStockage(s.titre)).sort((a, b) => Number(a.id) - Number(b.id))[0] || null;
    }
    static estStockage(titre)
    {
        return /^[^\p{L}\d]*stockage[^\p{L}\d]*$/iu.test(String(titre || ""));
    }
    /**
    * Stockage de chaque joueur, d'après son propre message ; le plus récent s'il en a plusieurs.
    *
    * @param {Object|null} lu sujet du stockage (lireSujet)
    * @return {Map} pseudo en minuscules → {pseudo, libre, capacite (bois), nourriture, date, message (id), premier}
    */
    static lireFiches(lu)
    {
        const fiches = new Map();
        for(const m of lu ? lu.messages : []){
            const fiche = DemandeConvoi.lireStockage(m.texte), cle = String(m.auteur).toLowerCase();
            if(!fiche || (fiches.has(cle) && fiches.get(cle).date >= fiche.date)) continue;
            fiches.set(cle, {pseudo : m.auteur, ...fiche, message : m.id, premier : m.id === String(lu.id)});
        }
        return fiches;
    }
    /**
    * Lit le sujet du stockage. Rien dans la liste ne dit qu'un message a été modifié : il est relu après DUREE_STOCKAGE, ou
    * dès que la liste est redemandée (oublierListe).
    *
    * @return {Promise<Object|null>} sujet (lireSujet), null s'il n'existe pas
    */
    async _stockage(liste, maintenant = Date.now(), forcer = false)
    {
        const sujet = ForumConvois.sujetStockage(liste), garde = Donnees.lireStockage(ForumConvois.CLE_STOCKAGE, {});
        if(!sujet) return null;
        if(!forcer && !this._relire && garde.sujet && garde.sujet.id === sujet.id && Math.abs(maintenant - garde.lu) < ForumConvois.DUREE_STOCKAGE && ForumConvois.estFrais(garde, sujet, maintenant)) return garde.sujet;
        const lu = await this._suivre("Stockage des joueurs", () => this._lire(sujet.id));
        if(!lu.messages.length) return lu;
        this._relire = false;
        try{ Donnees.ecrireStockage(ForumConvois.CLE_STOCKAGE, {sujet : lu, signature : ForumConvois.signature(sujet, maintenant), lu : maintenant}); }catch(e){}
        // fiches gardées à part pour le panneau des membres : la copie du sujet est oubliée à chaque publication
        try{ Donnees.ecrireStockage(ForumConvois.CLE_FICHES, Object.fromEntries(ForumConvois.lireFiches(lu))); }catch(e){}
        return lu;
    }
    /**
    * Met à jour le message du joueur dans le sujet du stockage, ajouté la première fois. Rien n'est écrit si la place libre
    * n'a pas changé d'au moins SEUIL_FICHE de la capacité depuis moins de DUREE_FICHE, ni moins de PAUSE_FICHE après
    * l'écriture précédente. Sans sujet, l'ancien sujet « Entrepôt de… » du joueur est renommé, sinon le sujet est créé.
    *
    * @param {Object} bois {libre, capacite}
    * @param {Object|null} nourriture {libre, capacite}, null si inconnue
    * @param {Object} [options] releve (ms : moment où ces quantités ont été lues ; elles n'écrasent jamais un relevé plus
    *   récent), rapide (sans rien lire sur le forum si rien n'a changé depuis la dernière écriture de ce navigateur)
    * @return {Promise<Boolean>} vrai si le message a été écrit
    */
    async publierFiche(bois, nourriture = null, maintenant = Date.now(), {releve = maintenant, rapide = false} = {})
    {
        const valide = (e) => !!e && e.capacite > 0 && e.libre >= 0;
        if(!valide(bois)) return false;
        if(!valide(nourriture)) nourriture = null;
        let ecrite = false;
        await Donnees.avecVerrou([ForumConvois.CLE_FICHE], async () => {
            const moi = String(monProfil.pseudo).toLowerCase(), derniere = Donnees.lireStockage(ForumConvois.CLE_FICHE, {}), publie = derniere.pseudo === moi ? derniere : {},
                // extension mise à jour : message réécrit une fois, avec sa version et sa présentation
                forme = chrome.runtime.getManifest().version + "/" + DemandeConvoi.FORME_STOCKAGE, meme = publie.forme === forme,
                change = (e, avant) => !!e !== !!avant || (!!e && (Math.floor(e.capacite) !== Math.floor(avant.capacite) || Math.abs(avant.libre - e.libre) >= e.capacite * ForumConvois.SEUIL_FICHE)),
                // date trop en avance (horloge d'un autre appareil) : pas prise pour un relevé plus récent
                ajour = (f) => (f.date >= releve && f.date < maintenant + ForumConvois.ECART_MEME) || (meme && maintenant - f.date < ForumConvois.DUREE_FICHE && !change(bois, f) && !change(nourriture, f.nourriture));
            if(maintenant - (publie.date || 0) < ForumConvois.PAUSE_FICHE) return;
            if(rapide && (maintenant - (publie.echec || 0) < ForumConvois.PAUSE_ECHEC || (publie.capacite && publie.section === localStorage.getItem(ForumConvois.CLE_SECTION) && ajour({...publie, date : publie.releve})))) return;
            // forum illisible : les pages suivantes n'essaient pas chacune à leur tour
            const echec = () => Donnees.ecrireStockage(ForumConvois.CLE_FICHE, {...publie, pseudo : moi, echec : maintenant});
            let id, liste;
            try{
                id = await this.section();
                liste = id && await this._liste(id);
            }catch(erreur){
                echec();
                throw erreur;
            }
            if(!liste) return echec();
            const sujet = ForumConvois.sujetStockage(liste), epingle = {important : true, modifiable : false},
                retenir = (f) => Donnees.ecrireStockage(ForumConvois.CLE_FICHE, {pseudo : moi, section : id, forme, ...f});
            let lu = await this._stockage(liste, maintenant), fiche = ForumConvois.lireFiches(lu).get(moi);
            // pas de message du joueur dans la copie gardée : relu avant d'en ajouter un
            if(sujet && !fiche){
                lu = await this._stockage(liste, maintenant, true);
                fiche = ForumConvois.lireFiches(lu).get(moi);
            }
            // sujet illisible ou fermé par un administrateur
            if(sujet && (!lu.messages.length || lu.ferme)) return echec();
            if(fiche && ajour(fiche)){
                retenir({date : publie.date, releve : fiche.date, libre : fiche.libre, capacite : fiche.capacite, nourriture : fiche.nourriture});
                return;
            }
            // date posée avant l'envoi : un message refusé par le forum n'est pas renvoyé à chaque affichage
            retenir({date : maintenant});
            const message = DemandeConvoi.messageStockage(bois, nourriture, releve), ancien = !sujet && liste.find((s) => ForumConvois.ancienneFiche(s.titre) && ForumConvois.egal(s.auteur, monProfil.pseudo)),
                titre = ForumConvois.TITRE_STOCKAGE;
            // le premier message du sujet le présente ; le stockage de chaque joueur, celui de l'auteur compris, est une réponse
            const presentation = DemandeConvoi.presentationStockage();
            let ajoute = true;
            await this._suivre("Votre stockage", async () => {
                if(fiche && !fiche.premier) return this._client.modifierMessage(fiche.message, message);
                let cible = sujet ? sujet.id : ancien ? ancien.id : null;
                // stockage écrit dans le premier message par une version précédente, ou ancien sujet du joueur : présentation à la place
                if(ancien || (fiche && fiche.premier)) await this._client.modifierSujet(titre, presentation, cible, epingle);
                else if(!sujet){
                    await this._client.creerSujet(titre, presentation, id, "important", false);
                    this._listeCache = null;
                    const cree = ForumConvois.sujetStockage(await this._liste(id) || []);
                    cible = cree ? cree.id : null;
                }
                // sujet créé mais pas encore listé : le message est ajouté au prochain passage
                if(cible) await this._client.envoyerMessage(cible, message);
                else ajoute = false;
            });
            this._listeCache = null;
            this._relire = true;
            localStorage.removeItem(ForumConvois.CLE_STOCKAGE);
            if(!ajoute) return;
            retenir({date : maintenant, releve, ...bois, nourriture});
            ecrite = true;
        });
        return ecrite;
    }
    /**
    * À chaque page du jeu, en arrière-plan : publie le stockage affiché s'il a changé. Section des convois encore inconnue
    * (extension tout juste installée) : cherchée dans le forum, à nouveau une heure après si elle n'y est pas. La première
    * publication est prioritaire : la relecture de la messagerie prend des minutes après une installation, et la page peut être
    * quittée avant sa fin. Les suivantes laissent passer les lectures de la page affichée.
    * La page Commerce publie elle-même, après les convois.
    *
    * @param {ForumAlliance} client client du forum (celui de la page par défaut)
    */
    static async suivreStockage(client = null)
    {
        if(location.pathname === "/commerce.php") return false;
        const publie = Donnees.lireStockage(ForumConvois.CLE_FICHE, {}),
            forum = new ForumConvois(client, {priorite : !(publie.capacite > 0 && publie.pseudo === String(monProfil.pseudo).toLowerCase())});
        if(!localStorage.getItem(ForumConvois.CLE_SECTION)){
            const depuis = Date.now() - (Number(localStorage.getItem(ForumConvois.CLE_RECHERCHE)) || 0);
            if(depuis >= 0 && depuis < ForumConvois.PAUSE_RECHERCHE) return false;
            // date posée après la recherche : une page quittée avant la réponse n'empêche pas la suivante de chercher
            const retenter = (delai) => localStorage.setItem(ForumConvois.CLE_RECHERCHE, String(Date.now() - ForumConvois.PAUSE_RECHERCHE + delai));
            let id;
            try{
                id = await forum.section(true);
            }catch(erreur){
                retenter(ForumConvois.PAUSE_ECHEC);
                throw erreur;
            }
            if(!id){
                retenter(ForumConvois.PAUSE_RECHERCHE);
                return false;
            }
        }
        return forum.publierFiche(Chaine.entrepot(CONSTR.ENTREPOT_MATERIAUX), Chaine.entrepot(CONSTR.ENTREPOT_NOURRITURE), Date.now(), {releve : Chaine.RELEVE, rapide : true});
    }
    /**
    * Sujet « Entrepôt de Pseudo : … » d'une version de développement, remplacé par le sujet du stockage.
    */
    static ancienneFiche(titre)
    {
        return /^Entrepôt de .+ : libre /.test(String(titre || ""));
    }
    /* ------------------------------------------------------------------ */
    /* ---- Section ---------------------------------------------------- */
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
            Toast.afficher({...TOAST_SUCCESS, text : `Section « ${ForumConvois.NOM_SECTION} » créée sur le forum : le suivi des convois de l'alliance y est écrit.`});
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
    section(chercher = false)
    {
        const retenu = localStorage.getItem(ForumConvois.CLE_SECTION),
            // l'id retenu est revérifié une fois par jour : une section plus ancienne a pu être retrouvée
            verifiee = Math.abs(Date.now() - (Number(localStorage.getItem(ForumConvois.CLE_VERIFIEE)) || 0)) < ForumConvois.DUREE_VERIFIEE;
        if(retenu && !chercher && verifiee) return Promise.resolve(retenu);
        // recherche déjà en cours (rappel des convois et stockage partent ensemble au chargement d'une page) : partagée
        if(!chercher && ForumConvois._recherche) return ForumConvois._recherche;
        const recherche = this._chercherSection(chercher, retenu);
        if(!chercher){
            const fin = () => { if(ForumConvois._recherche === recherche) ForumConvois._recherche = null; };
            ForumConvois._recherche = recherche;
            recherche.then(fin, fin);
        }
        return recherche;
    }
    async _chercherSection(chercher, retenu)
    {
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
        localStorage.setItem(ForumConvois.CLE_VERIFIEE, String(Date.now()));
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
    /**
    * Sujets de la section, null si la section n'est pas la nôtre (supprimée, renommée ou inaccessible).
    */
    _liste(id)
    {
        if(this._listeCache && this._listeCache.id === id && Date.now() - this._listeCache.quand < ForumConvois.DUREE_CACHE_LISTE)
            return Promise.resolve(this._listeCache.sujets);
        // même liste déjà demandée par un autre lecteur de la page : une seule requête
        const enCours = ForumConvois._listeEnCours;
        if(enCours && enCours.id === id && enCours.client === this._client) return enCours.promesse;
        const promesse = this._lireListe(id), fin = () => { if(ForumConvois._listeEnCours && ForumConvois._listeEnCours.promesse === promesse) ForumConvois._listeEnCours = null; };
        ForumConvois._listeEnCours = {id, client : this._client, promesse};
        promesse.then(fin, fin);
        return promesse;
    }
    async _lireListe(id)
    {
        const racine = ForumAlliance.contenuReponse(await this._suivre("Liste des sujets", () => this._client.consulterSection(id))),
            active = racine.find(`span.forum${id}`).first().text().replace(/\s+/g, " ").trim();
        if(ForumAlliance.accesRefuse(racine) || !ForumConvois.estSection(active)) return null;
        const sujets = ForumConvois.lireListe(racine);
        this._listeCache = {id, sujets, quand : Date.now(), client : this._client};
        return sujets;
    }
    // liste des sujets de la section : une seule pour tous les lecteurs de la page qui partagent le même client
    get _listeCache()
    {
        const cache = ForumConvois._listePartagee;
        return cache && cache.client === this._client ? cache : null;
    }
    set _listeCache(cache)
    {
        ForumConvois._listePartagee = cache;
    }
    /**
    * La prochaine lecture redemande la liste des sujets au forum.
    */
    oublierListe()
    {
        this._listeCache = null;
        this._relire = true;
    }
    /**
    * Liste des sujets, la section étant cherchée à nouveau si celle retenue a été supprimée ou renommée.
    *
    * @return {Promise<Array|null>} null si la section n'existe pas
    */
    async _sujets()
    {
        let id = await this.section();
        if(!id) return null;
        const liste = await this._liste(id);
        if(liste) return liste;
        id = await this.section(true);
        if(!id) return null;
        const relue = await this._liste(id);
        // section trouvée mais liste illisible (session expirée, page inattendue) : une liste vide ferait noter à nouveau tous les convois
        if(!relue) throw new Error("La liste des sujets du forum n'a pas pu être lue.");
        return relue;
    }
    /* ------------------------------------------------------------------ */
    /* ---- Lecture des convois ---------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Lit un sujet sur le forum.
    */
    async _lire(id)
    {
        const lu = ForumConvois.lireSujet(ForumAlliance.contenuReponse(await this._client.consulterSujet(id)), id), quand = Date.now();
        // dates absolues : elles restent justes dans un sujet gardé plusieurs jours
        for(const m of lu.messages) m.date = ForumConvois.dateAbsolue(m.date, quand);
        return lu;
    }
    /**
    * Signature d'un sujet de la liste : change à chaque message ajouté, pas quand « aujourd'hui » devient « hier ».
    */
    static signature(sujet, maintenant = Date.now())
    {
        return sujet.reponses + "|" + (ForumConvois.instantForum(sujet.dernier, maintenant) || sujet.dernier);
    }
    /**
    * Jours couverts par un journal des livraisons, d'après son titre ; null pour un autre sujet.
    *
    * @return {Object|null} {debut, fin (YYYY-MM-DD), semaine (faux : journal d'un jour, version précédente)}
    */
    static periode(titre)
    {
        const t = String(titre || "").replace(/\s+/g, " ").trim(), iso = (d) => d.split("/").reverse().join("-"),
            s = t.match(/^Livraisons du (\d{2}\/\d{2}\/\d{4}) au (\d{2}\/\d{2}\/\d{4})$/), j = t.match(/^Chaîne : livraisons directes du (\d{2}\/\d{2}\/\d{4})$/);
        return s ? {debut : iso(s[1]), fin : iso(s[2]), semaine : true} : j ? {debut : iso(j[1]), fin : iso(j[1]), semaine : false} : null;
    }
    /**
    * Semaine d'un instant, du lundi au dimanche (heure de Paris) : {debut, fin}.
    */
    static semaine(instant = Date.now())
    {
        const jour = ForumConvois.jour(instant), rang = (new Date(jour + "T12:00:00Z").getUTCDay() + 6) % 7;
        return {debut : ForumConvois.jourAvant(jour, rang), fin : ForumConvois.jourAvant(jour, rang - 6)};
    }
    static titreLivraisons({debut, fin})
    {
        const jma = (j) => j.split("-").reverse().join("/");
        return `Livraisons du ${jma(debut)} au ${jma(fin)}`;
    }
    /**
    * Sujet de demandes d'une version précédente : « [Ouverte] … », « [Close] … » ou « Convois de Pseudo (12/2026) : … ».
    */
    static estAncien(titre)
    {
        return String(titre).startsWith(DemandeConvoi.OUVERTE) || String(titre).startsWith(DemandeConvoi.CLOSE) || !!ForumConvois.sujetJoueur(titre);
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
    * Demandes d'un sujet lu, chacune sous la forme d'un sujet (DemandeConvoi.depuisSujet). Sujet d'une version précédente :
    * lui-même. Sujet mensuel : une par message « d » de son auteur ; les autres messages vont à la demande qu'ils citent
    * (s), sinon à la dernière.
    */
    static demandesDuSujet(lu)
    {
        if(!lu || !lu.messages || !lu.messages.length) return [];
        const messages = [...lu.messages].sort((a, b) => Number(a.id) - Number(b.id)), demandes = [], premiere = DemandeConvoi.lireLigne(messages[0].texte);
        // d'après le contenu : le sujet a pu être renommé en journal
        if(premiere && premiere.type === "d") return [lu];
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
    * Convois arrivés (ou à arriver) entre deux jours, d'après les journaux et les anciens sujets de demandes. this.fiches
    * reçoit les fiches des joueurs, this.incomplet dit qu'un sujet n'a pas pu être lu, this.anciennes les demandes d'une
    * version précédente que le joueur a encore ouvertes.
    *
    * @param {String} debut premier jour (YYYY-MM-DD)
    * @param {String} fin dernier jour ("" : aucun, les convois en route sont compris)
    * @return {Promise<Array|null>} convois (assembler), null si la section n'existe pas
    */
    async convois(debut, fin = "", maintenant = Date.now())
    {
        const liste = await this._sujets();
        if(!liste) return null;
        // une version précédente rangeait une livraison au jour de l'envoi : les journaux d'un peu avant sont lus aussi
        const depuis = ForumConvois.jourAvant(debut, ForumConvois.JOURS_TRAJET), cache = Donnees.lireStockage(ForumConvois.CLE_CACHE, {}), garde = {}, lus = [],
            sujets = liste.filter((s) => {
                const periode = ForumConvois.periode(s.titre), dernier = ForumConvois.jourForum(s.dernier, maintenant);
                return periode ? periode.fin >= depuis && (!fin || periode.debut <= fin) : ForumConvois.estAncien(s.titre) && (!dernier || dernier >= depuis);
            }),
            connu = (s) => ForumConvois.estFrais(cache[s.id], s, maintenant);
        const stockage = await this._stockage(liste, maintenant);
        // sujet du stockage illisible : les places libres manqueraient sans que rien ne le dise
        let incomplet = !!stockage && !stockage.messages.length;
        this.progression?.prevoir(sujets.filter((s) => !connu(s)).length, "Sujets du forum");
        for(const sujet of sujets){
            const signature = ForumConvois.signature(sujet, maintenant);
            let lu = connu(sujet) ? cache[sujet.id].sujet : null;
            if(!lu){
                lu = await this._lire(sujet.id);
                this.progression?.avancer();
                if(lu && lu.messages && lu.messages.length){
                    garde[sujet.id] = {signature, sujet : lu, lu : maintenant};
                    // gardé au fur et à mesure : une longue lecture interrompue (page quittée) reprend où elle en était
                    ForumConvois.garderSujets(garde, Donnees.lireStockage(ForumConvois.CLE_CACHE, {}), liste, maintenant);
                }
            }
            // un sujet lu sans aucun message (réponse inattendue) n'est pas gardé : il sera relu la prochaine fois
            if(lu && lu.messages && lu.messages.length) lus.push({...lu, titre : sujet.titre, auteur : sujet.auteur});
            else incomplet = true;
        }
        const moi = typeof monProfil !== "undefined" && monProfil ? String(monProfil.pseudo).toLowerCase() : "";
        this.fiches = ForumConvois.lireFiches(stockage);
        this.incomplet = incomplet;
        this.anciennes = lus.filter((lu) => String(lu.auteur).toLowerCase() === moi && ForumConvois.estAncien(lu.titre))
            .flatMap((lu) => ForumConvois.demandesDuSujet(lu).map((s) => DemandeConvoi.depuisSujet(s, maintenant)).filter((d) => d && !d.close).map((demande) => ({demande, titre : lu.titre, texte : lu.messages[0].texte})));
        return ForumConvois.assembler(lus, debut, fin, maintenant);
    }
    /**
    * Convois des sujets gardés dans le navigateur, sans requête (affichage immédiat d'un historique).
    */
    static convoisEnCache(debut, maintenant = Date.now())
    {
        const lus = Object.values(Donnees.lireStockage(ForumConvois.CLE_CACHE, {})).map((g) => g && g.sujet).filter((lu) => lu && lu.messages && lu.messages.length);
        return ForumConvois.assembler(lus, debut, "", maintenant);
    }
    /**
    * Fiches des joueurs d'après le sujet du stockage gardé dans le navigateur, sans requête.
    */
    static fichesEnCache()
    {
        return ForumConvois.lireFiches(Donnees.lireStockage(ForumConvois.CLE_STOCKAGE, {}).sujet || null);
    }
    /**
    * Fiches des joueurs à la dernière lecture du sujet du stockage, pour le panneau des membres : elles restent quand
    * la copie du sujet est oubliée (après chaque publication du joueur), au prix de chiffres un peu plus anciens.
    *
    * @return {Map} pseudo en minuscules → fiche (lireFiches)
    */
    static fichesConnues()
    {
        const fraiches = ForumConvois.fichesEnCache();
        return fraiches.size ? fraiches : new Map(Object.entries(Donnees.lireStockage(ForumConvois.CLE_FICHES, {}) || {}));
    }
    /**
    * Convois de sujets lus, chacun une seule fois, du plus récent au plus ancien.
    *
    * @return {Array} [{jour (d'arrivée, YYYY-MM-DD), donneur, destinataire, bois, nourriture, arrivee (ms, 0 : inconnue), id, sujet,
    *   auteur, ancien}]
    */
    static assembler(lus, debut, fin = "", maintenant = Date.now())
    {
        const journaux = lus.filter((lu) => ForumConvois.periode(lu.titre)), notes = ForumConvois.livraisons(journaux),
            // un journal peut être un ancien sujet de demandes renommé : les convois de ces demandes y sont toujours
            anciens = lus.flatMap((lu) => ForumConvois.convoisAnciens(lu, maintenant)),
            parDonneur = (c) => ForumConvois.egal(c.auteur, c.donneur);
        return ForumConvois.fusionner([notes.filter(parDonneur), notes.filter((c) => !parDonneur(c)), anciens])
            .filter((c) => c.jour >= debut && (!fin || c.jour <= fin)).sort((a, b) => b.jour.localeCompare(a.jour) || b.arrivee - a.arrivee);
    }
    static egal(a, b)
    {
        return String(a).toLowerCase() === String(b).toLowerCase();
    }
    /**
    * Convois écrits dans les journaux : lignes « l » de l'expéditeur, ou du destinataire quand il nomme l'expéditeur (d) ;
    * moins ceux retirés (« x ») par leur auteur, ou par l'autre joueur du convoi (d : auteur du message retiré). Une ligne écrite
    * par un autre joueur ne compte pas pour lui : son auteur est pris pour l'expéditeur.
    */
    static livraisons(journaux)
    {
        const vues = new Map(), cle = (auteur, id) => String(auteur).toLowerCase() + "|" + id, entier = (v) => Math.max(0, parseInt(v) || 0);
        const messages = journaux.flatMap((s) => (s.messages || []).map((m) => ({...m, sujet : s.id, titre : s.titre}))).sort((a, b) => Number(a.id) - Number(b.id));
        for(const message of messages){
            const ligne = DemandeConvoi.lireLigne(message.texte), {i, j, d, m, n} = ligne ? ligne.champs : {};
            if(!i) continue;
            if(ligne.type === "x"){
                vues.delete(cle(message.auteur, i));
                const autre = d ? cle(DemandeConvoi.decoderPseudo(d), i) : "";
                if(vues.has(autre) && [vues.get(autre).destinataire, vues.get(autre).donneur].some((p) => ForumConvois.egal(p, message.auteur))) vues.delete(autre);
            }
            if(ligne.type !== "l" || vues.has(cle(message.auteur, i))) continue;
            const destinataire = DemandeConvoi.decoderPseudo(j), bois = entier(m), nourriture = entier(n), notee = ForumConvois.arriveeLivraison(ligne, message.texte),
                lue = d ? notee : DemandeConvoi.arriveeReelle(ligne.champs, notee),
                {debut, fin} = ForumConvois.periode(message.titre), midi = (jour) => Chaine.instantParis(jour, 12, 0),
                // arrivée loin des jours du journal (ligne écrite à la main) : ignorée, le convoi resterait « en route » sans fin
                arrivee = lue >= midi(debut) - DemandeConvoi.DUREE_MAX_CONVOI && lue <= midi(fin) + DemandeConvoi.DUREE_MAX_CONVOI ? lue : 0;
            if(!destinataire || !(bois || nourriture)) continue;
            vues.set(cle(message.auteur, i), {jour : arrivee ? ForumConvois.jour(arrivee) : debut === fin ? debut : ForumConvois.jourForum(message.date) || debut,
                donneur : (ForumConvois.egal(message.auteur, destinataire) && DemandeConvoi.decoderPseudo(d)) || message.auteur, destinataire, bois, nourriture, arrivee, id : i, sujet : message.sujet, auteur : message.auteur});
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
    * Convois d'un sujet de demandes d'une version précédente.
    */
    static convoisAnciens(lu, maintenant = Date.now())
    {
        return ForumConvois.demandesDuSujet(lu).map((s) => DemandeConvoi.depuisSujet(s, maintenant)).filter(Boolean).flatMap((d) => d.convois.map((c) => {
            const {n, m} = DemandeConvoi.reel(c);
            return {jour : ForumConvois.jour(c.arrivee), donneur : c.expediteur, destinataire : d.demandeur, bois : m, nourriture : n, arrivee : c.arrivee, id : c.id, sujet : d.sujet, auteur : "", ancien : true};
        }));
    }
    /**
    * Même convoi, noté par deux sources : mêmes joueurs, mêmes quantités, arrivée à ECART_MEME près (horloges des deux
    * joueurs un peu décalées), ou le même jour si l'une des deux ne la connaît pas.
    */
    static memeConvoi(a, b)
    {
        return ForumConvois.egal(a.donneur, b.donneur) && ForumConvois.egal(a.destinataire, b.destinataire) && a.bois === b.bois && (a.nourriture || 0) === (b.nourriture || 0)
            && (a.arrivee && b.arrivee ? Math.abs(a.arrivee - b.arrivee) <= ForumConvois.ECART_MEME : a.jour === b.jour);
    }
    /**
    * Réunit des sources de convois (tableaux), un convoi vu par plusieurs sources ne comptant qu'une fois. Deux convois
    * identiques d'une même source sont bien deux convois.
    */
    static fusionner(sources)
    {
        const tous = [];
        for(const source of sources){
            const libres = [...tous];
            for(const convoi of source){
                const i = libres.findIndex((c) => ForumConvois.memeConvoi(c, convoi));
                if(i < 0){
                    tous.push({...convoi});
                    continue;
                }
                const [connu] = libres.splice(i, 1);
                if(convoi.recu) connu.recu = true;
                // convoi envoyé par le joueur et déjà noté : l'id local est rapproché de celui du forum
                if(convoi.envoi) connu.envoi = convoi.envoi;
            }
        }
        return tous;
    }
    /**
    * Un sujet gardé peut servir sans relecture tant que sa signature est la même : les messages ne sont jamais modifiés.
    */
    static estFrais(entree, sujet, maintenant = Date.now())
    {
        return !!(entree && entree.sujet && entree.sujet.messages && entree.sujet.messages.length && entree.signature === ForumConvois.signature(sujet, maintenant));
    }
    /**
    * Enregistre les sujets lus, avec ceux déjà gardés par une autre lecture tant qu'ils sont dans la
    * section et dans la plus longue période de l'historique.
    */
    static garderSujets(lus, cache, liste, maintenant = Date.now())
    {
        const depuis = ForumConvois.jourAvant(typeof Chaine !== "undefined" ? Chaine.jour(maintenant) : moment(maintenant).format("YYYY-MM-DD"), ForumConvois.JOURS_HISTORIQUE - 1),
            garde = {...lus};
        for(const sujet of liste){
            const jour = ForumConvois.periode(sujet.titre)?.fin || ForumConvois.jourForum(sujet.dernier, maintenant);
            if(!garde[sujet.id] && cache[sujet.id] && jour && jour >= depuis) garde[sujet.id] = cache[sujet.id];
        }
        try{ Donnees.ecrireStockage(ForumConvois.CLE_CACHE, garde); }catch(e){}
    }
    /**
    * Convois reçus par un joueur, mois par mois, d'après tous les journaux du forum. Un mois terminé n'est lu qu'une fois :
    * ses convois (ceux de toute l'alliance) sont gardés dans le navigateur (CLE_MOIS).
    *
    * @return {Promise<Array|null>} [{mois (AAAA-MM), total, nb, par : [{de, bois, nb}], route (bois pas encore arrivé, hors
    *   total), partiel (un sujet illisible)}] du plus récent au plus ancien, null si la section n'existe pas
    */
    async historiqueJoueur(pseudo, maintenant = Date.now())
    {
        const liste = await this._sujets();
        if(!liste) return null;
        const moisDe = (s) => {
                const p = ForumConvois.periode(s.titre), dernier = !p && ForumConvois.estAncien(s.titre) ? ForumConvois.jourForum(s.dernier, maintenant) : null, liste = [];
                if(!p) return dernier ? [dernier.slice(0, 7)] : [];
                for(let m = p.debut.slice(0, 7); m <= p.fin.slice(0, 7); m = ForumConvois.jourAvant(m + "-01", -31).slice(0, 7)) liste.push(m);
                return liste;
            },
            mois = [...new Set([ForumConvois.jour(maintenant).slice(0, 7), ...liste.flatMap(moisDe)])].sort().reverse(),
            fini = ForumConvois.jourAvant(ForumConvois.jour(maintenant), ForumConvois.JOURS_RELEVE + 1), resultat = [];
        for(const m of mois){
            const garde = Donnees.lireStockage(ForumConvois.CLE_MOIS, {});
            let convois = garde[m] && garde[m].map(([donneur, destinataire, bois, nourriture, arrivee]) => ({donneur, destinataire, bois, nourriture, arrivee})), partiel = false;
            if(!convois){
                convois = await this.convois(m + "-01", m + "-31", maintenant);
                if(!convois) return null;
                partiel = this.incomplet;
                if(!partiel && m + "-31" < fini) Donnees.ecrireStockage(ForumConvois.CLE_MOIS, {...Donnees.lireStockage(ForumConvois.CLE_MOIS, {}), [m] : convois.map((c) => [c.donneur, c.destinataire, c.bois, c.nourriture, c.arrivee])});
            }
            const siens = convois.filter((c) => c.bois > 0 && ForumConvois.egal(c.destinataire, pseudo)), enRoute = (c) => c.arrivee > maintenant;
            if(siens.length) resultat.push({mois : m, ...DemandeConvoi.totaux(siens.filter((c) => !enRoute(c))), route : siens.filter(enRoute).reduce((t, c) => t + c.bois, 0), partiel});
        }
        return resultat;
    }
    /* ------------------------------------------------------------------ */
    /* ---- Écriture --------------------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Note un convoi dans le journal de la semaine de son arrivée. S'il n'existe pas encore, un ancien sujet du joueur est
    * renommé, sinon le journal est créé.
    *
    * @param {Number} arrivee ms
    * @param {String} message (DemandeConvoi.messageLivraison ou messageReleve)
    * @return {Promise<String>} id du sujet
    */
    async noter(arrivee, message)
    {
        this._listeCache = null;
        const liste = await this._sujets(), id = localStorage.getItem(ForumConvois.CLE_SECTION);
        if(!liste || !id) throw new Error("Section des convois introuvable sur le forum : le convoi n'a pas été noté.");
        const semaine = ForumConvois.semaine(arrivee), titre = ForumConvois.titreLivraisons(semaine), duMoment = (s) => { const p = ForumConvois.periode(s.titre); return !!p && p.semaine && p.fin === semaine.fin; },
            premier = (l) => (l || []).filter(duMoment).map((s) => s.id).sort((a, b) => Number(a) - Number(b))[0];
        const sujet = premier(liste) || await this.reutiliser(liste, semaine);
        if(sujet){
            await this.ajouter({sujet}, message);
            return sujet;
        }
        await this._suivre("Convoi noté sur le forum", () => this._client.creerSujet(titre, message, id));
        // le sujet créé : le plus récent de ce titre ouvert par le joueur (un autre membre a pu créer le sien en même temps)
        this._listeCache = null;
        const apres = (await this._liste(id)) || [], cree = apres.filter((s) => duMoment(s) && ForumConvois.egal(s.auteur, monProfil.pseudo)).map((s) => s.id).sort((a, b) => Number(b) - Number(a))[0] || premier(apres);
        if(!cree) throw new Error("Le journal de la semaine n'apparaît pas sur le forum : le convoi n'a pas été noté.");
        this._listeCache = null;
        return cree;
    }
    /**
    * Renomme en journal d'une semaine un ancien sujet du joueur : journal d'un jour ou demandes closes d'une version précédente.
    * Un sujet de stockage en double sert aussi. Un journal de la même semaine d'abord, sinon le plus ancien sujet. Son contenu est gardé, et le titre commence au jour de
    * son plus ancien convoi.
    *
    * @return {Promise<String|null>} id du sujet renommé, null s'il n'y en a pas
    */
    async reutiliser(liste, semaine)
    {
        const stockage = ForumConvois.sujetStockage(liste), libre = (s) => {
                const p = ForumConvois.periode(s.titre), joueur = ForumConvois.sujetJoueur(s.titre);
                return ForumConvois.egal(s.auteur, monProfil.pseudo) && (ForumConvois.ancienneFiche(s.titre) || ForumConvois.estStockage(s.titre) ? !!stockage && s.id !== stockage.id : p ? !p.semaine : joueur ? !joueur.ouverte : s.titre.startsWith(DemandeConvoi.CLOSE));
            },
            loin = (s) => { const p = ForumConvois.periode(s.titre); return p && p.debut >= semaine.debut && p.fin <= semaine.fin ? 0 : 1; };
        for(const s of liste.filter(libre).sort((a, b) => loin(a) - loin(b) || Number(a.id) - Number(b.id))){
            const lu = await this._suivre("Ancien sujet à réutiliser", () => this._lire(s.id));
            // illisible, fermé, ou avec une demande encore ouverte : laissé tel quel
            if(!lu.messages.length || lu.ferme || ForumConvois.demandesDuSujet(lu).map((d) => DemandeConvoi.depuisSujet(d)).some((d) => d && !d.close)) continue;
            const debut = ForumConvois.assembler([{...lu, titre : s.titre}], "").map((c) => c.jour).concat(semaine.debut).sort()[0];
            // premier message renvoyé tel quel ; le forum double ses retours à la ligne à chaque modification
            await this._suivre("Ancien sujet à réutiliser", () => this._client.modifierSujet(ForumConvois.titreLivraisons({debut, fin : semaine.fin}), lu.messages[0].texte.replace(/\n{2,}/g, "\n"), s.id));
            this._listeCache = null;
            const relu = ((await this._liste(localStorage.getItem(ForumConvois.CLE_SECTION))) || []).find((x) => x.id === s.id), p = relu && ForumConvois.periode(relu.titre);
            this._listeCache = null;
            // titre refusé par le forum : un journal est créé
            return p && p.semaine && p.fin === semaine.fin ? s.id : null;
        }
        return null;
    }
    /**
    * Retire un convoi du journal : annulé dans le jeu, ou noté avec une autre quantité que celle reçue.
    */
    retirer(convoi)
    {
        return this.ajouter({sujet : convoi.sujet}, DemandeConvoi.messageAnnulation(convoi.id, ForumConvois.egal(convoi.auteur, monProfil.pseudo) ? "" : convoi.auteur));
    }
    /**
    * Ajoute un message (convoi, annulation, clôture) à un sujet, puis relit le sujet pour vérifier qu'il y
    * figure : un envoi accepté en apparence mais non enregistré lève une erreur.
    */
    async ajouter(demande, message)
    {
        this._listeCache = null;
        // demande d'un sujet mensuel (« sujet#message ») : la ligne pour l'extension, en fin de message, dit laquelle
        const [id, dans] = String(demande.sujet).split("#");
        if(dans) message += ";s=" + dans;
        await this._suivre("Convoi noté sur le forum", () => this._client.envoyerMessage(id, message));
        // ligne « ALZ1;… » du message (motif de DemandeConvoi.lireLigne), à défaut le message entier
        const ligne = (String(message).match(/ALZ1;[a-z](?:;[a-z]=[0-9A-Za-z.\-]*)*/) || [String(message).trim()])[0], moi = String(monProfil.pseudo).toLowerCase();
        let lu;
        try{
            lu = await this._suivre("Convoi noté sur le forum", () => this._lire(id));
        }catch(e){
            throw Object.assign(new Error("Le message a été envoyé mais le forum n'a pas pu être relu : rechargez la page pour vérifier qu'il est publié avant de le renvoyer."), {code : "incertain"});
        }
        // ligne retrouvée telle quelle (« ALZ1;x;i=12 » ne se confond pas avec un « ALZ1;x;i=123 » posté avant)
        const lignes = (t) => String(t).match(/ALZ1;[a-z](?:;[a-z]=[0-9A-Za-z.\-]*)*/g) || [String(t).trim()];
        if(!lu.messages.some((m) => m.auteur.toLowerCase() === moi && lignes(m.texte).includes(ligne)))
            throw new Error("Le message n'apparaît pas dans le sujet du forum : il n'a pas été enregistré.");
    }
    /**
    * Clôt les demandes que le joueur avait ouvertes avec une version précédente : elles ne sont plus servies, et les membres
    * pas encore à jour ne les livrent plus. Lues par convois() (this.anciennes).
    *
    * @return {Promise<Boolean>} vrai si une demande a été close
    */
    async cloreAnciennes()
    {
        let close = false;
        for(const {demande, titre, texte} of this.anciennes || []){
            await this.ajouter(demande, DemandeConvoi.messageCloture());
            close = true;
            const joueur = ForumConvois.sujetJoueur(titre);
            await this._client.modifierSujet(joueur ? `Convois de ${joueur.pseudo} (${joueur.mois}) : terminé` : titre.replace(DemandeConvoi.OUVERTE, DemandeConvoi.CLOSE), texte, String(demande.sujet).split("#")[0]);
        }
        this.anciennes = [];
        if(close) this._listeCache = null;
        return close;
    }
}
ForumConvois.NOM_SECTION = "Convois Allianzzz";
// noms donnés à la section par des versions précédentes de l'extension
ForumConvois.ANCIENS_NOMS = ["Convois Alianzzz"];
// sessionStorage : id retenu déjà revérifié pendant cette session
ForumConvois.CLE_VERIFIEE = "allianzzz_convoisSectionVerifiee";
ForumConvois.CLE_SECTION = "allianzzz_convoisSection";
// dernière recherche de la section depuis une page ordinaire, et durée avant la suivante si elle n'a pas été trouvée
ForumConvois.CLE_RECHERCHE = "allianzzz_convoisRecherche";
ForumConvois.PAUSE_RECHERCHE = 3600 * 1000;
ForumConvois.CLE_CACHE = "allianzzz_convoisSujets";
// convois des mois terminés, gardés pour de bon : AAAA-MM → [[expéditeur, destinataire, bois, nourriture, arrivée]]
ForumConvois.CLE_MOIS = "allianzzz_convoisMois2";
// dernière écriture du stockage du joueur : {pseudo, section, date (envoi), releve (lecture des quantités), libre,
// capacite, nourriture, echec (forum illisible)} (sans les quantités : envoi non abouti)
ForumConvois.CLE_FICHE = "allianzzz_convoisFiche";
// titre du sujet du stockage, copie gardée dans le navigateur ({sujet, signature, lu}) et durée avant de le relire
ForumConvois.TITRE_STOCKAGE = "*** STOCKAGE ***";
ForumConvois.CLE_STOCKAGE = "allianzzz_convoisStockage";
// fiches des joueurs à la dernière lecture du sujet du stockage (pseudo en minuscules → fiche), jamais oubliées
ForumConvois.CLE_FICHES = "allianzzz_convoisFiches";
ForumConvois.DUREE_STOCKAGE = 5 * 60 * 1000;
// stockage réécrit si une place libre a changé de 1 % de la capacité, ou après 6 heures ; jamais deux fois en 2 minutes
ForumConvois.SEUIL_FICHE = 0.01;
ForumConvois.DUREE_FICHE = 6 * 3600 * 1000;
ForumConvois.PAUSE_FICHE = 2 * 60 * 1000;
// forum illisible depuis une page ordinaire : nouvel essai après 10 minutes
ForumConvois.PAUSE_ECHEC = 10 * 60 * 1000;
// durée de conservation des sujets lus (jours) : la plus longue période affichée est de 30 jours, un mois entier de 31
ForumConvois.JOURS_HISTORIQUE = 33;
// un convoi noté au jour de son envoi (version précédente) est arrivé au plus tard ce nombre de jours après
ForumConvois.JOURS_TRAJET = 2;
// écart d'arrivée toléré entre deux relevés du même convoi (ms)
ForumConvois.ECART_MEME = 10 * 60 * 1000;
// convois reçus depuis moins de JOURS_RELEVE jours : notés par leur destinataire s'ils ne le sont pas
ForumConvois.JOURS_RELEVE = 6;
ForumConvois.CLE_CREATION = "allianzzz_convoisCreationTentee";
// (la pause entre requêtes est assurée par RequeteJeu)
ForumConvois.DUREE_CACHE_LISTE = 30000;
// liste des sujets gardée pour tous les lecteurs de la page (rappel, stockage, tableau), et lectures en cours
ForumConvois._listePartagee = null;
ForumConvois._listeEnCours = null;
ForumConvois._recherche = null;
ForumConvois.DUREE_VERIFIEE = 86400000;
ForumConvois._enCreation = false;
// données des versions précédentes (demandes de part), plus utilisées
try{ for(const cle of ["convoisMois", "convoisTitres", "convoisBilans", "chaineJour", "chaineDemande", "chaineHistorique"]) localStorage.removeItem("allianzzz_" + cle); }catch(e){}

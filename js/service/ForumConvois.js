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
    constructor(client = null)
    {
        this._client = client || window.forumGlobal || new ForumAlliance();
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
                dernier : ligne.find("td[rowspan] div").last().text().replace(/\s+/g, " ").trim()
            });
        });
        return sujets;
    }
    /**
    * Sujet (réponse de callGetTopic) : titre, fermé ou non, messages avec leur id, auteur et texte.
    *
    * @param {jQuery} racine réponse analysée
    * @param {String} id id du sujet
    * @return {Object} {id, titre, ferme, messages : [{id, auteur, texte}]}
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
                texte : copie.text().split("\n").map((l) => l.trim()).join("\n").trim()
            });
        });
        // cadenas « Sujet Fermé » que le jeu met en fin de sujet ; une image dans un message ne compte pas
        const ferme = racine.find("img[src$='images/icone/lock.png']").filter((i, img) => !$(img).closest(".messageForum").length).length > 0;
        return {id, titre : racine.find("h2").first().text().trim(), ferme, messages};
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
        const page = await $.ajax({url : location.origin + "/alliance.php?forum_menu"});
        let sections = ForumConvois.lireSections(Dom.parseHtml(page));
        if(!sections.length){
            // liste des sections chargée par le forum après la page, comme le fait le jeu : callGetForum(), avec la
            // section citée dans la page s'il y en a une, sans argument sinon
            const autre = (String(page).match(/callGetForum\('?(\d+)/) || [])[1];
            sections = ForumConvois.lireSections(ForumAlliance.contenuReponse(await this._client.consulterSection(autre)));
        }
        // aucune section lue (forum injoignable, page inattendue) : rien n'est conclu, l'id retenu reste
        if(!sections.length) return chercher ? null : retenu;
        const id = ForumConvois.idSection(sections);
        try{ sessionStorage.setItem(ForumConvois.CLE_VERIFIEE, "1"); }catch(e){}
        if(id) ForumConvois.memoriserSection(id);
        else localStorage.removeItem(ForumConvois.CLE_SECTION);
        return id;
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
        const cache = Donnees.lireStockage(ForumConvois.CLE_SUJETS, {}), garde = {}, demandes = [];
        for(const sujet of liste.filter((s) => s.titre.startsWith(DemandeConvoi.OUVERTE))){
            const signature = sujet.reponses + "|" + sujet.dernier;
            let lu = cache[sujet.id] && cache[sujet.id].signature === signature ? cache[sujet.id].sujet : null;
            if(!lu){
                lu = ForumConvois.lireSujet(ForumAlliance.contenuReponse(await this._client.consulterSujet(sujet.id)), sujet.id);
                await new Promise((r) => setTimeout(r, ForumConvois.PAUSE));
            }
            // un sujet lu sans aucun message (réponse inattendue) n'est pas gardé : il sera relu la prochaine fois
            if(lu && lu.messages && lu.messages.length) garde[sujet.id] = {signature, sujet : lu};
            const demande = DemandeConvoi.depuisSujet(lu);
            if(demande && !demande.close) demandes.push(demande);
        }
        try{ Donnees.ecrireStockage(ForumConvois.CLE_SUJETS, garde); }catch(e){}
        return demandes;
    }
    /**
    * Sujets de la section, null si la section n'est pas la nôtre (supprimée, renommée ou inaccessible).
    */
    async _liste(id)
    {
        const racine = ForumAlliance.contenuReponse(await this._client.consulterSection(id)),
            active = racine.find(`span.forum${id}`).first().text().replace(/\s+/g, " ").trim();
        if(ForumAlliance.accesRefuse(racine) || !ForumConvois.estSection(active)) return null;
        return ForumConvois.lireListe(racine);
    }
    /* ------------------------------------------------------------------ */
    /* ---- Écriture ---------------------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Crée le sujet d'une demande du joueur.
    *
    * Une demande identique déjà ouverte (même titre, même auteur) n'est republiée qu'avec options.doublon : sinon
    * l'erreur a le code "doublon". Si l'envoi est parti mais que la relecture échoue, l'erreur a le code "incertain" :
    * la demande est peut-être publiée, il ne faut pas la renvoyer sans relire le forum.
    *
    * @param {DemandeConvoi} demande nourriture, materiaux, echeance, commentaire
    * @param {Object} options doublon : publier même si une demande identique est déjà ouverte
    * @return {Promise}
    */
    async creerDemande(demande, options = {})
    {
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
        const avant = miens(liste);
        if(avant > 0 && !options.doublon) throw erreur("Une demande identique est déjà ouverte sur le forum.", "doublon");
        await this._client.creerSujet(titre, DemandeConvoi.messageDemande(demande), id);
        let apres;
        try{
            apres = await this._liste(id);
        }catch(e){
            apres = null;
        }
        if(apres === null) throw erreur("La demande a été envoyée mais le forum n'a pas pu être relu : rechargez la page pour vérifier qu'elle est publiée avant de la renvoyer.", "incertain");
        if(miens(apres) <= avant) throw new Error("La demande n'apparaît pas sur le forum : elle n'a pas été publiée.");
    }
    /**
    * Ajoute un message (convoi, annulation, clôture) au sujet d'une demande, puis relit le sujet pour vérifier qu'il y
    * figure : un envoi accepté en apparence mais non enregistré lève une erreur.
    */
    async ajouter(demande, message)
    {
        await this._client.envoyerMessage(demande.sujet, message);
        // ligne « ALZ1;… » du message (motif de DemandeConvoi.lireLigne), à défaut le message entier
        const ligne = (String(message).match(/ALZ1;[a-z](?:;[a-z]=[0-9A-Za-z.\-]*)*/) || [String(message).trim()])[0], moi = String(monProfil.pseudo).toLowerCase(),
            lu = ForumConvois.lireSujet(ForumAlliance.contenuReponse(await this._client.consulterSujet(demande.sujet)), demande.sujet);
        if(!lu.messages.some((m) => m.auteur.toLowerCase() === moi && m.texte.includes(ligne)))
            throw new Error("Le message n'apparaît pas dans le sujet du forum : il n'a pas été enregistré.");
    }
    /**
    * Titre « [Close] » sur le sujet d'une demande close par le demandeur, avec son premier message inchangé.
    */
    renommerClose(demande)
    {
        return this._client.modifierSujet(DemandeConvoi.titre(demande.demandeur, demande.nourriture, demande.materiaux, true), demande.texte, demande.sujet);
    }
}
ForumConvois.NOM_SECTION = "Convois Allianzzz";
// noms donnés à la section par des versions précédentes de l'extension
ForumConvois.ANCIENS_NOMS = ["Convois Alianzzz"];
// sessionStorage : id retenu déjà revérifié pendant cette session
ForumConvois.CLE_VERIFIEE = "allianzzz_convoisSectionVerifiee";
ForumConvois.CLE_SECTION = "allianzzz_convoisSection";
ForumConvois.CLE_SUJETS = "allianzzz_convoisSujets";
ForumConvois.CLE_CREATION = "allianzzz_convoisCreationTentee";
// pause entre deux lectures de sujets (ms)
ForumConvois.PAUSE = 300;
ForumConvois._enCreation = false;

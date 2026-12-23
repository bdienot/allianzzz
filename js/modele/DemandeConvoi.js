/*
 * modele/DemandeConvoi.js
 * Demande de convoi de l'alliance (pommes, bois) et convois envoyés pour elle, relus des messages de son sujet du forum.
 **********************************************************************/

/**
* Une demande de convoi est un sujet de la section des convois du forum d'alliance (ForumConvois). Chaque événement y
* est un message ajouté par celui qui agit, jamais une réécriture du message d'un autre : la demande elle-même (premier
* message, par le demandeur), sa clôture (par le demandeur), les convois envoyés et leurs
* annulations (par l'expéditeur). Un message a une partie lisible par les joueurs et une dernière ligne pour l'extension :
* « ALZ1;type;cle=valeur;… » (n : pommes, m : bois, e : échéance AAAA-MM-JJ, i : id du convoi, a : arrivée en secondes
* depuis 1970). L'état se recalcule en relisant les messages dans l'ordre ; l'auteur d'un message est celui que le forum
* affiche, une ligne d'un autre auteur que celui attendu est ignorée.
*
* @class DemandeConvoi
* @constructor
* @param {Object} parametres {sujet, demandeur, nourriture, materiaux, echeance, commentaire}
*/
class DemandeConvoi
{
    constructor(parametres = {})
    {
        this.sujet = parametres.sujet || null;
        this.demandeur = parametres.demandeur || "";
        this.nourriture = Math.max(0, Math.floor(parametres.nourriture || 0));
        this.materiaux = Math.max(0, Math.floor(parametres.materiaux || 0));
        // AAAA-MM-JJ, ou "" sans échéance
        this.echeance = parametres.echeance || "";
        this.commentaire = parametres.commentaire || "";
        // texte du premier message, renvoyé tel quel quand le titre change
        this.texte = parametres.texte || "";
        this.close = false;
        // demande de la part du jour de la chaîne (« Demander ma part »), marquée p=1 dans sa ligne pour l'extension
        this.part = !!parametres.part;
        // convois envoyés pour la demande : {id, expediteur, nourriture, materiaux, arrivee (ms)}
        this.convois = [];
    }
    /* ------------------------------------------------------------------ */
    /* ---- Lignes pour l'extension ------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Ligne pour l'extension : « ALZ1;type;cle=valeur;… » (valeurs nulles ou vides omises).
    *
    * @param {String} type d (demande), f (clôture), c (convoi), x (convoi annulé)
    * @param {Object} champs
    * @return {String}
    */
    static ligne(type, champs = {})
    {
        return [DemandeConvoi.MARQUE, type, ...Object.entries(champs).filter(([, v]) => v !== "" && v != null).map(([cle, v]) => cle + "=" + v)].join(";");
    }
    /**
    * Dernière ligne pour l'extension d'un message (celle que l'extension a écrite en dernier).
    *
    * @param {String} texte texte du message
    * @return {Object|null} {type, champs}
    */
    static lireLigne(texte)
    {
        const lignes = String(texte || "").match(/ALZ1;[a-z](?:;[a-z]=[0-9A-Za-z.\-]*)*/g);
        if(!lignes) return null;
        const [, type, ...paires] = lignes[lignes.length - 1].split(";"), champs = {};
        for(const paire of paires){
            const [cle, valeur] = paire.split("=");
            champs[cle] = valeur;
        }
        return {type, champs};
    }
    /* ------------------------------------------------------------------ */
    /* ---- Messages écrits sur le forum -------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Quantités lisibles : « 400 000 pommes et 2 000 bois », ou une seule ressource.
    */
    static quantites(nourriture, materiaux)
    {
        const parts = [];
        if(nourriture) parts.push(numeral(nourriture).format() + " pommes");
        if(materiaux) parts.push(numeral(materiaux).format() + " bois");
        return parts.join(" et ") || "rien";
    }
    /**
    * Titre du sujet : « [Ouverte] Pseudo : 400k pommes, 2M bois » ; « [Close] … » une fois close.
    */
    static titre(demandeur, nourriture, materiaux, close = false)
    {
        const court = (n) => numeral(n).format("0.[0]a").replace(/\s/g, "");
        const parts = [];
        if(nourriture) parts.push(court(nourriture) + " pommes");
        if(materiaux) parts.push(court(materiaux) + " bois");
        return `${close ? DemandeConvoi.CLOSE : DemandeConvoi.OUVERTE} ${demandeur} : ${parts.join(", ") || "rien"}`;
    }
    /**
    * Premier message du sujet : la demande.
    */
    static messageDemande({nourriture, materiaux, echeance = "", commentaire = "", part = false})
    {
        const pour = echeance ? `, pour le ${moment(echeance, "YYYY-MM-DD").format("DD/MM/YYYY")}` : "";
        const note = DemandeConvoi.nettoyer(commentaire);
        return `Demande de convoi : ${DemandeConvoi.quantites(nourriture, materiaux)}${pour}.\n${note ? note + "\n" : ""}`
            + `Envoyez avec Allianzzz (page Commerce) pour que le convoi soit compté.\n`
            + DemandeConvoi.ligne("d", {n : nourriture, m : materiaux, e : echeance, p : part ? 1 : ""});
    }
    /**
    * Message du demandeur qui clôt sa demande, avec ce qu'il a reçu.
    */
    static messageCloture(nourriture, materiaux)
    {
        return `Demande close. Reçu : ${DemandeConvoi.quantites(nourriture, materiaux)}. Merci !\n` + DemandeConvoi.ligne("f");
    }
    /**
    * Message de l'expéditeur d'un convoi, posté une fois le convoi accepté par le jeu.
    *
    * @param {Object} convoi {id, nourriture, materiaux, arrivee (ms)}
    */
    static messageConvoi({id, nourriture, materiaux, arrivee})
    {
        return `Convoi envoyé : ${DemandeConvoi.quantites(nourriture, materiaux)}, arrivée le ${moment(arrivee).format("DD/MM à HH[h]mm")}.\n`
            + DemandeConvoi.ligne("c", {i : id, n : nourriture, m : materiaux, a : Math.round(arrivee / 1000)});
    }
    /**
    * Message d'une livraison directe de la part du jour (tableau de la chaîne), dans le sujet des livraisons du jour.
    *
    * @param {Object} convoi {id, materiaux, arrivee (ms)}
    * @param {String} pseudo destinataire
    */
    static messageLivraison({id, materiaux, arrivee}, pseudo)
    {
        return `Livraison directe de la part du jour : ${DemandeConvoi.quantites(0, materiaux)} pour ${DemandeConvoi.nettoyer(pseudo)}, arrivée le ${moment(arrivee).format("DD/MM à HH[h]mm")}.\n`
            + DemandeConvoi.ligne("l", {i : id, j : DemandeConvoi.encoderPseudo(pseudo), m : materiaux});
    }
    /**
    * Pseudo écrit dans une ligne pour l'extension (octets UTF-8 en hexadécimal : seuls chiffres et lettres y passent).
    */
    static encoderPseudo(pseudo)
    {
        return Array.from(new TextEncoder().encode(String(pseudo || ""))).map((o) => o.toString(16).padStart(2, "0")).join("");
    }
    static decoderPseudo(hexa)
    {
        const octets = String(hexa || "").match(/^(?:[0-9a-f]{2})+$/i) ? String(hexa).match(/../g).map((o) => parseInt(o, 16)) : [];
        try{
            return new TextDecoder("utf-8", {fatal : true}).decode(new Uint8Array(octets));
        }catch(e){
            return "";
        }
    }
    /**
    * Message de l'expéditeur d'un convoi annulé dans le jeu.
    */
    static messageAnnulation(id)
    {
        return "Convoi annulé.\n" + DemandeConvoi.ligne("x", {i : id});
    }
    /**
    * Commentaire du demandeur, sans ligne pour l'extension (elle passerait pour la sienne).
    */
    static nettoyer(texte)
    {
        return String(texte || "").replace(/ALZ\d*;/gi, "").trim().slice(0, 300);
    }
    /* ------------------------------------------------------------------ */
    /* ---- Relecture d'un sujet ---------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Demande relue des messages de son sujet (ForumConvois.lireSujet), dans l'ordre de leurs id.
    *
    * @param {Object} sujet {id, titre, ferme, messages : [{id, auteur, texte}]}
    * @param {Number} maintenant ms : un convoi annoncé pour plus tard que maintenant + DUREE_MAX_CONVOI est ignoré
    * @return {DemandeConvoi|null} null si le premier message n'est pas une demande
    */
    static depuisSujet(sujet, maintenant = Date.now())
    {
        const messages = [...(sujet.messages || [])].sort((a, b) => Number(a.id) - Number(b.id)),
            entier = (v) => Math.max(0, parseInt(v) || 0),
            date = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : "";
        if(!messages.length) return null;
        const premiere = DemandeConvoi.lireLigne(messages[0].texte);
        if(!premiere || premiere.type !== "d") return null;
        const demande = new DemandeConvoi({sujet : sujet.id, demandeur : messages[0].auteur, nourriture : entier(premiere.champs.n),
            materiaux : entier(premiere.champs.m), echeance : date(premiere.champs.e), texte : messages[0].texte, part : premiere.champs.p === "1"});
        // date de la demande, telle que le forum l'affiche (« 07 déc. à 16h33 »)
        demande.date = messages[0].date || "";
        demande.commentaire = String(messages[0].texte).split("\n").slice(1).filter((l) => !/ALZ1;|^Envoyez avec Allianzzz/.test(l)).join("\n").trim();
        for(const message of messages.slice(1)){
            const ligne = DemandeConvoi.lireLigne(message.texte);
            if(!ligne) continue;
            const {type, champs} = ligne, duDemandeur = message.auteur === demande.demandeur;
            if(type === "f" && duDemandeur)
                demande.close = true;
            // convoi d'un autre membre, avec une arrivée plausible : pas avant 2020, et pas plus loin que la plus longue
            // durée d'un convoi (une ligne écrite à la main avec une arrivée en 2100 bloquerait la demande « en route »)
            else if(type === "c" && !duDemandeur && champs.i && !demande.convois.some((c) => c.id === champs.i)
                && entier(champs.a) >= DemandeConvoi.ARRIVEE_MIN && entier(champs.a) * 1000 <= maintenant + DemandeConvoi.DUREE_MAX_CONVOI)
                demande.convois.push({id : champs.i, expediteur : message.auteur, nourriture : entier(champs.n), materiaux : entier(champs.m), arrivee : entier(champs.a) * 1000});
            else if(type === "x")
                demande.convois = demande.convois.filter((c) => !(c.id === champs.i && c.expediteur === message.auteur));
        }
        // chaque convoi est compté au plus pour ce qui restait à envoyer (dans l'ordre des messages) : une ligne écrite à la
        // main avec des quantités démesurées ne fausse pas le bilan au-delà de la demande
        const reste = {n : demande.nourriture, m : demande.materiaux};
        demande.convois = demande.convois.map((c) => {
            const n = Math.min(c.nourriture, reste.n), m = Math.min(c.materiaux, reste.m);
            reste.n -= n;
            reste.m -= m;
            return {...c, nourriture : n, materiaux : m};
        }).filter((c) => c.nourriture || c.materiaux);
        if(sujet.ferme) demande.close = true;
        return demande;
    }
    /* ------------------------------------------------------------------ */
    /* ---- État -------------------------------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * Livré (convois arrivés), en route et reste à envoyer, par ressource.
    *
    * @param {Number} maintenant ms
    * @return {Object} {livre : {n, m}, route : {n, m}, reste : {n, m}}
    */
    bilan(maintenant = Date.now())
    {
        const livre = {n : 0, m : 0}, route = {n : 0, m : 0};
        for(const c of this.convois){
            const cible = c.arrivee <= maintenant ? livre : route;
            cible.n += c.nourriture;
            cible.m += c.materiaux;
        }
        return {livre, route, reste : {n : Math.max(0, this.nourriture - livre.n - route.n), m : Math.max(0, this.materiaux - livre.m - route.m)}};
    }
    /**
    * Vrai quand tout est livré d'après les messages du sujet (rien en route ni à envoyer) : le demandeur peut la clore.
    * N'importe quel membre peut écrire un message de convoi : c'est une indication, que le demandeur confirme en close.
    */
    estComplete(maintenant = Date.now())
    {
        const {route, reste} = this.bilan(maintenant);
        return !reste.n && !reste.m && !route.n && !route.m;
    }
    /**
    * Vrai si l'échéance est passée et qu'il reste quelque chose à envoyer.
    */
    estEnRetard(maintenant = Date.now())
    {
        const {reste} = this.bilan(maintenant);
        return !!this.echeance && (reste.n > 0 || reste.m > 0) && moment(maintenant).isAfter(moment(this.echeance, "YYYY-MM-DD").endOf("day"));
    }
}
DemandeConvoi.MARQUE = "ALZ1";
// arrivée minimale d'un convoi (secondes depuis 1970 : 1er janvier 2020)
DemandeConvoi.ARRIVEE_MIN = 1577836800;
// durée maximale plausible d'un convoi (ms)
DemandeConvoi.DUREE_MAX_CONVOI = 15 * 24 * 3600 * 1000;
DemandeConvoi.OUVERTE = "[Ouverte]";
DemandeConvoi.CLOSE = "[Close]";

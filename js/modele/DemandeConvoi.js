/*
 * modele/DemandeConvoi.js
 * Demande de convoi de l'alliance (pommes, bois) et convois envoyés pour elle, relus des messages de son sujet du forum.
 **********************************************************************/

/**
* Une demande de convoi est une suite de messages du sujet mensuel de son demandeur (ForumConvois.demandesDuSujet), ou un
* sujet entier pour celles des versions précédentes. Chaque événement y est un message ajouté par celui qui agit, jamais une réécriture du message d'un autre : la demande elle-même (premier
* message, par le demandeur), sa clôture (par le demandeur), les convois envoyés et leurs
* annulations (par l'expéditeur), les convois reçus d'après les messages du jeu (type r, par le demandeur : i id du
* message du jeu, j expéditeur, c convoi annoncé rapproché), les convois en route vers lui que leur expéditeur n'a pas
* annoncés (type e, par le demandeur : j expéditeur). Un message a une partie lisible par les joueurs et une dernière ligne pour l'extension :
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
        // convois envoyés pour la demande : {id, expediteur, nourriture, materiaux, arrivee (ms), recu (confirmé par le demandeur)}
        this.convois = [];
        // convois reçus d'après les messages du jeu, relevés par le demandeur : {id, de, nourriture, materiaux, date (ms), convoi}
        this.recus = [];
        this.recu = {n : 0, m : 0};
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
    static messageDemande({nourriture, materiaux, echeance = "", commentaire = "", part = false, id = ""})
    {
        const pour = echeance ? `, pour le ${moment(echeance, "YYYY-MM-DD").format("DD/MM/YYYY")}` : "";
        const note = DemandeConvoi.nettoyer(commentaire);
        return `Demande de convoi : ${DemandeConvoi.quantites(nourriture, materiaux)}${pour}.\n${note ? note + "\n" : ""}`
            + `Envoyez avec Allianzzz (page Commerce) pour que le convoi soit compté.\n`
            + DemandeConvoi.ligne("d", {n : nourriture, m : materiaux, e : echeance, p : part ? 1 : "", i : id});
    }
    /**
    * Premier message du sujet mensuel d'un joueur. Sans ligne pour l'extension : il est renvoyé à chaque changement de titre.
    */
    static messageSujet(pseudo, mois)
    {
        return `Suivi des convois de ${DemandeConvoi.nettoyer(pseudo)} (${mois}), tenu par l'extension Allianzzz : ses demandes, les convois en route et les convois reçus sont ajoutés à la suite.\n`
            + "Envoyez avec Allianzzz (page Commerce) pour que le convoi soit compté. Merci de ne pas modifier ces messages.";
    }
    /**
    * Dernier message du sujet mensuel d'un joueur : bois reçu pendant le mois, par expéditeur (type b : m total, n convois ;
    * j expéditeurs, q bois et c convois de chacun, séparés par des points). Rien n'est compté après lui.
    *
    * @param {String} mois MM/AAAA
    * @param {Array} convois {donneur, bois}
    */
    static messageBilan(mois, convois)
    {
        const {total, nb, par} = DemandeConvoi.totaux(convois);
        return `Bilan de ${mois} : ${nb ? `${DemandeConvoi.quantites(0, total)} reçus en ${nb} ${nb > 1 ? "convois" : "convoi"}` : "aucun convoi reçu"} (demandes de part et livraisons directes). Le suivi de ce mois est terminé.\n`
            + par.map((p) => `- ${DemandeConvoi.nettoyer(p.de)} : ${DemandeConvoi.quantites(0, p.bois)} (${p.nb})\n`).join("")
            + DemandeConvoi.ligne("b", {m : total, n : nb, j : par.map((p) => DemandeConvoi.encoderPseudo(p.de)).join("."), q : par.map((p) => p.bois).join("."), c : par.map((p) => p.nb).join(".")});
    }
    /**
    * Bilan écrit dans un message, null si ce n'en est pas un.
    *
    * @return {Object|null} {total, nb, par : [{de, bois, nb}]}
    */
    static lireBilan(texte)
    {
        const ligne = DemandeConvoi.lireLigne(texte);
        if(!ligne || ligne.type !== "b") return null;
        const entier = (v) => Math.max(0, parseInt(v) || 0), liste = (v) => v ? String(v).split(".") : [], {m, n, j, q, c} = ligne.champs;
        return {total : entier(m), nb : entier(n), par : liste(j).map((hexa, i) => ({de : DemandeConvoi.decoderPseudo(hexa), bois : entier(liste(q)[i]), nb : entier(liste(c)[i])})).filter((p) => p.de)};
    }
    /**
    * Bois et nombre de convois, en tout et par expéditeur (du plus gros au plus petit).
    */
    static totaux(convois)
    {
        const par = new Map();
        for(const c of convois){
            const cle = String(c.donneur).toLowerCase(), p = par.get(cle) || {de : c.donneur, bois : 0, nb : 0};
            p.bois += c.bois;
            p.nb += c.nb || 1;
            par.set(cle, p);
        }
        const liste = [...par.values()].sort((a, b) => b.bois - a.bois);
        return {total : liste.reduce((t, p) => t + p.bois, 0), nb : liste.reduce((t, p) => t + p.nb, 0), par : liste};
    }
    /**
    * Message du demandeur qui clôt sa demande, avec ce qu'il a reçu.
    */
    static messageCloture(nourriture, materiaux, auto = false)
    {
        if(auto === "fin") return `Demande close : journée terminée. Reçu : ${DemandeConvoi.quantites(nourriture, materiaux)} ; le reste n'est plus attendu.\n` + DemandeConvoi.ligne("f");
        return (auto ? `Demande close automatiquement : reçu ${DemandeConvoi.quantites(nourriture, materiaux)} d'après les messages du jeu. Merci !\n`
            : `Demande close. Reçu : ${DemandeConvoi.quantites(nourriture, materiaux)}. Merci !\n`) + DemandeConvoi.ligne("f");
    }
    /**
    * Message du demandeur : convoi reçu, relevé dans les messages du jeu (« X vient de vous livrer … »). Il compte aussi
    * les convois des membres sans l'extension, qui n'écrivent rien sur le forum.
    *
    * @param {Object} recu {id (message du jeu), de, nourriture, materiaux, date (ms), convoi (id du convoi annoncé, s'il y en a un)}
    */
    static messageRecu({id, de, nourriture, materiaux, date, convoi = ""})
    {
        return `Convoi reçu de ${DemandeConvoi.nettoyer(de)} : ${DemandeConvoi.quantites(nourriture, materiaux)}, arrivé le ${DemandeConvoi.dateHeure(date)} (relevé par Allianzzz dans les messages du jeu).\n`
            + DemandeConvoi.ligne("r", {i : id, j : DemandeConvoi.encoderPseudo(de), n : nourriture, m : materiaux, a : Math.round(date / 1000), c : convoi});
    }
    /**
    * Message de l'expéditeur d'un convoi, posté une fois le convoi accepté par le jeu.
    *
    * @param {Object} convoi {id, nourriture, materiaux, arrivee (ms)}
    */
    static messageConvoi({id, nourriture, materiaux, arrivee})
    {
        return `Convoi envoyé : ${DemandeConvoi.quantites(nourriture, materiaux)}, arrivée le ${DemandeConvoi.dateHeure(arrivee)}.\n`
            + DemandeConvoi.ligne("c", {i : id, n : nourriture, m : materiaux, a : Math.round(arrivee / 1000)});
    }
    /**
    * Message du demandeur : convoi en route vers lui d'après la page Commerce du jeu, que son expéditeur (sans l'extension)
    * n'a pas annoncé.
    *
    * @param {Object} convoi {id, de, nourriture, materiaux, arrivee (ms)}
    */
    static messageEntrant({id, de, nourriture, materiaux, arrivee})
    {
        return `Convoi en route de ${DemandeConvoi.nettoyer(de)} : ${DemandeConvoi.quantites(nourriture, materiaux)}, arrivée le ${DemandeConvoi.dateHeure(arrivee)} (relevé par Allianzzz sur la page Commerce du jeu).\n`
            + DemandeConvoi.ligne("e", {i : id, j : DemandeConvoi.encoderPseudo(de), n : nourriture, m : materiaux, a : Math.round(arrivee / 1000)});
    }
    /**
    * Message d'une livraison directe de la part du jour (tableau de la chaîne), dans le sujet des livraisons du jour.
    *
    * @param {Object} convoi {id, materiaux, arrivee (ms)}
    * @param {String} pseudo destinataire
    */
    static messageLivraison({id, materiaux, arrivee}, pseudo)
    {
        return `Livraison directe de la part du jour : ${DemandeConvoi.quantites(0, materiaux)} pour ${DemandeConvoi.nettoyer(pseudo)}, ${arrivee > 0 ? "arrivée le " + DemandeConvoi.dateHeure(arrivee) : "arrivée non connue"}.\n`
            + DemandeConvoi.ligne("l", {i : id, j : DemandeConvoi.encoderPseudo(pseudo), m : materiaux, a : arrivee > 0 ? Math.round(arrivee) : ""});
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
        let t = String(texte || ""), avant;
        // répété : « ALALZ1;Z1; » redonnerait « ALZ1; » après un seul passage
        do{ avant = t; t = t.replace(/ALZ\d*;/gi, ""); }while(t !== avant);
        return t.trim().slice(0, 300);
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
        // demande de part publiée par une version sans marque p : reconnue à son commentaire « Part du jour (chaîne) »,
        // bois seul et sans échéance
        if(premiere.champs.p === undefined && !demande.nourriture && demande.materiaux > 0 && !demande.echeance
            && demande.commentaire === (typeof Chaine !== "undefined" ? Chaine.COMMENTAIRE : "Part du jour (chaîne)")) demande.part = true;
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
                demande.convois.push({id : champs.i, expediteur : message.auteur, nourriture : entier(champs.n), materiaux : entier(champs.m), arrivee : entier(champs.a) * 1000,
                    // quantités annoncées, avant le plafond au reste : c'est à elles qu'un convoi reçu est rapproché ; date du message
                    annonce : {n : entier(champs.n), m : entier(champs.m)}, poste : message.date || ""});
            // convoi en route vers le demandeur, annoncé par lui à la place de son expéditeur
            else if(type === "e" && duDemandeur && champs.i && !demande.convois.some((c) => c.id === champs.i) && DemandeConvoi.decoderPseudo(champs.j)
                && entier(champs.a) >= DemandeConvoi.ARRIVEE_MIN && entier(champs.a) * 1000 <= maintenant + DemandeConvoi.DUREE_MAX_CONVOI)
                demande.convois.push({id : champs.i, expediteur : DemandeConvoi.decoderPseudo(champs.j), nourriture : entier(champs.n), materiaux : entier(champs.m), arrivee : entier(champs.a) * 1000,
                    annonce : {n : entier(champs.n), m : entier(champs.m)}, poste : message.date || "", entrant : true});
            // annulation par celui qui a annoncé le convoi
            else if(type === "x")
                demande.convois = demande.convois.filter((c) => !(c.id === champs.i && (c.entrant ? duDemandeur : c.expediteur === message.auteur)));
            // convoi reçu, relevé par le demandeur dans les messages du jeu
            else if(type === "r" && duDemandeur && champs.i && !demande.recus.some((r) => r.id === champs.i) && entier(champs.a) >= DemandeConvoi.ARRIVEE_MIN)
                demande.recus.push({id : champs.i, de : DemandeConvoi.decoderPseudo(champs.j), nourriture : entier(champs.n), materiaux : entier(champs.m),
                    date : entier(champs.a) * 1000, convoi : champs.c || ""});
        }
        // le même convoi annoncé aussi par son expéditeur : un seul des deux compte
        const parExpediteur = demande.convois.filter((c) => !c.entrant);
        demande.convois = demande.convois.filter((c) => {
            if(!c.entrant) return true;
            const double = parExpediteur.findIndex((p) => DemandeConvoi.memeConvoi(p, c));
            if(double >= 0) parExpediteur.splice(double, 1);
            return double < 0;
        });
        // reçu d'après les messages du jeu (sans plafond) : décide de la clôture automatique
        demande.recu = demande.recus.reduce((s, r) => ({n : s.n + r.nourriture, m : s.m + r.materiaux}), {n : 0, m : 0});
        // un convoi annoncé et reçu est confirmé (arrivé) ; un convoi reçu sans annonce (membre sans l'extension) est ajouté
        for(const r of demande.recus){
            const annonce = (r.convoi && demande.convois.find((c) => c.id === r.convoi && !c.recu)) || DemandeConvoi.annonceDe(demande.convois, r);
            if(annonce) Object.assign(annonce, {recu : true, nourriture : r.nourriture, materiaux : r.materiaux, arrivee : Math.min(annonce.arrivee, r.date)});
            else demande.convois.push({id : "r" + r.id, expediteur : r.de, nourriture : r.nourriture, materiaux : r.materiaux, arrivee : r.date, recu : true});
        }
        // les convois reçus passent avant les annonces : une ligne de convoi écrite à la main n'en masque pas un vrai
        demande.convois.sort((a, b) => (b.recu ? 1 : 0) - (a.recu ? 1 : 0));
        // chaque convoi est compté au plus pour ce qui restait à envoyer (dans l'ordre des messages) : une ligne écrite à la
        // main avec des quantités démesurées ne fausse pas le bilan au-delà de la demande
        const reste = {n : demande.nourriture, m : demande.materiaux};
        demande.convois = demande.convois.map((c) => {
            const n = Math.min(c.nourriture, reste.n), m = Math.min(c.materiaux, reste.m);
            reste.n -= n;
            reste.m -= m;
            return {...c, nourriture : n, materiaux : m, reel : {n : c.nourriture, m : c.materiaux}};
        }).filter((c) => c.reel.n || c.reel.m);
        if(sujet.ferme) demande.close = true;
        return demande;
    }
    /**
    * « 24/12 à 14h05 », à l'heure de Paris (celle du jeu) quel que soit le fuseau de l'ordinateur.
    */
    static dateHeure(instant)
    {
        return typeof Chaine !== "undefined" ? Chaine.dateHeureParis(instant) : moment(instant).format("DD/MM à HH[h]mm");
    }
    /**
    * Deux annonces du même convoi : même expéditeur, mêmes quantités annoncées, arrivée à ECART_RECU près.
    */
    static memeConvoi(a, b)
    {
        return String(a.expediteur).toLowerCase() === String(b.expediteur).toLowerCase() && a.annonce.n === b.annonce.n && a.annonce.m === b.annonce.m
            && Math.abs(a.arrivee - b.arrivee) <= DemandeConvoi.ECART_RECU;
    }
    /**
    * Chargement réel d'un convoi, même s'il dépasse la demande (nourriture et materiaux, eux, s'arrêtent à la demande :
    * ils ne servent qu'à calculer ce qui reste à envoyer).
    */
    static reel(convoi)
    {
        return convoi.reel || {n : convoi.nourriture, m : convoi.materiaux};
    }
    /**
    * Convoi annoncé (pas encore confirmé) qui correspond à un convoi reçu : même expéditeur, mêmes quantités annoncées,
    * arrivée à ECART_RECU près. Sans cela, un convoi reçu noté avant son annonce (ou sans le lien) compterait deux fois.
    */
    static annonceDe(convois, recu)
    {
        const egal = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
        return convois.find((c) => !c.recu && c.annonce && egal(c.expediteur, recu.de) && c.annonce.n === recu.nourriture
            && c.annonce.m === recu.materiaux && Math.abs(c.arrivee - recu.date) <= DemandeConvoi.ECART_RECU) || null;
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
    * Livré et en route, chargements réels (à afficher).
    *
    * @return {Object} {livre : {n, m}, route : {n, m}}
    */
    bilanReel(maintenant = Date.now())
    {
        const livre = {n : 0, m : 0}, route = {n : 0, m : 0};
        for(const c of this.convois){
            const cible = c.arrivee <= maintenant ? livre : route, reel = DemandeConvoi.reel(c);
            cible.n += reel.n;
            cible.m += reel.m;
        }
        return {livre, route};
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
    * Demande de part faite un jour passé (heure de Paris) : à minuit, la part de la veille n'est plus attendue. Le
    * demandeur la clôt (reste abandonné) et peut demander la part du jour ; les autres membres ne la servent plus. Date
    * illisible : la demande est gardée.
    */
    estExpiree(maintenant = Date.now())
    {
        if(!this.part || !this.date || typeof ForumConvois === "undefined" || typeof Chaine === "undefined") return false;
        const jour = ForumConvois.jourForum(this.date, maintenant);
        return !!jour && jour < Chaine.jour(maintenant);
    }
    /**
    * Vrai quand les messages du jeu montrent tout reçu : la demande peut être close sans que le demandeur clique.
    */
    estRecue()
    {
        return (this.nourriture > 0 || this.materiaux > 0) && this.recu.n >= this.nourriture && this.recu.m >= this.materiaux;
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
// écart toléré entre l'arrivée annoncée d'un convoi et l'heure du message du jeu qui le confirme (ms ; message à la minute)
DemandeConvoi.ECART_RECU = 3 * 60 * 1000;
// arrivée minimale d'un convoi (secondes depuis 1970 : 1er janvier 2020)
DemandeConvoi.ARRIVEE_MIN = 1577836800;
// durée maximale plausible d'un convoi (ms)
DemandeConvoi.DUREE_MAX_CONVOI = 15 * 24 * 3600 * 1000;
DemandeConvoi.OUVERTE = "[Ouverte]";
DemandeConvoi.CLOSE = "[Close]";

/*
 * modele/DemandeConvoi.js
 * Messages des convois sur le forum de l'alliance, et relecture des demandes de convoi des versions précédentes.
 **********************************************************************/

/**
* Un message a une partie lisible par les joueurs et une dernière ligne pour l'extension : « ALZ1;type;cle=valeur;… ».
* L'auteur d'un message est celui que le forum affiche : une ligne d'un autre auteur que celui attendu est ignorée.
*
* Journal des livraisons (ForumConvois.livraisons) : l (convoi : i id, j destinataire, m bois, n pommes, a arrivée en ms, d
* expéditeur quand c'est le destinataire qui écrit, v 2 si a est la vraie arrivée, voir arriveeReelle) et x (convoi retiré : i id, d auteur du message retiré).
*
* Les versions précédentes écrivaient des demandes : un objet de cette classe en est une, relue (depuisSujet) pour les
* convois envoyés pour elle. Lignes d (demande), c (convoi, par l'expéditeur), e (convoi en route, par le demandeur), r (convoi
* reçu, par le demandeur), x (annulation) et f (clôture) ; arrivées en secondes depuis 1970.
*
* @class DemandeConvoi
* @constructor
* @param {Object} parametres {sujet, demandeur, nourriture, materiaux}
*/
class DemandeConvoi
{
    constructor(parametres = {})
    {
        this.sujet = parametres.sujet || null;
        this.demandeur = parametres.demandeur || "";
        this.nourriture = Math.max(0, Math.floor(parametres.nourriture || 0));
        this.materiaux = Math.max(0, Math.floor(parametres.materiaux || 0));
        // texte du premier message, renvoyé tel quel quand le titre change
        this.texte = parametres.texte || "";
        this.close = false;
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
    * Phrase d'un convoi, avec la mise en forme et les icônes du forum : « Bob > Alice : 2 000 (bois), arrivé le 28/12 à 19h27. »
    * (joueurs en rouge, quantités en vert ; codes « { food} » et « { wood} » de l'éditeur du forum).
    *
    * @param {Boolean} recu convoi reçu (« arrivé »), sinon arrivée prévue (« arrivée »)
    */
    static phraseConvoi({donneur, destinataire, bois, nourriture = 0, arrivee, recu = false})
    {
        const quantite = (n, icone) => `[b][color=#09750c]${numeral(n).format()}[/color][/b]  { ${icone}} `, [jour, heure] = DemandeConvoi.dateHeure(arrivee).split(" à "),
            parts = [nourriture ? quantite(nourriture, "food") : "", bois ? quantite(bois, "wood") : ""].filter(Boolean);
        return `[b][color=#c5130f]${DemandeConvoi.nettoyer(donneur)} > ${DemandeConvoi.nettoyer(destinataire)}[/color][/b] : ${parts.join("et ")}, ${recu ? "arrivé" : "arrivée"} le [b]${jour}[/b] à [b]${heure}[/b].`;
    }
    /**
    * Message de l'expéditeur d'un convoi, dans le journal de la semaine de son arrivée.
    *
    * @param {Object} convoi {id, materiaux, nourriture, arrivee (ms)}
    * @param {String} pseudo destinataire
    * @param {String} donneur expéditeur, auteur du message
    */
    static messageLivraison({id, materiaux, nourriture = 0, arrivee}, pseudo, donneur = monProfil.pseudo)
    {
        return DemandeConvoi.phraseConvoi({donneur, destinataire : pseudo, bois : materiaux, nourriture, arrivee}) + "\n"
            + DemandeConvoi.ligne("l", {i : id, j : DemandeConvoi.encoderPseudo(pseudo), m : materiaux, a : Math.round(arrivee), n : nourriture || "", v : 2});
    }
    /**
    * Arrivée réelle d'un convoi noté par son expéditeur. Les premières versions la notaient à mi-chemin entre l'envoi et
    * l'arrivée ; leurs lignes n'ont pas de champ v, et leur id est l'heure de l'envoi (ms, en base 36, parfois suivie d'un rang).
    *
    * @param {Object} champs champs de la ligne (i, v)
    * @param {Number} notee arrivée notée, ms
    * @return {Number} ms
    */
    static arriveeReelle({i, v}, notee)
    {
        const envoi = !v && /^[m-p][0-9a-z]{7}\d?$/.test(i || "") ? parseInt(i.slice(0, 8), 36) : 0;
        return envoi && notee > envoi && notee - envoi < DemandeConvoi.DUREE_MAX_CONVOI / 2 ? 2 * notee - envoi : notee;
    }
    /**
    * Message du destinataire d'un convoi que son expéditeur (sans l'extension) n'a pas noté : en route d'après la page
    * Commerce du jeu, ou reçu d'après ses messages. La ligne nomme l'expéditeur (d).
    *
    * @param {Object} convoi {id, donneur, destinataire, bois, nourriture, arrivee (ms), recu}
    */
    static messageReleve({id, donneur, destinataire, bois, nourriture = 0, arrivee, recu = false})
    {
        return DemandeConvoi.phraseConvoi({donneur, destinataire, bois, nourriture, arrivee, recu}) + "\n"
            + DemandeConvoi.ligne("l", {i : id, j : DemandeConvoi.encoderPseudo(destinataire), m : bois, a : Math.round(arrivee), n : nourriture || "", d : DemandeConvoi.encoderPseudo(donneur)});
    }
    /**
    * Message qui retire un convoi noté (annulé dans le jeu, ou quantité différente de celle reçue).
    *
    * @param {String} auteur auteur du message retiré, quand c'est le destinataire qui le retire
    */
    static messageAnnulation(id, auteur = "")
    {
        return (auteur ? `Convoi de ${DemandeConvoi.nettoyer(auteur)} retiré : annulé, ou reçu avec une autre quantité.\n` : "Convoi annulé.\n")
            + DemandeConvoi.ligne("x", {i : id, d : auteur ? DemandeConvoi.encoderPseudo(auteur) : ""});
    }
    /**
    * Message d'un joueur dans le sujet « STOCKAGE » : capacité et place libre de ses deux entrepôts sur une ligne, avec les icônes du jeu
    * (codes « { wood} » et « { food} » de l'éditeur du forum) : capacité en bleu, place libre en vert, date et heure en gras,
    * version de l'extension.
    *
    * @param {Object} bois {libre, capacite}
    * @param {Object|null} nourriture {libre, capacite}, null si inconnue
    */
    static messageStockage(bois, nourriture, instant = Date.now())
    {
        const gras = (n, couleur) => `[b][color=${couleur}]${numeral(Math.floor(n)).format()}[/color][/b]`,
            detail = (e) => e ? `${gras(e.capacite, "#000099")} [${gras(e.libre, "#09750c")} libre]` : "inconnu", entier = (e, cle) => e ? Math.floor(e[cle]) : "";
        return ` { wood} : ${detail(bois)}  { food} : ${detail(nourriture)}\nMis à jour le ${Chaine.dateHeureParis(instant).split(" à ").map((t) => `[b]${t}[/b]`).join(" à ")} (version ${chrome.runtime.getManifest().version})\n`
            + DemandeConvoi.ligne("s", {m : entier(bois, "libre"), c : entier(bois, "capacite"), n : entier(nourriture, "libre"), k : entier(nourriture, "capacite"), a : instant});
    }
    /**
    * Premier message du sujet « STOCKAGE » : il présente le sujet aux membres, sans ligne pour l'extension (le stockage
    * de chaque joueur est dans une réponse).
    */
    static presentationStockage()
    {
        return "[b]Sujet tenu par l'extension Allianzzz[/b]\n\n"
            + "Chaque joueur qui utilise l'extension a ici un message, mis à jour automatiquement : la capacité et la place libre de ses entrepôts de bois et de nourriture.\n"
            + "Ces chiffres servent à calculer ce qu'il reste à livrer à chacun, pour ne pas envoyer plus de bois qu'un entrepôt ne peut en recevoir.\n\n"
            + "Merci de ne pas répondre dans ce sujet et de ne pas modifier ces messages à la main.\n"
            + "Mode d'emploi : [url=https://allianzzz.fr/convois]https://allianzzz.fr/convois[/url]";
    }
    /**
    * @return {Object|null} {libre, capacite (bois), nourriture : {libre, capacite} ou null, date (ms), version de l'extension ("" si absente)}
    */
    static lireStockage(texte)
    {
        const l = DemandeConvoi.lireLigne(texte), nb = (cle) => /^\d+$/.test(l.champs[cle] || "") ? Number(l.champs[cle]) : null;
        if(!l || l.type !== "s" || nb("m") === null || !nb("c") || !nb("a")) return null;
        return {libre : nb("m"), capacite : nb("c"), nourriture : nb("n") !== null && nb("k") ? {libre : nb("n"), capacite : nb("k")} : null, date : nb("a"),
            version : (String(texte).match(/\(version (\d+(?:\.\d+){0,3})\)/) || [])[1] || ""};
    }
    /**
    * Clôture d'une demande faite avec une version précédente.
    */
    static messageCloture()
    {
        return "Demande close : Allianzzz ne passe plus par des demandes, les convois sont notés dans le journal des livraisons de la semaine.\n" + DemandeConvoi.ligne("f");
    }
    /**
    * Pseudo sans ligne pour l'extension (elle passerait pour celle du message).
    */
    static nettoyer(texte)
    {
        let t = String(texte || ""), avant;
        // répété : « ALALZ1;Z1; » redonnerait « ALZ1; » après un seul passage
        do{ avant = t; t = t.replace(/ALZ\d*;/gi, ""); }while(t !== avant);
        return t.trim().slice(0, 300);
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
            entier = (v) => Math.max(0, parseInt(v) || 0);
        if(!messages.length) return null;
        const premiere = DemandeConvoi.lireLigne(messages[0].texte);
        if(!premiere || premiere.type !== "d") return null;
        const demande = new DemandeConvoi({sujet : sujet.id, demandeur : messages[0].auteur, nourriture : entier(premiere.champs.n),
            materiaux : entier(premiere.champs.m), texte : messages[0].texte});
        // date de la demande, telle que le forum l'affiche (« 07 déc. à 16h33 »)
        demande.date = messages[0].date || "";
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
                demande.convois.push({id : champs.i, expediteur : message.auteur, nourriture : entier(champs.n), materiaux : entier(champs.m), arrivee : DemandeConvoi.arriveeReelle(champs, entier(champs.a) * 1000),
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
}
DemandeConvoi.MARQUE = "ALZ1";
// écart toléré entre l'arrivée annoncée d'un convoi et l'heure du message du jeu qui le confirme (ms ; message à la minute)
DemandeConvoi.ECART_RECU = 3 * 60 * 1000;
// présentation du message de stockage : à augmenter quand elle change, pour que chacun réécrive le sien
DemandeConvoi.FORME_STOCKAGE = 2;
// arrivée minimale d'un convoi (secondes depuis 1970 : 1er janvier 2020)
DemandeConvoi.ARRIVEE_MIN = 1577836800;
// durée maximale plausible d'un convoi (ms)
DemandeConvoi.DUREE_MAX_CONVOI = 15 * 24 * 3600 * 1000;
DemandeConvoi.OUVERTE = "[Ouverte]";
DemandeConvoi.CLOSE = "[Close]";

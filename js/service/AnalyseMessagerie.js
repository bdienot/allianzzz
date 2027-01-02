/*
 * service/AnalyseMessagerie.js
 * Lecture de la messagerie du jeu : rapports de combat, de chasse et de rébellion convertis en entrées d'historique TDC.
 * Issu du découpage de service/Historique.js
 **********************************************************************/

/**
 * Lit les conversations « Combats » et « Chasses » de la messagerie et en extrait les entrées d'historique TDC
 * (une entrée par sous-message, clé : id du sous-message). Les entrées sont allégées par Historique.alleger.
 *
 * @class AnalyseMessagerie
 */
class AnalyseMessagerie
{
    /**
     * @param {Progression} progression - Avancement des lectures (facultatif)
     */
    constructor(progression = null, surConversation = null)
    {
        this._progression = progression;
        /**
         * Appelée après chaque conversation lue, avec ses entrées : résout vrai une fois celles-ci enregistrées
         * (la conversation est alors retenue comme lue, même si la page est quittée avant la fin de l'analyse)
         */
        this._surConversation = surConversation;
        // clés des entrées déjà enregistrées par surConversation
        this._enregistrees = new Set();
        /**
         * Entrées extraites (clé : id du sous-message)
         */
        this._entrees = {};
        /**
         * Conversations lues par la dernière analyse (id -> signature), retenues par enregistrerConversations
         */
        this._vues = null;
        this._relecture = false;
    }

    /**
     * Analyse la messagerie pour récupérer les données TDC
     * (une analyse au plus toutes les 15 minutes, sauf si forcer)
     *
     * @method analyserMessagerie
     * @param {Boolean} forcer - Analyser même si la dernière analyse est récente
     * @return {Promise<Object>} Promise résolue avec les entrées extraites, rejetée si la messagerie est illisible
     */
    async analyserMessagerie(forcer = false)
    {
        this._entrees = {};
        const derniereAnalyse = parseInt(localStorage.getItem(STOCKAGE.HISTORIQUE_ANALYSE)) || 0;
        if (!forcer && Date.now() - derniereAnalyse < AnalyseMessagerie.DELAI_ANALYSE) {
            return this._entrees;
        }
        // analyse réservée pour quelques secondes, à nouveau à chaque conversation lue : un autre onglet n'analyse pas en
        // même temps, et une lecture interrompue (page quittée) reprend dès la page suivante au lieu d'attendre 15 minutes
        AnalyseMessagerie.reserver();

        // sur messagerie.php, la liste affichée est celle que renverrait la requête : on l'analyse directement
        // (copie dont on retire les ajouts de l'extension, pour garder les mêmes signatures de lignes)
        const listeCourante = location.pathname === "/messagerie.php" ? $("#table_liste_conversations") : $();
        try {
            let $liste;
            if (forcer && listeCourante.length) {
                $liste = Dom.parseHtml(listeCourante.prop("outerHTML"));
                $liste.find("[id^='o_'], [class^='o_'], [class*=' o_'], .info_supp").remove();
            } else {
                this._progression?.prevoir(1, "Liste des messages");
                $liste = Dom.parseHtml(await AnalyseMessagerie._requete({url: `${location.origin}/messagerie.php`, type: 'GET', dataType: 'html'}));
                this._progression?.avancer();
            }
            await this._analyserListe($liste);
            // lecture allée au bout : prochaine analyse après le délai normal (reessayerBientot peut l'avancer ensuite)
            localStorage.setItem(STOCKAGE.HISTORIQUE_ANALYSE, Date.now());
        } catch (erreur) {
            console.warn("Allianzzz : erreur lors de l'analyse de la messagerie :", erreur);
            AnalyseMessagerie.reessayerBientot();
            throw erreur;
        }
        return this._entrees;
    }

    /**
     * Réserve l'analyse à cette page pour DUREE_RESERVE.
     *
     * @static
     * @method reserver
     */
    static reserver()
    {
        localStorage.setItem(STOCKAGE.HISTORIQUE_ANALYSE, Date.now() - AnalyseMessagerie.DELAI_ANALYSE + AnalyseMessagerie.DUREE_RESERVE);
    }

    /**
     * Analyse échouée (réseau, page inattendue, historique non enregistré) : nouvel essai dans quelques minutes
     * plutôt qu'au bout du délai normal.
     *
     * @static
     * @method reessayerBientot
     */
    static reessayerBientot()
    {
        localStorage.setItem(STOCKAGE.HISTORIQUE_ANALYSE, Date.now() - AnalyseMessagerie.DELAI_ANALYSE + AnalyseMessagerie.DELAI_NOUVEL_ESSAI);
    }

    /**
     * Compteurs de non lus de l'en-tête du jeu (messages, rapports de combat, rapports de chasse), comparés à ceux de
     * la page précédente. Un compteur qui monte avance les lectures, sans requête ici : des rapports avancent
     * l'analyse de la messagerie, un message fait relire les convois reçus à leur prochaine lecture.
     * Les délais habituels restent le filet de sécurité (message ouvert par le joueur avant d'être lu ici).
     *
     * @static
     * @method suivreNonLus
     * @return {Object|null} {rapports, messages} : ce qui a monté ; null si la page n'a pas les compteurs
     */
    static suivreNonLus(maintenant = Date.now())
    {
        const lire = (id) => {
            const e = document.getElementById(id);
            return e ? parseInt(e.textContent.replace(/\D/g, ""), 10) || 0 : null;
        };
        const actuels = {messages: lire("NonLuMess"), combats: lire("NonLuRapComb"), chasses: lire("NonLuRapChass")};
        if (Object.values(actuels).some((n) => n === null)) return null;
        const avant = Donnees.lireStockage(AnalyseMessagerie.CLE_NON_LUS, null);
        Donnees.ecrireStockage(AnalyseMessagerie.CLE_NON_LUS, actuels);
        // première page vue : rien à comparer
        if (!avant) return {rapports: false, messages: false};
        const monte = {rapports: actuels.combats > (avant.combats || 0) || actuels.chasses > (avant.chasses || 0), messages: actuels.messages > (avant.messages || 0)};
        if (monte.rapports) {
            // sauf si une analyse est en cours ailleurs (réservation de DUREE_RESERVE) : elle lira ces rapports
            const reste = (parseInt(localStorage.getItem(STOCKAGE.HISTORIQUE_ANALYSE)) || 0) + AnalyseMessagerie.DELAI_ANALYSE - maintenant;
            if (reste > AnalyseMessagerie.DUREE_RESERVE) localStorage.setItem(STOCKAGE.HISTORIQUE_ANALYSE, maintenant - AnalyseMessagerie.DELAI_ANALYSE);
        }
        if (monte.messages) {
            const garde = Donnees.lireStockage(ConvoisRecus.CLE, null);
            if (garde && garde.lu) Donnees.ecrireStockage(ConvoisRecus.CLE, {...garde, lu: 0});
        }
        return monte;
    }

    /**
     * Retient les conversations lues par la dernière analyse, pour ne pas les relire : à appeler seulement une fois
     * leurs entrées enregistrées (Historique), sans quoi elles seraient perdues.
     *
     * @method enregistrerConversations
     */
    enregistrerConversations()
    {
        if (!this._vues) return;
        Donnees.ecrireStockage(STOCKAGE.HISTORIQUE_CONVERSATIONS, this._vues);
        if (this._relecture) localStorage.setItem(AnalyseMessagerie.CLE_RELECTURE_ARMEE, Date.now());
        this._vues = null;
    }

    /**
     * Relit les conversations nouvelles ou modifiées de la liste (3 requêtes à la fois au plus), et garde les
     * signatures des conversations lues pour enregistrerConversations. Lève une erreur si la page n'a pas de liste.
     *
     * @private
     * @method _analyserListe
     * @param {jQuery} $page - Page (ou copie) contenant #table_liste_conversations
     */
    async _analyserListe($page)
    {
        // conversations déjà analysées : id -> signature de la ligne (objet, date, nombre de messages...) ;
        // toutes sont relues une fois pour le journal de l'armée (pertes lues dans les rapports)
        // page sans liste (session expirée, maintenance, erreur) : rien n'est lu ni oublié
        if (!$page.find("#table_liste_conversations").length) {
            throw new Error("liste des conversations absente de la page reçue");
        }
        const relecture = !localStorage.getItem(AnalyseMessagerie.CLE_RELECTURE_ARMEE),
            connues = relecture ? {} : Donnees.lireStockage(STOCKAGE.HISTORIQUE_CONVERSATIONS, {});
        // relecture complète : les conversations connues sont oubliées d'abord, puis retenues une à une ; interrompue
        // (page quittée), elle reprend où elle s'était arrêtée
        if (relecture && this._surConversation) {
            Donnees.ecrireStockage(STOCKAGE.HISTORIQUE_CONVERSATIONS, {});
            localStorage.setItem(AnalyseMessagerie.CLE_RELECTURE_ARMEE, Date.now());
        }
        const vues = {};
        const aTraiter = [];

        // Récupérer tous les types de messages qui pourraient contenir des événements TDC
        $page.find('#table_liste_conversations tr[data-type="Combats"], #table_liste_conversations tr[data-type="Chasses"]').find('.td_objet').each((idx, ligne) => {
            const idConversation = ($(ligne).parent().attr('id') || "").replace("conversation_", "");
            if (!idConversation) return;
            // on ne relit que les conversations nouvelles ou modifiées depuis la dernière analyse
            const signature = Texte.empreinte($(ligne).parent().text().replace(/\s+/g, " ").trim());
            vues[idConversation] = signature;
            if (connues[idConversation] === signature) return;
            aTraiter.push({ msgId: 'id_' + idConversation, idConversation: idConversation, cible: AnalyseMessagerie.cibleRebellion($(ligne).find("a").text()) });
        });

        this._progression?.prevoir(aTraiter.length, "Rapports de combat et de chasse");
        const resultats = await Dom.executerParLots(aTraiter.map((t) => () => this.recupererDetailMessage(t.msgId, t.cible).then((lu) => this._retenir(t, vues[t.idConversation], lu)).finally(() => this._progression?.avancer())), 3);
        // une conversation dont la lecture a échoué sera retentée à la prochaine analyse
        aTraiter.forEach((t, i) => { if (resultats[i] === false) delete vues[t.idConversation]; });
        // retenues par enregistrerConversations, une fois les entrées enregistrées
        this._vues = vues;
        this._relecture = relecture;
    }

    /**
     * Conversation lue : ses entrées sont enregistrées tout de suite (surConversation), puis elle est retenue comme lue.
     *
     * @private
     * @return {Promise} le résultat de la lecture, inchangé
     */
    async _retenir(tache, signature, lu)
    {
        if (lu === false || !this._surConversation) return lu;
        try {
            // toutes les entrées lues et pas encore enregistrées : celles de cette conversation en font partie
            const attente = Object.fromEntries(Object.entries(this._entrees).filter(([cle]) => !this._enregistrees.has(cle)));
            if ((await this._surConversation(attente)) === true) {
                Object.keys(attente).forEach((cle) => this._enregistrees.add(cle));
                Donnees.ecrireStockage(STOCKAGE.HISTORIQUE_CONVERSATIONS, {...Donnees.lireStockage(STOCKAGE.HISTORIQUE_CONVERSATIONS, {}), [tache.idConversation]: signature});
            }
        } catch (erreur) {
            console.warn("Allianzzz : rapports de la conversation", tache.msgId, "non enregistrés pour l'instant :", erreur);
        }
        return lu;
    }

    /**
     * Récupère le détail d'une conversation et ajoute ses entrées
     *
     * @method recupererDetailMessage
     * @param {String} msgId - ID de la conversation (id_XXX)
     * @param {String} cibleRebellion - Cible de la rébellion (si applicable)
     * @return {Promise} résolue avec false si la conversation n'a pas pu être lue ou ses rapports d'armée enregistrés (à relire), undefined sinon
     */
    async recupererDetailMessage(msgId, cibleRebellion = null)
    {
        let page;
        AnalyseMessagerie.reserver();
        try {
            page = await AnalyseMessagerie._requete({
                url: `${location.origin}/messagerie.php`,
                type: 'POST',
                data: {
                    traitement: 'afficher',
                    conversation: msgId.replace('id_', '')
                },
                dataType: 'html'
            });
        } catch (erreur) {
            console.warn("Allianzzz : erreur AJAX pour le message", msgId, ":", erreur);
            // false : la conversation sera relue à la prochaine analyse
            return false;
        }
        // page sans aucun message (session expirée, maintenance, erreur) : la conversation n'a pas été lue
        if (!Dom.parseHtml(page).find('tr[id^="message_"]').length) {
            console.warn("Allianzzz : conversation", msgId, "illisible (page reçue sans message), relue à la prochaine analyse");
            return false;
        }
        try {
            // l'ID du sous-message sert de clé (il n'est pas recopié dans l'entrée)
            // sans ID, la position dans la conversation : deux détails ne s'écrasent pas, et une relecture retombe sur la même clé
            AnalyseMessagerie.fusionnerButins(this.analyserDetailMessage(page, cibleRebellion)).forEach((detail, i) => {
                const { messageId, ...entree } = detail;
                this._entrees[messageId || `${msgId}_detail_${i}`] = entree;
            });
        } catch (erreur) {
            console.warn("Allianzzz : erreur lors de l'analyse du détail :", erreur);
        }
        // pertes de l'armée : journal des sorties (StockageArmee) ; sans enregistrement, la conversation sera relue
        try {
            const rapports = AnalyseMessagerie.rapportsArmee(Dom.parseHtml(page));
            if (rapports.length && typeof StockageArmee !== "undefined" && (await StockageArmee.ajouterRapports(rapports)) === false) return false;
        } catch (erreur) {
            console.warn("Allianzzz : pertes de l'armée non lues", erreur);
            return false;
        }
    }

    /**
     * Analyse le contenu détaillé d'une conversation
     *
     * @method analyserDetailMessage
     * @param {String} pageHtml - HTML de la page de détail
     * @param {String} cibleRebellion - Cible de la rébellion (si applicable)
     * @return {Array} tableau des détails extraits (avec messageId et date)
     */
    analyserDetailMessage(pageHtml, cibleRebellion = null)
    {
        const details = [];
        // document inerte : aucune image ni script du message chargé
        const $page = Dom.parseHtml(pageHtml);

        // Sous-messages avec leur ID unique (format: message_XXXXX)
        $page.find('tr[id^="message_"]').each((i, element) => {
            const $tr = $(element);
            // Date du sous-message ; sans date lisible, l'entrée fausserait la chronologie : on l'ignore
            const date = AnalyseMessagerie.dateSousMessage($tr);
            if (!date || !$tr.find('td.message').text().trim()) {
                return;
            }
            const detail = this.extraireDetailMessage($tr, cibleRebellion);
            if (detail) {
                // ID du sous-message : clé unique de l'entrée
                detail.messageId = $tr.attr('id');
                detail.date = date;
                details.push(detail);
            }
        });

        return details;
    }

    /**
     * Extrait les détails d'un sous-message.
     * Le rapport d'attaque est lu d'abord, PUIS le premier extracteur de EXTRACTEURS qui reconnaît le texte
     * (volontairement pas exclusif : la suite peut reclasser un rapport d'attaque, voir EXTRACTEUR_ATTAQUE).
     * Seuls les champs renseignés sont écrits : un champ absent se lit comme 0 / vide (voir Historique.alleger).
     *
     * @method extraireDetailMessage
     * @param {jQuery} $tr - Élément TR du sous-message
     * @param {String} cibleRebellion - Cible de la rébellion (si applicable)
     * @return {Object} Détail extrait (sans date : posée par analyserDetailMessage), null si type inconnu
     */
    extraireDetailMessage($tr, cibleRebellion = null)
    {
        const detail = { type: "" };
        const message = {
            $tr: $tr,
            html: $tr.find('td.message').html() || "",
            texte: $tr.find('td.message').text().trim(),
            cibleRebellion: cibleRebellion
        };
        const extracteurs = [AnalyseMessagerie.EXTRACTEUR_ATTAQUE];
        const suivant = AnalyseMessagerie.EXTRACTEURS.find((e) => e.reconnait(message.texte));
        if (suivant) {
            extracteurs.push(suivant);
        }
        extracteurs.forEach((e) => {
            if (e.reconnait(message.texte)) {
                detail.type = e.type;
                e.extraire(this, detail, message);
            }
        });
        // Si aucun type reconnu, ne pas créer d'entrée
        return detail.type ? Historique.alleger(detail) : null;
    }

    /**
     * 1. ATTAQUE : résultat, combat, trophées (perdus : valeur négative), cible et lieu
     *
     * @private
     * @method _extraireAttaque
     */
    _extraireAttaque(detail, message)
    {
        const texte = message.texte;
        detail.resultat = texte.includes("Vos troupes ont échoué") ? "échouée" : "réussie";
        this._extraireCombat(texte, detail);
        this._extraireTrophees(texte, detail);
        // Trophées perdus (attaques échouées) : valeur négative
        const matchTropheesPerdus = texte.match(/notre armée a perdu\s+([\d\s]+)\s+trophées? sur le champ de bataille/);
        if (matchTropheesPerdus) {
            detail.trophees = -Texte.analyserNombre(matchTropheesPerdus[1]);
        }
        // Cible et lieu depuis le HTML
        this._extraireCibleLien(message, detail);
        const matchLieu = message.html.match(/Vous attaquez\s+(?:la\s+|le\s+)?([^<]+?)\s+de\s+<a[^>]*>([^<]+)<\/a>/);
        if (matchLieu) {
            detail.lieu = matchLieu[1].trim();
        }
    }

    /**
     * 2. INVASION : résultat, combat, trophées, attaquant et lieu
     *
     * @private
     * @method _extraireInvasion
     */
    _extraireInvasion(detail, message)
    {
        const texte = message.texte;
        detail.resultat = texte.includes("Vous avez gagné") ? "repoussée" : "échouée";
        this._extraireCombat(texte, detail);
        this._extraireTrophees(texte, detail);
        // Attaquant et lieu depuis le HTML
        const matchAttaquant = message.html.match(/<a href="Membre\.php\?Pseudo=([^"]+)">([^<]+)<\/a>\s+attaque votre/);
        if (matchAttaquant) {
            detail.cible = matchAttaquant[2].trim();
        }
        const matchLieu = message.html.match(/attaque votre\s+([^<\s]+(?:\s+[^<\s]+)*)/);
        if (matchLieu) {
            detail.lieu = matchLieu[1].trim();
        }
    }

    /**
     * 3. BUTIN : terrain conquis
     *
     * @private
     * @method _extraireButinTerrain
     */
    _extraireButinTerrain(detail, message)
    {
        const texte = message.texte;
        detail.resultat = "réussi";
        const matchTerrain = texte.match(/Vos fourmis ont conquis\s+([\d\s]+)\s+cm²/);
        if (matchTerrain) {
            detail.qte = Texte.analyserNombre(matchTerrain[1]);
        }
        const matchCible = AnalyseMessagerie.pseudoPhrase(texte, /Ces terres appartenaient à\s+/);
        if (matchCible) {
            detail.cible = matchCible[1].trim();
        }
    }

    /**
     * 3b. BUTIN : ressources pillées (même date/heure que le butin TDC)
     *
     * @private
     * @method _extraireButinPillage
     */
    _extraireButinPillage(detail, message)
    {
        const texte = message.texte, html = message.html;
        detail.resultat = "réussi";
        const matchCible = AnalyseMessagerie.pseudoPhrase(texte, /ressources appartenaient à\s+/i);
        if (matchCible) {
            detail.cible = matchCible[1].trim();
        }
        // Essai texte brut
        const matchNourritureTxt = texte.match(/pillé\s+([\d\s]+)\s+nourriture/i);
        if (matchNourritureTxt) {
            detail.nourriturePillee = Texte.analyserNombre(matchNourritureTxt[1]);
        }
        const matchMateriauxTxt = texte.match(/pillé\s+[\d\s]+\s+nourriture\s+et\s+([\d\s]+)\s+matériaux/i);
        if (matchMateriauxTxt) {
            detail.materiauxPilles = Texte.analyserNombre(matchMateriauxTxt[1]);
        }
        // Fallback HTML (cas avec <img alt="nourriture"/"matériaux">)
        if (!detail.nourriturePillee || !detail.materiauxPilles) {
            const matchNourritureHtml = html.match(/pillé\s*<strong>\s*([\d\s]+)\s*<img[^>]*alt="nourriture"/i);
            if (matchNourritureHtml) {
                detail.nourriturePillee = Texte.analyserNombre(matchNourritureHtml[1]);
            }
            const matchMateriauxHtml = html.match(/et\s*([\d\s]+)\s*<img[^>]*alt="matériaux"/i);
            if (matchMateriauxHtml) {
                detail.materiauxPilles = Texte.analyserNombre(matchMateriauxHtml[1]);
            }
        }
    }

    /**
     * 4. VOL : terrain perdu et attaquant
     *
     * @private
     * @method _extraireVol
     */
    _extraireVol(detail, message)
    {
        detail.resultat = "subi";
        // Cible depuis le HTML (plus fiable)
        this._extraireCibleLien(message, detail);
        const matchTerrain = message.texte.match(/vous a pris\s+([\d\s]+)\s+cm²/);
        if (matchTerrain) {
            detail.qte = Texte.analyserNombre(matchTerrain[1]);
        }
    }

    /**
     * 5. CHASSE réussie : terrain, nourriture rapportée, combat
     *
     * @private
     * @method _extraireChasse
     */
    _extraireChasse(detail, message)
    {
        const texte = message.texte;
        detail.resultat = "réussie";
        detail.lieu = "Terrain de Chasse";
        const matchTerrain = texte.match(/Vos chasseuses ont conquis\s+([\d\s]+)\s+cm²/);
        if (matchTerrain) {
            detail.qte = Texte.analyserNombre(matchTerrain[1]);
        }
        const matchRessources = texte.match(/rapportent\s+([\d\s]+)/);
        if (matchRessources) {
            detail.ressourcesChasse = Texte.analyserNombre(matchRessources[1]);
        }
        this._extraireCombat(texte, detail);
    }

    /**
     * 5b. CHASSE ÉCHOUÉE (pas de terrain gagné)
     *
     * @private
     * @method _extraireChasseEchouee
     */
    _extraireChasseEchouee(detail, message)
    {
        detail.resultat = "échouée";
        detail.lieu = "Terrain de Chasse";
        this._extraireCombat(message.texte, detail, false);
    }

    /**
     * 6. RÉBELLION : durée de tyrannie, pillage, troupes, cible (lue dans l'objet de la conversation)
     *
     * @private
     * @method _extraireRebellion
     */
    _extraireRebellion(detail, message)
    {
        const texte = message.texte;
        detail.resultat = "réussie";
        const matchDuree = texte.match(/depuis\s+(\d+J\s+\d+H\s+\d+m\s+\d+s)/);
        if (matchDuree) {
            detail.dureeTyrannie = matchDuree[1];
        }
        const matchNourriture = texte.match(/pillé\s+([\d\s]+)\s+nourriture/);
        if (matchNourriture) {
            detail.nourriturePillee = Texte.analyserNombre(matchNourriture[1]);
        }
        const matchMateriaux = texte.match(/pillé\s+[\d\s]+\s+nourriture\s+et\s+([\d\s]+)\s+matériaux/);
        if (matchMateriaux) {
            detail.materiauxPilles = Texte.analyserNombre(matchMateriaux[1]);
        }
        this._extraireTroupes(texte, detail);
        // Cible de rébellion passée en paramètre (extraite du message principal)
        if (message.cibleRebellion) {
            detail.cible = message.cibleRebellion;
        }
        detail.lieu = "Loge Impériale";
    }

    /**
     * Cible : premier lien vers un profil de joueur du sous-message
     *
     * @private
     * @method _extraireCibleLien
     */
    _extraireCibleLien(message, detail)
    {
        const $lienCible = message.$tr.find('td.message a[href*="Membre.php?Pseudo="]');
        if ($lienCible.length > 0) {
            detail.cible = $lienCible.text().trim();
        }
    }

    /**
     * Extrait les troupes engagées d'un rapport de combat
     *
     * @private
     * @method _extraireTroupes
     * @param {String} texte - Texte du sous-message
     * @param {Object} detail - Détail complété
     */
    _extraireTroupes(texte, detail)
    {
        const matchAttaque = texte.match(/Troupes en attaque\s*:\s*([^.]+)/);
        if (matchAttaque) {
            detail.troupesAttaque = matchAttaque[1].trim();
        }
        const matchDefense = texte.match(/Troupes en défense\s*:\s*([^.]+)/);
        if (matchDefense) {
            detail.troupesDefense = matchDefense[1].trim();
        }
    }

    /**
     * Extrait d'un rapport de combat : troupes, évolutions (facultatif), fourmis tuées par l'ennemi et ennemis tués
     *
     * @private
     * @method _extraireCombat
     * @param {String} texte - Texte du sous-message
     * @param {Object} detail - Détail complété
     * @param {Boolean} avecEvolutions - Extraire aussi les évolutions
     */
    _extraireCombat(texte, detail, avecEvolutions = true)
    {
        this._extraireTroupes(texte, detail);
        if (avecEvolutions) {
            const matchEvolutions = texte.match(/(\d[\d\s ]*)\s+([^.\d]+?)\s+sont devenue?s?\s+([^.]+)/g);
            if (matchEvolutions) {
                detail.evolutions = matchEvolutions.map(evo => evo.trim());
            }
        }
        // Fourmis tuées par l'ennemi et ennemis tués par nous : un rapport a une ligne par tour de combat, on additionne
        const somme = (regex) => {
            const lus = [...texte.matchAll(regex)];
            return lus.length ? lus.reduce((total, m) => total + (Texte.analyserNombre(m[1]) || 0), 0) : null;
        };
        const fourmisTuees = somme(/et en tue\s+([\d\s]+)/g);
        if (fourmisTuees !== null) detail.fourmisTuees = fourmisTuees;
        const ennemisTues = somme(/et tuez\s+([\d\s]+)\s+ennemies?/g);
        if (ennemisTues !== null) detail.ennemisTues = ennemisTues;
    }

    /**
     * Extrait les trophées volés d'un rapport de combat
     *
     * @private
     * @method _extraireTrophees
     */
    _extraireTrophees(texte, detail)
    {
        const matchTrophees = texte.match(/(\d{1,3}(?:[\s ]\d{3})*)\s+trophées?\s+volés?/);
        if (matchTrophees) {
            detail.trophees = Texte.analyserNombre(matchTrophees[1]);
        }
    }

    /**
     * Requête au jeu sous forme de promesse : résolue avec la page, rejetée avec l'erreur renvoyée par jQuery
     *
     * @private
     * @method _requete
     * @param {Object} options - Options de $.ajax
     * @return {Promise<String>}
     */
    static _requete(options)
    {
        return RequeteJeu.fetch(options);
    }

    /**
     * Date d'un sous-message (« 13/12/26 à 18h11 », heure de Paris) au format ISO avec décalage, null si illisible
     *
     * @method dateSousMessage
     * @param {jQuery} $tr - Élément TR du sous-message
     * @return {String|null}
     */
    static dateSousMessage($tr)
    {
        const m = $tr.find('td.expe span span').text().trim().match(/(\d{1,2})\/(\d{1,2})\/(\d{2})\s+à\s+(\d{1,2})h(\d{2})/);
        if (!m) return null;
        const jour = m[1].padStart(2, '0'), mois = m[2].padStart(2, '0'), annee = '20' + m[3], heure = m[4].padStart(2, '0'), minute = m[5];
        return `${annee}-${mois}-${jour}T${heure}:${minute}:00${AnalyseMessagerie.decalageParis(annee, mois, jour, heure, minute)}`;
    }

    /**
     * Rapports d'une conversation utiles au journal de l'armée : chasses et attaques du joueur (pas les défenses).
     * L'armée envoyée est lue dans « Troupes en attaque », les pertes dans les « … et en tue N » (les unités
     * les plus faibles meurent d'abord, cf. Combat.retirerPertes), l'armée revenue avec l'expérience gagnée.
     *
     * @method rapportsArmee
     * @param {jQuery} $page - Page de la conversation
     * @return {Array} [{rapport (id du sous-message), type ("chasse"|"attaque"), date (ms), unite, pertes, apres,
     *                   terrain (chasse réussie), echec (chasse), cible et lieu (attaque)}]
     */
    static rapportsArmee($page)
    {
        const rapports = [];
        $page.find('tr[id^="message_"]').each((i, element) => {
            const $tr = $(element), texte = $tr.find('td.message').text().trim(), date = AnalyseMessagerie.dateSousMessage($tr),
                chasse = texte.includes("Vos chasseuses"), attaque = texte.includes("Vous attaquez");
            if (!date || (!chasse && !attaque) || !/Troupes en attaque\s*:/.test(texte)) return;
            const avant = new Armee();
            avant.parseArmee(texte.split(/Troupes en attaque\s*:/)[1].split(".")[0]);
            if (!avant.getSommeUnite()) return;
            const survivantes = Combat.retirerPertes(texte, avant, "et en tue"), apres = Combat.ajouterXP(texte, survivantes),
                rapport = {
                    rapport: $tr.attr('id'), type: chasse ? "chasse" : "attaque", date: new Date(date).getTime(),
                    unite: avant.unite.slice(),
                    pertes: avant.unite.map((nb, u) => Math.max(0, Math.round(nb - survivantes.unite[u]))),
                    apres: apres.unite.map((nb) => Math.max(0, Math.round(nb)))
                };
            if (chasse) {
                const terrain = texte.match(/Vos chasseuses ont conquis\s+([\d\s]+)\s+cm²/);
                if (terrain) rapport.terrain = Texte.analyserNombre(terrain[1]);
                else rapport.echec = true;
            } else {
                const cible = $tr.find('td.message a[href*="Membre.php?Pseudo="]').first().text().trim(),
                    lieu = texte.match(/Vous attaquez\s+(?:la\s+|le\s+)?(Terrain de Chasse|fourmilière|Loge Impériale)/i);
                if (cible) rapport.cible = cible;
                if (lieu) rapport.lieu = ["terrain de chasse", "fourmilière", "loge impériale"].indexOf(lieu[1].toLowerCase()) + 1;
            }
            rapports.push(rapport);
        });
        return rapports;
    }

    /**
     * Cible d'une rébellion lue dans l'objet de la conversation (« Rebellion réussie contre X »), null sinon
     *
     * @method cibleRebellion
     * @param {String} objet - Objet de la conversation
     * @return {String|null}
     */
    /**
    * Pseudo écrit après une amorce, jusqu'à la fin de la phrase : un point suivi d'une espace ou de la fin du texte.
    * Un point à l'intérieur du pseudo (« Jo.Bar ») en fait partie.
    *
    * @param {String} texte
    * @param {RegExp} amorce texte qui précède le pseudo
    * @return {Array|null} comme String.match : [texte trouvé, pseudo]
    */
    static pseudoPhrase(texte, amorce)
    {
        return String(texte || "").match(new RegExp(amorce.source + "(\\S+?)(?:\\.(?=\\s|$)|(?=\\s|$))", amorce.flags));
    }
    static cibleRebellion(objet)
    {
        if (objet.includes("Rebellion réussie contre")) {
            const matchCible = AnalyseMessagerie.pseudoPhrase(objet, /Rebellion réussie contre\s+/);
            if (matchCible) {
                return matchCible[1].trim();
            }
        }
        return null;
    }

    /**
     * Fusionne les sous-messages de type Butin d'une même bataille (terrain et ressources pillées : même cible,
     * même date) ; les autres sont gardés individuellement, après les butins.
     *
     * @method fusionnerButins
     * @param {Array} details - Détails extraits (analyserDetailMessage)
     * @return {Array} détails fusionnés
     */
    static fusionnerButins(details)
    {
        const groupesButin = {};
        const messagesIndividuels = [];
        details.forEach(detail => {
            if (detail.type !== "Butin") {
                messagesIndividuels.push(detail);
                return;
            }
            const cle = `${detail.cible || ''}__${detail.date || ''}`;
            const g = groupesButin[cle];
            if (!g) {
                groupesButin[cle] = { ...detail };
                return;
            }
            // Additionner le terrain et les ressources pillées, conserver les autres champs si manquants
            if (detail.qte) g.qte = (g.qte || 0) + detail.qte;
            if (detail.nourriturePillee) g.nourriturePillee = (g.nourriturePillee || 0) + detail.nourriturePillee;
            if (detail.materiauxPilles) g.materiauxPilles = (g.materiauxPilles || 0) + detail.materiauxPilles;
            ['troupesAttaque', 'troupesDefense', 'lieu', 'trophees', 'fourmisTuees', 'ennemisTues', 'evolutions'].forEach(k => {
                if (detail[k] && !g[k]) g[k] = detail[k];
            });
        });
        return [...Object.values(groupesButin), ...messagesIndividuels];
    }
}
/**
* Délai minimal entre deux analyses de la messagerie (15 minutes).
*/
AnalyseMessagerie.DELAI_ANALYSE = 15 * 60 * 1000;
// compteurs de non lus vus à la page précédente
AnalyseMessagerie.CLE_NON_LUS = "allianzzz_nonLus";
// après une analyse échouée : nouvel essai au bout de 5 minutes
AnalyseMessagerie.DELAI_NOUVEL_ESSAI = 5 * 60 * 1000;
// durée pendant laquelle une analyse en cours empêche les autres pages d'en lancer une (renouvelée à chaque conversation)
AnalyseMessagerie.DUREE_RESERVE = 20 * 1000;
/**
* Marque (localStorage, un par serveur) de la relecture unique de toutes les conversations pour le journal de l'armée
* (« 2 » : relecture refaite, la première a pu être marquée faite alors que l'enregistrement du journal avait échoué).
*/
AnalyseMessagerie.CLE_RELECTURE_ARMEE = "allianzzz_armee_rapportsRelus2";
/**
* Rapport d'attaque : toujours lu en premier, et volontairement hors de la chaîne EXTRACTEURS (pas de « else »).
* La suite peut reclasser un rapport d'attaque en gardant ce qui a déjà été lu :
*  - attaque croisée (« Vous attaquez … pendant que X attaque votre fourmilière ») : Invasion ;
*  - attaque qui contient aussi la conquête (« Vos fourmis ont conquis … ») : Butin, pour garder le terrain gagné.
*/
AnalyseMessagerie.EXTRACTEUR_ATTAQUE = {
    type: "Attaque",
    reconnait: (texte) => texte.includes("Vous attaquez"),
    extraire: (analyse, detail, message) => analyse._extraireAttaque(detail, message)
};
/**
* Chaîne des autres types de sous-messages : seul le premier qui reconnaît le texte est appliqué (dans cet ordre).
*/
AnalyseMessagerie.EXTRACTEURS = [
    {
        type: "Invasion",
        reconnait: (texte) => texte.includes("attaque votre"),
        extraire: (analyse, detail, message) => analyse._extraireInvasion(detail, message)
    },
    {
        type: "Butin",
        reconnait: (texte) => texte.includes("Vos fourmis ont conquis") && texte.includes("lors de leur dernière bataille"),
        extraire: (analyse, detail, message) => analyse._extraireButinTerrain(detail, message)
    },
    {
        type: "Butin",
        reconnait: (texte) => texte.includes("Vos fourmis ont pillé"),
        extraire: (analyse, detail, message) => analyse._extraireButinPillage(detail, message)
    },
    {
        type: "Vol",
        reconnait: (texte) => texte.includes("vous a pris") && texte.includes("lors de sa dernière attaque"),
        extraire: (analyse, detail, message) => analyse._extraireVol(detail, message)
    },
    {
        type: "Chasse",
        reconnait: (texte) => texte.includes("Vos chasseuses ont conquis"),
        extraire: (analyse, detail, message) => analyse._extraireChasse(detail, message)
    },
    {
        type: "Chasse",
        reconnait: (texte) => texte.includes("Vos chasseuses sont mortes, l'expédition a échoué"),
        extraire: (analyse, detail, message) => analyse._extraireChasseEchouee(detail, message)
    },
    {
        type: "Rébellion",
        reconnait: (texte) => texte.includes("À présent, votre fourmilière est libre"),
        extraire: (analyse, detail, message) => analyse._extraireRebellion(detail, message)
    }
];
/**
* Décalage horaire de Paris ("+01:00" ou "+02:00") à une date/heure locale donnée (heure d'été comprise).
* Le décalage est d'abord lu à l'instant « heure de Paris prise comme UTC », qui tombe 1 à 2 h après l'instant réel :
* pendant l'heure qui précède un changement d'heure, ce premier décalage est celui d'après le changement. Il est donc
* relu à l'instant corrigé (second passage). Heure ambiguë du retour à l'heure d'hiver (de 2 h à 3 h) : heure d'hiver.
*/
AnalyseMessagerie.decalageParis = function(annee, mois, jour, heure, minute)
{
    try{
        const format = new Intl.DateTimeFormat("en-US", {timeZone : "Europe/Paris", hourCycle : "h23", year : "numeric", month : "2-digit", day : "2-digit", hour : "2-digit", minute : "2-digit"});
        // décalage de Paris (minutes) à un instant donné
        const decalage = (instant) => {
            const parties = format.formatToParts(new Date(instant)), v = (type) => +parties.find((p) => p.type === type).value;
            return Math.round((Date.UTC(v("year"), v("month") - 1, v("day"), v("hour"), v("minute")) - instant) / 60000);
        };
        const murale = Date.UTC(+annee, +mois - 1, +jour, +heure, +minute), premier = decalage(murale),
            minutes = decalage(murale - premier * 60000);
        const abs = Math.abs(minutes);
        return (minutes < 0 ? "-" : "+") + String(Math.floor(abs / 60)).padStart(2, "0") + ":" + String(abs % 60).padStart(2, "0");
    }catch(e){
        return "+01:00";
    }
};

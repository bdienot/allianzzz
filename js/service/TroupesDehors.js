/*
 * service/TroupesDehors.js
 * Adapté d'un code de GuiEpi (GPL-3.0).
 **********************************************************************/

/**
* Champ « uniteN » des formulaires du jeu (chasse, attaque, déplacement d'unités) -> indice d'Armee.unite.
* Le jeu numérote ses unités dans son propre ordre, pas celui de NOM_UNITE : unite7 est l'Artilleuse (indice 7),
* unite14 la Concierge d'élite (indice 6)... Seule table de correspondance de l'extension.
*/
const CHAMP_UNITE_ARMEE = {1 : 0, 2 : 1, 3 : 2, 4 : 3, 5 : 4, 6 : 5, 7 : 7, 8 : 8, 9 : 9, 10 : 10, 11 : 12, 12 : 13, 13 : 11, 14 : 6};

/**
* Registre des troupes parties en chasse ou en attaque, pour compter toute l'armée du joueur
* alors qu'Armee.php ne montre que la garnison.
*
* Le jeu ne donne la composition que des attaques (texte de leur ligne sur Armee.php), jamais celle des chasses : on la
* mémorise à l'envoi (formulaires du jeu, chasses d'un lanceur tiers relevées par background.js), puis on lie chaque envoi à la ligne
* que le jeu affiche (Armee.php pour les attaques, Ressources.php et AcquerirTerrain.php pour les chasses) : un envoi récent
* prend l'id le plus élevé non encore lié. Seules comptent les entrées liées à une ligne que le jeu
* affiche encore : une entrée disparaît à son heure de retour (arrivée de l'attaque, fin de la chasse),
* dès que sa ligne n'est plus listée (annulation), et un envoi jamais retrouvé (refusé) est oublié.
* Une chasse ou une attaque lancée hors de ce navigateur reste listée, sans composition (unite : null),
* jusqu'à ce que le joueur la saisisse (completer) ; elle ne compte pas dans les totaux d'ici là.
* Chaque sortie terminée (rentrée ou annulée) est archivée dans le journal de StockageArmee.
*
* Renforts (troupes rappelées d'une colonie, « Des renforts arrivent ») : le jeu n'en donne jamais la composition, elle est
* relevée sur colonies.php au clic sur « Rappeler l'armée ». Ils comptent dans l'armée jusqu'à leur arrivée, sans journal.
*
* Colonies : les troupes stationnées dans les colonies du joueur sont lues sur colonies.php ; la dernière lecture est gardée
* (CLE_COLONIES). Une armée qui n'y est plus donne sa composition aux renforts rappelés depuis un autre appareil.
*
* Entrée : {type : "chasse"|"attaque"|"renfort", id, unite (ordre d'Armee.unite, null si inconnue), lancee, retour, vu,
*           terrain (cm² d'une chasse), cible (pseudo attaqué), lieu (1 terrain, 2 dôme, 3 loge)}
*
* @class TroupesDehors
*/
const CLE_TROUPES_DEHORS = "allianzzz_troupesDehors";
// pages du jeu déjà lues (sessionStorage), gardées DUREE_CACHE_TROUPES secondes
const CLE_PAGES_TROUPES = "allianzzz_troupesDehorsPages";
const DUREE_CACHE_TROUPES = 180;
// délai (s) laissé à un envoi pour apparaître dans la liste du jeu
const DELAI_LIAISON_TROUPES = 5;
// au-delà (s), un envoi jamais lié est oublié
const DUREE_VIE_ENVOI = 3600;
// une ligne du jeu vue plus de ce délai (s) avant un envoi n'est pas la sienne
const DELAI_ANTERIORITE_TROUPES = 60;
// une ligne qui disparaît plus de ce délai (s) avant son retour a été annulée
const DELAI_ANNULATION_TROUPES = 120;
// un même envoi vu par la page et par le service d'arrière-plan à moins de ce délai (s) n'est compté qu'une fois
const DELAI_DOUBLON_TROUPES = 30;
// envois relevés par background.js (chrome.storage.local), et moment (ms) du dernier repris sur ce serveur
const CLE_ENVOIS_TROUPES = "allianzzz_envois";
const CLE_ENVOIS_REPRIS = "allianzzz_envoisRepris";
// dernière lecture des colonies : {t (ms), liste : [{nom, unite}]}
const CLE_COLONIES = "allianzzz_colonies";

class TroupesDehors
{
    /**
    * Charge le registre en purgeant les troupes rentrées et les envois trop anciens.
    */
    static charger()
    {
        let liste = Donnees.lireStockage(CLE_TROUPES_DEHORS, []);
        if(!Array.isArray(liste)) liste = [];
        const rentrees = liste.filter((t) => t.id && t.retour <= Date.now());
        if(rentrees.length){
            TroupesDehors.archiver(rentrees, "rentree");
            TroupesDehors.sauvegarder(liste.filter((t) => !rentrees.includes(t)));
        }
        return liste.filter((t) => t.id ? t.retour > Date.now() : Date.now() - t.lancee < DUREE_VIE_ENVOI * 1000);
    }
    /**
    * Archive des sorties terminées dans le journal de l'armée (sans attendre l'écriture).
    *
    * @param {Array} sorties entrées liées du registre
    * @param {String} fin "rentree" ou "annulee"
    */
    static archiver(sorties, fin)
    {
        // le journal ne suit que les chasses et les attaques
        sorties = sorties.filter((t) => t.type !== "renfort");
        if(typeof StockageArmee === "undefined" || !sorties.length) return;
        StockageArmee.archiver(sorties.map((t) => ({...t, fin})));
    }
    /**
    * Informations d'une sortie gardées dans le registre : surface chassée, cible et lieu attaqués.
    *
    * @private
    */
    static _infos(infos = {})
    {
        const retenues = {}, terrain = parseInt(infos.terrain), lieu = parseInt(infos.lieu);
        if(terrain > 0) retenues.terrain = terrain;
        // la ligne du jeu écrit « Pseudo(TAG) » : seul le pseudo est gardé
        if(infos.cible) retenues.cible = TroupesDehors.pseudoCible(infos.cible);
        if(lieu >= 1 && lieu <= 3) retenues.lieu = lieu;
        return retenues;
    }
    /**
    * Une ligne du jeu peut-elle être celle d'un envoi ? Même surface pour une chasse, même cible pour une attaque,
    * alliance de la ligne mise à part (quand l'envoi et la ligne les donnent).
    *
    * @private
    */
    static _compatible(envoi, ligne)
    {
        if(envoi.terrain && ligne.terrain && Number(envoi.terrain) !== Number(ligne.terrain)) return false;
        const pseudo = (cible) => TroupesDehors.pseudoCible(cible).toLowerCase();
        if(envoi.cible && ligne.cible && pseudo(envoi.cible) !== pseudo(ligne.cible)) return false;
        return true;
    }
    /**
    * Pseudo d'une cible, sans l'alliance que la ligne du jeu y ajoute : « Pseudo(TAG) » → « Pseudo ».
    */
    static pseudoCible(cible)
    {
        return String(cible == null ? "" : cible).trim().replace(/\s*\([^()]*\)$/, "").trim();
    }
    static sauvegarder(liste)
    {
        try{ Donnees.ecrireStockage(CLE_TROUPES_DEHORS, liste); }catch(e){}
    }
    /**
    * Mémorise un envoi (pas encore lié à une ligne du jeu). Les pages gardées en cache sont
    * oubliées : elles ne listent pas encore cet envoi.
    *
    * @param {String} type "chasse" ou "attaque"
    * @param {Array} unite nombre par unité, ordre d'Armee.unite
    * @param {Object} infos {terrain} pour une chasse, {cible, lieu} pour une attaque
    * @param {Number} lancee moment (ms) de l'envoi
    * @return {Boolean} enregistré (false : composition vide, ou envoi déjà connu)
    */
    static enregistrer(type, unite, infos = {}, lancee = Date.now(), source = "page")
    {
        if(!Array.isArray(unite) || !unite.some((nb) => nb > 0)) return false;
        const liste = TroupesDehors.charger(), envoi = {type, id : null, unite : unite.map((nb) => parseInt(nb) || 0), lancee, retour : null, vu : null, source, ...TroupesDehors._infos(infos)};
        // le même envoi vu deux fois (formulaire de la page ET service d'arrière-plan) n'est gardé qu'une fois : un envoi
        // n'est apparié qu'à un seul envoi identique venu de l'AUTRE source. Plusieurs envois identiques d'une même source
        // (un outil qui lance 3 chasses pareilles) sont bien plusieurs sorties.
        const identique = (t) => t.type === type && Array.isArray(t.unite) && t.unite.join() === envoi.unite.join()
            && !t.apparie && t.source !== source
            && Math.abs((t.lancee || 0) - lancee) < DELAI_DOUBLON_TROUPES * 1000
            && String(t.cible || "").toLowerCase() === String(envoi.cible || "").toLowerCase() && (t.terrain || 0) === (envoi.terrain || 0);
        const double = liste.find(identique);
        if(double){
            double.apparie = true;
            // l'envoi du service d'arrière-plan absorbé ici : un autre onglet ne doit pas le reprendre une seconde fois
            if(source === "fond") double.lanceeFond = lancee;
            TroupesDehors.sauvegarder(liste);
            return false;
        }
        liste.push(envoi);
        TroupesDehors.sauvegarder(liste);
        try{ sessionStorage.removeItem(CLE_PAGES_TROUPES); }catch(e){}
        return true;
    }
    /**
    * Reprend les envois relevés par le service d'arrière-plan (background.js) pour ce serveur et pas encore
    * repris : composition des chasses et attaques parties d'une page qui a changé aussitôt, ou d'un autre outil.
    *
    * @return {Promise<Integer>} nombre d'envois enregistrés
    */
    static async reprendreEnvois()
    {
        if(typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return 0;
        // deux onglets ouverts en même temps liraient la même marque et reprendraient deux fois les mêmes envois
        return Donnees.avecVerrou(CLE_ENVOIS_REPRIS, () => TroupesDehors._reprendreEnvois());
    }
    /**
    * @private
    */
    static async _reprendreEnvois()
    {
        let envois = [];
        try{ envois = (await chrome.storage.local.get(CLE_ENVOIS_TROUPES))[CLE_ENVOIS_TROUPES] || []; }catch(e){ return 0; }
        let repris = 0;
        try{ repris = parseInt(localStorage.getItem(CLE_ENVOIS_REPRIS)) || 0; }catch(e){}
        let n = 0, dernier = repris;
        envois.filter((e) => e && e.hote === location.host && e.lancee > repris && (e.type === "chasse" || e.type === "attaque"))
            .sort((a, b) => a.lancee - b.lancee)
            .forEach((e) => {
                dernier = Math.max(dernier, e.lancee);
                // déjà repris (par un autre onglet avant la marque, ou absorbé par l'envoi de la page)
                if(TroupesDehors.charger().some((t) => t.type === e.type && (t.source === "fond" && t.lancee === e.lancee || t.lanceeFond === e.lancee))) return;
                const unite = TroupesDehors.uniteChamps((champ) => e.unites ? e.unites[champ] : undefined),
                    infos = e.type === "chasse" ? {terrain : numeral(e.terrain).value()} : {cible : e.cible, lieu : e.lieu};
                if(TroupesDehors.enregistrer(e.type, unite, infos, e.lancee, "fond")) n++;
            });
        try{ localStorage.setItem(CLE_ENVOIS_REPRIS, String(dernier)); }catch(e){}
        return n;
    }
    static enregistrerChasse(unite, terrain = 0)
    {
        return TroupesDehors.enregistrer("chasse", unite, {terrain});
    }
    static enregistrerAttaque(unite, cible = "", lieu = 0)
    {
        return TroupesDehors.enregistrer("attaque", unite, {cible, lieu});
    }
    /**
    * Met le registre en phase avec les lignes du jeu d'un type (toutes celles en cours) :
    * liaison des envois aux ids les plus élevés, purge des entrées dont la ligne a disparu
    * et des envois jamais apparus.
    *
    * @param {String} type
    * @param {Array} lignes [{id, retour (ms)}]
    * @param {Number} instant moment (ms) où la page a été lue
    * @return {Array} registre à jour
    */
    static synchroniser(type, lignes, instant = Date.now())
    {
        lignes = [...lignes].sort((a, b) => a.id - b.id);
        let liste = TroupesDehors.charger();
        const duType = liste.filter((t) => t.type === type),
            // lignes dont la composition n'est pas encore connue
            libres = lignes.filter((l) => !duType.some((t) => String(t.id) === String(l.id) && t.unite)),
            // seuls les envois partis avant la lecture de la page peuvent y figurer ; le plus récent d'abord
            // (à la même milliseconde, le dernier enregistré)
            envois = duType.filter((t) => !t.id && t.lancee <= instant).reverse().sort((a, b) => b.lancee - a.lancee);
        envois.forEach((envoi) => {
            // l'envoi le plus récent prend l'id le plus élevé qui lui correspond (surface, cible)
            for(let k = libres.length - 1 ; k >= 0 ; k--){
                const ligne = libres[k], inconnue = duType.find((t) => String(t.id) === String(ligne.id) && !t.unite);
                // une ligne déjà affichée bien avant l'envoi n'est pas la sienne
                if(inconnue && inconnue.lancee < envoi.lancee - DELAI_ANTERIORITE_TROUPES * 1000) continue;
                if(!TroupesDehors._compatible(envoi, ligne)) continue;
                libres.splice(k, 1);
                liste = liste.filter((t) => t !== inconnue);
                Object.assign(envoi, TroupesDehors._infos({...ligne, ...envoi}), {id : ligne.id, retour : ligne.retour, vu : instant});
                break;
            }
        });
        // sorties que le jeu liste sans envoi connu (lancées ailleurs) : gardées sans composition
        libres.filter((l) => !liste.some((t) => t.type === type && String(t.id) === String(l.id)))
            .forEach((l) => liste.push({type, id : l.id, unite : null, lancee : instant, retour : l.retour, vu : instant, ...TroupesDehors._infos(l)}));
        // composition affichée par le jeu : elle fait foi (sorties lancées ailleurs comprises)
        liste.forEach((t) => {
            const ligne = t.type === type && t.id ? lignes.find((l) => String(l.id) === String(t.id)) : null;
            if(ligne && Array.isArray(ligne.unite) && ligne.unite.some((nb) => nb > 0)){
                t.unite = Array.from({length : NB_UNITES}, (v, i) => parseInt(ligne.unite[i]) || 0);
                delete t.saisie;
            }
        });
        const disparues = [];
        liste = liste.filter((t) => {
            if(t.type !== type) return true;
            if(!t.id) return t.lancee > instant - DELAI_LIAISON_TROUPES * 1000;
            const ligne = lignes.find((l) => String(l.id) === String(t.id));
            if(ligne){
                t.retour = ligne.retour;
                t.vu = Math.max(t.vu || 0, instant);
                Object.assign(t, TroupesDehors._infos({...ligne, ...t}));
                return true;
            }
            // une page lue avant la liaison ne peut pas témoigner de l'annulation
            if(t.vu != null && t.vu > instant) return true;
            disparues.push(t);
            return false;
        });
        // ligne disparue bien avant son retour : annulée ; sinon elle vient de rentrer
        TroupesDehors.archiver(disparues.filter((t) => t.retour - instant > DELAI_ANNULATION_TROUPES * 1000), "annulee");
        TroupesDehors.archiver(disparues.filter((t) => t.retour - instant <= DELAI_ANNULATION_TROUPES * 1000), "rentree");
        TroupesDehors.sauvegarder(liste);
        return liste;
    }
    static synchroniserChasses(lignes, instant = Date.now())
    {
        return TroupesDehors.synchroniser("chasse", lignes, instant);
    }
    static synchroniserAttaques(lignes, instant = Date.now())
    {
        TroupesDehors.synchroniser("renfort", lignes.filter((l) => l.renfort), instant);
        return TroupesDehors.synchroniser("attaque", lignes.filter((l) => !l.renfort), instant);
    }
    /**
    * Nombre de chaque unité dehors (ordre d'Armee.unite), entrées liées seulement.
    *
    * @param {String} type "chasse", "attaque", "renfort" ou null pour toutes
    * @return {Array}
    */
    static total(type = null)
    {
        return TroupesDehors.charger().filter((t) => t.id && t.unite && (!type || t.type === type))
            .reduce((total, t) => total.map((nb, i) => nb + (t.unite[i] || 0)), new Array(NB_UNITES).fill(0));
    }
    /**
    * Sorties en cours liées à une ligne du jeu (composition connue ou non), de la plus proche du retour à la plus lointaine.
    *
    * @return {Array} entrées du registre
    */
    static sorties()
    {
        return TroupesDehors.charger().filter((t) => t.id).sort((a, b) => a.retour - b.retour);
    }
    /**
    * Enregistre la composition saisie par le joueur pour une sortie lancée ailleurs.
    *
    * @param {String} type
    * @param {Integer} id
    * @param {Array} unite nombre par unité, ordre d'Armee.unite
    * @param {Boolean} saisie false : composition déduite, pas saisie par le joueur
    * @return {Boolean} composition enregistrée
    */
    static completer(type, id, unite, saisie = true)
    {
        if(!Array.isArray(unite) || !unite.some((nb) => nb > 0)) return false;
        const liste = TroupesDehors.charger(), sortie = liste.find((t) => t.type === type && String(t.id) === String(id));
        if(!sortie) return false;
        sortie.unite = Array.from({length : NB_UNITES}, (v, i) => parseInt(unite[i]) || 0);
        if(saisie) sortie.saisie = true;
        TroupesDehors.sauvegarder(liste);
        return true;
    }
    /* ------------------------------------------------------------------ */
    /* ---- Lecture des pages du jeu ------------------------------------ */
    /* ------------------------------------------------------------------ */
    /**
    * Secondes du compte à rebours du jeu dans le script voisin : reste(secondes, "...").
    */
    static secondesScript(script)
    {
        const m = $(script).text().match(/reste\(\s*(\d+)/);
        return m ? parseInt(m[1]) : NaN;
    }
    /**
    * Chasses en cours listées par Ressources.php. Avec le Compte+, le jeu écrit la composition sous chaque chasse,
    * comme pour les attaques sur Armee.php (balisage relevé sur s5, déc. 2026) :
    *   <span>- Vos chasseuses vont conquérir 1 cm² dans <span id="chasse_N">…</span></span><script>reste(…)</script>
    *   <br><small>Troupes en chasses : 85 Jeunes Soldates Naines, 7 Naines d’Élites. Arrivée à 02h12</small>
    *
    * @param {jQuery} racine document (ou fragment) de Ressources.php
    * @param {Number} instant moment (ms) de la lecture
    * @return {Array} [{id, retour, terrain (cm², 0 si illisible), unite (composition affichée par le jeu, ordre
    *     d'Armee.unite ; null sans Compte+)}]
    */
    static extraireChasses(racine = $(document), instant = Date.now())
    {
        // lignes « Vos chasseuses vont conquérir N cm² dans … » (Ressources.php, AcquerirTerrain.php)
        const lignes = [];
        racine.find("span[id^='chasse_']").each((i, elt) => {
            const secondes = TroupesDehors.secondesScript($(elt).parent().nextAll("script").first()),
                id = parseInt(elt.id.split("_")[1]),
                surface = $(elt).parent().text().match(/([\d\s\u00a0\u202f]+)cm/);
            if(!isNaN(secondes) && !isNaN(id))
                lignes.push({id, retour : instant + secondes * 1000, terrain : surface ? parseInt(surface[1].replace(/\D/g, "")) || 0 : 0,
                    unite : TroupesDehors.compositionLigne(elt)});
        });
        return lignes;
    }
    /**
    * Attaques en cours (« Vous allez attaquer ») et renforts listés par une page du jeu (Armee.php, ennemie.php),
    * dans l'ordre de la page. Seul lecteur de ces lignes : extraireAttaques (registre) et PageArmee.suivreAttaques
    * (affichage du retour, boîte Compte+) s'en servent.
    *
    * @param {jQuery} racine document (ou fragment) de la page
    * @param {Number} instant moment (ms) de la lecture
    * @return {Array} [{elt (compteur du jeu), id, secondes, retour (ms), renfort, cible (texte, attaque seulement),
    *     unite (composition affichée par le jeu, ordre d'Armee.unite ; null si la ligne n'en donne pas),
    *     lieu (1 terrain de chasse, 2 fourmilière, 3 loge ; 0 si la ligne ne le donne pas)}]
    */
    static lignesAttaques(racine = $(document), instant = Date.now())
    {
        const lignes = [];
        racine.find("span[id^='attaque_']").each((i, elt) => {
            const secondes = TroupesDehors.secondesScript($(elt).nextAll("script").first()),
                id = parseInt(elt.id.split("_")[1]),
                // attaque normale : la cible est un lien juste avant le compteur
                renfort = !$(elt).prev().find("a").addBack("a").length;
            if(!isNaN(secondes) && !isNaN(id))
                lignes.push({elt, id, secondes, retour : instant + secondes * 1000, renfort, cible : renfort ? null : $(elt).prev().text(), unite : TroupesDehors.compositionLigne(elt), lieu : TroupesDehors.lieuLigne(elt)});
        });
        return lignes;
    }
    /**
    * Texte qui suit le compteur d'une sortie dans la page, jusqu'à la sortie suivante. Sur Armee.php, le jeu
    * y écrit la composition de l'attaque :
    *   - Vous allez attaquer <span>cible</span> (lieu) dans <span id="attaque_N">…</span><script>reste(…)</script>
    *   <br><small><em>Troupes en attaques : 1 590 Jeunes Soldates Naines, 305 Soldates Naines.<br>Arrivée …</em></small>
    * Si une autre extension range chaque ligne dans son propre bloc, on remonte d'un niveau au plus.
    *
    * @private
    * @param {Element} elt compteur du jeu (span#attaque_…)
    * @return {String}
    */
    static texteLigne(elt)
    {
        const SORTIE = "span[id^='attaque_'], span[id^='chasse_']",
            // textes séparés par une espace : deux blocs voisins ne collent pas
            lire = (noeud) => noeud.nodeType === 3 ? noeud.nodeValue : noeud.nodeType === 1 && !$(noeud).is("script, style") ? [...noeud.childNodes].map(lire).join(" ") : "",
            suite = (depart) => {
                let texte = "";
                for(let noeud = depart.nextSibling, n = 0 ; noeud && n < 30 ; noeud = noeud.nextSibling, n++){
                    if(noeud.nodeType === 1 && ($(noeud).is(SORTIE) || $(noeud).find(SORTIE).length)) return {texte, borne : true};
                    texte += " " + lire(noeud);
                }
                return {texte, borne : false};
            };
        let lu = suite(elt);
        const parent = elt.parentElement;
        if(!/Troupes en/i.test(lu.texte) && !lu.borne && parent && !$(parent).is("body, td, center") && $(parent).find(SORTIE).length === 1)
            lu = {texte : lu.texte + " " + suite(parent).texte};
        return lu.texte;
    }
    /**
    * Lieu d'une attaque écrit par le jeu juste avant son compteur : « … (Terrain de chasse) dans <compteur> ».
    *
    * @param {Element} elt compteur du jeu
    * @return {Integer} 1 terrain de chasse, 2 fourmilière (dôme), 3 loge impériale ; 0 si absent
    */
    static lieuLigne(elt)
    {
        let texte = "";
        // nœuds précédents de la même ligne : jusqu'au saut de ligne ou à la sortie précédente
        for(let noeud = elt.previousSibling, n = 0 ; noeud && n < 6 ; noeud = noeud.previousSibling, n++){
            if(noeud.nodeType === 1 && ($(noeud).is("br, hr, span[id^='attaque_'], span[id^='chasse_']") || $(noeud).find("span[id^='attaque_'], span[id^='chasse_']").length)) break;
            texte = (noeud.nodeType === 3 ? noeud.nodeValue : noeud.nodeType === 1 ? noeud.textContent : "") + " " + texte;
        }
        const m = texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/\(\s*(terrain de chasse|fourmiliere|dome|loge imperiale)\s*\)/i);
        return m ? (/^terrain/i.test(m[1]) ? 1 : /^loge/i.test(m[1]) ? 3 : 2) : 0;
    }
    /**
    * Composition d'une sortie affichée par le jeu après son compteur.
    *
    * @param {Element} elt compteur du jeu
    * @return {Array|null} ordre d'Armee.unite
    */
    static compositionLigne(elt)
    {
        return TroupesDehors.lireComposition(TroupesDehors.texteLigne(elt));
    }
    /**
    * Composition écrite par le jeu : « Troupes en attaques : 1 590 Jeunes Soldates Naines, 305 Soldates Naines. »
    * (noms au singulier ou au pluriel, ou abréviations JSN, SN… ; séparateurs : virgule, « et »).
    *
    * La liste s'arrête à la fin de la phrase (point suivi d'une espace ou en fin de texte : « 1.590 » reste un nombre),
    * à un saut de ligne ou à « Arrivée ». Un morceau illisible ou une unité inconnue rendent toute la lecture nulle :
    * une composition lue en partie ne doit pas remplacer celle, exacte, retenue à l'envoi. Les ouvrières sont ignorées.
    *
    * @param {String} texte
    * @return {Array|null} nombre par unité, ordre d'Armee.unite ; null si le texte n'en contient pas ou s'il est illisible
    */
    static lireComposition(texte)
    {
        const m = String(texte || "").match(/Troupes en [^:]{1,20}:\s*([^\n]+)/i);
        if(!m) return null;
        return TroupesDehors.lireListe(m[1].split(/\.(?=\s|$)|\bArriv/i)[0]);
    }
    /**
    * Liste d'unités séparées par des virgules, « et » ou des sauts de ligne ; null si un morceau est illisible.
    */
    static lireListe(liste)
    {
        const unite = new Array(NB_UNITES).fill(0);
        let lisible = true;
        liste.split(/,|\bet\b|\n/).forEach((morceau) => {
            if(!morceau.trim()) return;
            // nombre : chiffres et séparateurs de milliers (espaces, points), terminé par un chiffre
            const p = morceau.trim().match(/^(\d(?:[\d\s\u00a0\u202f.]*\d)?)\s*([^\d\s.].*)$/);
            if(!p){
                lisible = false;
                return;
            }
            const libelle = p[2].trim(), rac = NOM_RAC_UNITE.indexOf({Tu : "T", TuE : "TE"}[libelle] || libelle), indice = (rac > 0 ? rac : indiceNomUnite(libelle)) - 1;
            if(indice >= 0) unite[indice] += parseInt(p[1].replace(/\D/g, "")) || 0;
            // -1 : ouvrières, hors armée ; en dessous : unité inconnue
            else if(indice < -1) lisible = false;
        });
        return lisible && unite.some((nb) => nb > 0) ? unite : null;
    }
    /**
    * Troupes présentes dans une colonie (colonies.php), lues entre « Troupes présentes: » et le lien de rappel :
    *   <p>Troupes présentes:<br>…<br><a href="colonies.php?retour=…">Rappeler l'armée</a> - <a>Libérer la colonie</a></p>
    *
    * @param {Element} lien lien « Rappeler l'armée »
    * @return {Array|null} ordre d'Armee.unite ; null si aucune troupe ou liste illisible
    */
    static troupesColonie(lien)
    {
        const texte = TroupesDehors.texteColonie($(lien).parent());
        return texte ? TroupesDehors.lireListe(texte) : null;
    }
    /**
    * Texte de la liste des troupes d'une colonie, une unité par ligne ; null si le bloc n'en a pas.
    *
    * @private
    */
    static texteColonie(bloc)
    {
        const copie = bloc.clone();
        copie.find("br").replaceWith("\n");
        const m = copie.text().match(/Troupes pr[ée]sentes\s*:([\s\S]*?)(?:Rappeler|Lib[ée]rer|Cette colonie|$)/i);
        return m ? m[1].trim() : null;
    }
    /**
    * Colonies du joueur et troupes qui y stationnent (colonies.php, un bloc .caseColonie par colonie).
    *
    * @param {jQuery} racine document (ou fragment) de colonies.php
    * @return {Array} [{nom, unite (ordre d'Armee.unite, à zéro sans troupe ; null si la liste est illisible)}]
    */
    static extraireColonies(racine = $(document))
    {
        return racine.find(".caseColonie").toArray().map((elt) => {
            const texte = TroupesDehors.texteColonie($(elt)), nom = $(elt).find("a").first().text().trim();
            return {nom, unite : !texte || /^aucune/i.test(texte) ? new Array(NB_UNITES).fill(0) : TroupesDehors.lireListe(texte)};
        });
    }
    /**
    * Dernière lecture des colonies, null si elles n'ont jamais été lues.
    */
    static colonies()
    {
        const lu = Donnees.lireStockage(CLE_COLONIES, null);
        return lu && Array.isArray(lu.liste) ? lu.liste : null;
    }
    /**
    * Garde les colonies lues. Si l'armée d'une seule colonie a disparu depuis la lecture précédente et qu'un seul renfort
    * apparu depuis est sans composition (rappel fait depuis un autre appareil), cette armée est la sienne.
    * À appeler après synchroniserAttaques, qui connaît les renforts en route.
    *
    * @param {Array} liste extraireColonies()
    * @param {Number} instant moment (ms) de la lecture
    */
    static synchroniserColonies(liste, instant = Date.now())
    {
        const avant = Donnees.lireStockage(CLE_COLONIES, null), present = (c) => !!c && (!c.unite || c.unite.some((nb) => nb > 0));
        if(avant && avant.t > instant) return;
        if(avant && Array.isArray(avant.liste)){
            const renforts = TroupesDehors.charger().filter((t) => t.type === "renfort"),
                parties = avant.liste.filter((c) => c.unite && present(c) && !present(liste.find((l) => l.nom === c.nom))
                    && !renforts.some((t) => t.unite && t.unite.join() === c.unite.join())),
                inconnus = renforts.filter((t) => t.id && !t.unite && t.lancee >= avant.t);
            if(parties.length === 1 && inconnus.length === 1) TroupesDehors.completer("renfort", inconnus[0].id, parties[0].unite, false);
        }
        try{ Donnees.ecrireStockage(CLE_COLONIES, {t : instant, liste}); }catch(e){}
    }
    /**
    * Attaques en cours et renforts, sous la forme gardée dans le registre et le cache de session.
    *
    * @return {Array} [{id, retour, renfort, cible (pseudo seul), unite, lieu}]
    */
    static extraireAttaques(racine = $(document), instant = Date.now())
    {
        return TroupesDehors.lignesAttaques(racine, instant).map(({id, retour, renfort, cible, unite, lieu}) => ({id, retour, renfort, cible : cible ? TroupesDehors.pseudoCible(cible) : null, unite, lieu}));
    }
    /**
    * Indice d'Armee.unite d'un libellé d'unité du jeu (cf. indiceNomUnite) : -1 pour l'ouvrière, -2 si inconnu.
    */
    static indiceUnite(libelle)
    {
        return indiceNomUnite(libelle) - 1;
    }
    /**
    * Armée d'Armee.php, d'un seul lieu si demandé.
    *
    * Chaque lieu occupe trois colonnes du tableau (flèche, nombre, flèche ; ou une cellule vide sur trois colonnes) :
    * un nombre est rattaché au lieu de la colonne où commence sa cellule. La lecture ne dépend ni des id des
    * cellules ni des flèches, qui changent avec le Compte+ ; les colonnes ajoutées après la loge sont ignorées.
    *
    * @param {jQuery} racine document (ou fragment) d'Armee.php
    * @param {Integer} lieu 0 : tous ; sinon lieu du jeu (1 terrain de chasse, 2 dôme, 3 loge)
    * @return {Array} nombre par unité, ordre d'Armee.unite
    */
    static lireArmee(racine, lieu = 0)
    {
        const unite = new Array(NB_UNITES).fill(0);
        racine.find(".simulateur").first().find("tr[align='center']").each((i, tr) => {
            const cellules = $(tr).children("td"), indice = TroupesDehors.indiceUnite(cellules.first().find(".pas_sur_telephone").text());
            if(indice < 0) return;
            let colonne = 0;
            cellules.slice(1).each((j, td) => {
                const lieuCellule = Math.floor(colonne / 3) + 1;
                colonne += parseInt($(td).attr("colspan")) || 1;
                if(lieuCellule > 3 || (lieu && lieuCellule !== lieu)) return;
                unite[indice] += parseInt($(td).text().replace(/[^0-9]/g, "")) || 0;
            });
        });
        return unite;
    }
    /**
    * Unités saisies dans un formulaire du jeu (champs unite1 à unite14, cf. CHAMP_UNITE_ARMEE).
    *
    * @param {jQuery} formulaire
    * @return {Array|null} ordre d'Armee.unite, null si le formulaire n'a pas ces champs
    */
    static uniteFormulaire(formulaire)
    {
        return TroupesDehors.uniteChamps((champ) => {
            const input = formulaire.find(`[name='unite${champ}']`);
            return input.length ? input.val() : undefined;
        });
    }
    /**
    * Unités d'un envoi d'après ses champs « uniteN » (cf. CHAMP_UNITE_ARMEE).
    *
    * @param {Function} valeur numéro de champ -> valeur saisie, undefined si le champ est absent
    * @return {Array|null} ordre d'Armee.unite, null si aucun champ d'unité
    */
    static uniteChamps(valeur)
    {
        const unite = new Array(NB_UNITES).fill(0);
        let trouve = false;
        for(const champ in CHAMP_UNITE_ARMEE){
            const texte = valeur(champ);
            if(texte === undefined) continue;
            trouve = true;
            unite[CHAMP_UNITE_ARMEE[champ]] = Math.max(0, Math.floor(numeral(texte).value() || 0));
        }
        return trouve ? unite : null;
    }
    /**
    * Lit les pages du jeu nécessaires (une requête par page, l'une après l'autre), ou les
    * garde de la session si elles ont moins de DUREE_CACHE_TROUPES secondes.
    *
    * @param {Boolean} forcer relire toutes les pages
    * @param {Progression} progression avancement des pages à lire
    * @return {Promise<Object>} {armee : {t, garnison, attaques}, ressources : {t, chasses}, colonies : {t, liste}}
    */
    static async lirePages(forcer = false, progression = null)
    {
        let cache = {};
        try{ cache = JSON.parse(sessionStorage.getItem(CLE_PAGES_TROUPES)) || {}; }catch(e){}
        const frais = (cle) => !forcer && cache[cle] && Date.now() - cache[cle].t < DUREE_CACHE_TROUPES * 1000,
            lire = async (cle, url, nom, extraire) => {
                if(frais(cle)) return;
                progression?.etape(nom);
                try{
                    const html = await RequeteJeu.fetch({url : location.origin + url, suivi : progression}), t = Date.now();
                    cache[cle] = {t, ...extraire(Dom.parseHtml(html), t)};
                }catch(e){
                    delete cache[cle];
                }
                progression?.avancer();
            };
        progression?.prevoir(["armee", "ressources", "colonies"].filter((cle) => !frais(cle)).length, "Pages du jeu");
        // une page sans ses repères (connexion après une session expirée, maintenance, erreur) n'est pas lue : prise pour
        // une page vide, elle archiverait toutes les sorties comme annulées et écrirait une armée à zéro
        const verifier = (page, repere) => { if(!page.find(repere).length) throw new Error("page du jeu illisible"); return page; };
        await lire("armee", "/Armee.php", "Page Armée", (page, t) => (verifier(page, TroupesDehors.REPERE_ARMEE), {...TroupesDehors.garnisons(page), attaques : TroupesDehors.extraireAttaques(page, t)}));
        await lire("ressources", "/Ressources.php", "Page Ressources", (page, t) => (verifier(page, TroupesDehors.REPERE_RESSOURCES), {chasses : TroupesDehors.extraireChasses(page, t)}));
        await lire("colonies", "/colonies.php", "Page Colonies", (page) => (verifier(page, TroupesDehors.REPERE_COLONIES), {liste : TroupesDehors.extraireColonies(page)}));
        TroupesDehors.memoriserPages(cache);
        return cache;
    }
    /**
    * Garnison d'Armee.php : au total et par lieu (terrain de chasse, dôme, loge).
    *
    * @return {Object} {garnison, lieux : [terrain, dôme, loge]}
    */
    static garnisons(page)
    {
        return {garnison : TroupesDehors.lireArmee(page), lieux : [1, 2, 3].map((lieu) => TroupesDehors.lireArmee(page, lieu))};
    }
    /**
    * Ressources.php lue par un autre service (synthèse) : ses chasses sont gardées comme si lirePages l'avait lue, pour
    * ne pas redemander la même page au jeu.
    */
    static retenirRessources(page, t = Date.now())
    {
        if(!page.find(TroupesDehors.REPERE_RESSOURCES).length) return;
        let cache = {};
        try{ cache = JSON.parse(sessionStorage.getItem(CLE_PAGES_TROUPES)) || {}; }catch(e){}
        cache.ressources = {t, chasses : TroupesDehors.extraireChasses(page, t)};
        TroupesDehors.memoriserPages(cache);
    }
    static memoriserPages(cache)
    {
        try{ sessionStorage.setItem(CLE_PAGES_TROUPES, JSON.stringify(cache)); }catch(e){}
    }
    /**
    * Armée complète : garnison d'Armee.php et troupes dehors du registre.
    *
    * La photo du jour est gardée dans l'historique de l'armée (StockageArmee).
    *
    * @return {Promise<Object|null>} {garnison, lieux : [terrain, dôme, loge], chasse, attaque, dehors, sorties,
    *     colonies : [{nom, unite}], colonie (total des colonies), lu (ms)}
    */
    static async compter(forcer = false, progression = null)
    {
        await TroupesDehors.reprendreEnvois();
        // la page affichée (Armee.php, Ressources.php) est lue sur place : elle n'est pas redemandée au jeu
        if(!forcer) TroupesDehors.synchroniserPage();
        const pages = await TroupesDehors.lirePages(forcer, progression);
        if(pages.armee) TroupesDehors.synchroniserAttaques(pages.armee.attaques, pages.armee.t);
        if(pages.ressources) TroupesDehors.synchroniserChasses(pages.ressources.chasses, pages.ressources.t);
        // une session expirée se voit à la page Armée : sans elle, une page Colonies vide ne prouve rien
        if(pages.colonies && pages.armee) TroupesDehors.synchroniserColonies(pages.colonies.liste, pages.colonies.t);
        const compte = TroupesDehors._assembler(pages);
        if(compte.lieux && pages.ressources && typeof StockageArmee !== "undefined")
            StockageArmee.photographier({terrain : compte.lieux[0], dome : compte.lieux[1], loge : compte.lieux[2], chasse : compte.chasse, attaque : compte.attaque, colonie : compte.colonie});
        return compte;
    }
    /**
    * Dernière armée connue, sans requête ni écriture (affichage immédiat, avant compter) : garnison des pages lues dans cet
    * onglet, sinon de la dernière photo de l'historique ; troupes dehors du registre.
    *
    * @return {Promise<Object|null>} comme compter ; null si aucune garnison n'est connue
    */
    static async apercu()
    {
        let pages = {};
        try{ pages = JSON.parse(sessionStorage.getItem(CLE_PAGES_TROUPES)) || {}; }catch(e){}
        if(pages.armee && pages.armee.garnison) return {...TroupesDehors._assembler(pages), lu : pages.armee.t};
        if(typeof StockageArmee === "undefined") return null;
        const photos = Object.values((await StockageArmee.lire()).photos).filter((p) => p && [p.terrain, p.dome, p.loge].every(Array.isArray));
        if(!photos.length) return null;
        const {t, terrain, dome, loge} = photos.reduce((a, b) => b.t > a.t ? b : a), lieux = [terrain, dome, loge];
        return {...TroupesDehors._assembler({armee : {t, garnison : lieux.reduce((total, lieu) => total.map((nb, i) => nb + (lieu[i] || 0)), new Array(NB_UNITES).fill(0)), lieux}}), lu : t};
    }
    /**
    * Armée d'après des pages lues (lirePages) et le registre des troupes dehors.
    */
    static _assembler(pages)
    {
        const renforts = TroupesDehors.total("renfort"), colonies = TroupesDehors.colonies() || [];
        return {
            garnison : pages.armee ? pages.armee.garnison : null,
            lieux : pages.armee && pages.armee.lieux ? pages.armee.lieux : null,
            chasse : TroupesDehors.total("chasse"),
            // les renforts en route comptent avec les attaques : ce sont des troupes qui en reviennent
            attaque : TroupesDehors.total("attaque").map((nb, i) => nb + renforts[i]),
            dehors : TroupesDehors.total(),
            colonies : colonies.filter((c) => !c.unite || c.unite.some((nb) => nb > 0)),
            colonie : colonies.reduce((total, c) => total.map((nb, i) => nb + (c.unite ? c.unite[i] || 0 : 0)), new Array(NB_UNITES).fill(0)),
            sorties : TroupesDehors.sorties(),
            lu : Math.min(...["armee", "ressources"].map((cle) => pages[cle] ? pages[cle].t : 0))
        };
    }
    /* ------------------------------------------------------------------ */
    /* ---- Suivi sur les pages du jeu ---------------------------------- */
    /* ------------------------------------------------------------------ */
    /**
    * À appeler sur chaque page : synchronise le registre avec les listes affichées
    * (Armee.php, Ressources.php) et mémorise les envois faits avec les formulaires du jeu.
    */
    static surveiller()
    {
        // envois relevés par le service d'arrière-plan d'abord, pour que la page les lie à ses lignes
        TroupesDehors.reprendreEnvois().then(() => TroupesDehors.synchroniserPage(), () => TroupesDehors.synchroniserPage());
        // envoi fait par requête depuis cette page (outil tiers) : repris dès que le service l'a noté
        if(typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged)
            chrome.storage.onChanged.addListener((changements, zone) => {
                if(zone === "local" && changements[CLE_ENVOIS_TROUPES]) TroupesDehors.reprendreEnvois();
            });
        TroupesDehors.suivreFormulaires();
    }
    /**
    * Synchronise le registre avec la liste de la page affichée (Armee.php, Ressources.php, AcquerirTerrain.php).
    */
    static synchroniserPage()
    {
        // une seule fois, à l'instant du chargement : relue plus tard (fenêtre Armée ouverte sur une page restée affichée),
        // la liste passerait pour celle du moment, et une sortie lancée depuis dans un autre onglet pour annulée
        if(TroupesDehors._pageLue) return;
        TroupesDehors._pageLue = true;
        const t = TroupesDehors.CHARGEMENT;
        let cache = null;
        try{ cache = JSON.parse(sessionStorage.getItem(CLE_PAGES_TROUPES)) || {}; }catch(e){ cache = {}; }
        if(location.pathname === "/Armee.php" && $(TroupesDehors.REPERE_ARMEE).length){
            const attaques = TroupesDehors.extraireAttaques($(document), t);
            TroupesDehors.synchroniserAttaques(attaques, t);
            cache.armee = {t, ...TroupesDehors.garnisons($(document)), attaques};
            TroupesDehors.memoriserPages(cache);
        }
        if(location.pathname === "/colonies.php" && $(TroupesDehors.REPERE_COLONIES).length){
            const liste = TroupesDehors.extraireColonies($(document));
            TroupesDehors.synchroniserColonies(liste, t);
            cache.colonies = {t, liste};
            TroupesDehors.memoriserPages(cache);
        }
        // AcquerirTerrain.php liste les mêmes chasses que Ressources.php, y compris dans sa réponse à un envoi
        if((location.pathname === "/Ressources.php" && $(TroupesDehors.REPERE_RESSOURCES).length) || (location.pathname === "/AcquerirTerrain.php" && $("#formulaireChoixArmee").length)){
            const chasses = TroupesDehors.extraireChasses($(document), t);
            TroupesDehors.synchroniserChasses(chasses, t);
            cache.ressources = {t, chasses};
            TroupesDehors.memoriserPages(cache);
        }
    }
    /**
    * Mémorise les envois faits avec les formulaires du jeu (en plus du service d'arrière-plan, qui ne voit pas
    * la composition d'une chasse sans champs d'unités).
    */
    static suivreFormulaires()
    {
        // colonies.php : armée rappelée, composition absente de la ligne « Des renforts arrivent »
        $(document).on("click.o_troupesDehors", "a[href*='colonies.php?retour=']", (e) => {
            TroupesDehors.enregistrer("renfort", TroupesDehors.troupesColonie(e.currentTarget));
        });
        // formulaire d'attaque du jeu : les unités saisies partent telles quelles (le formulaire de chasse porte le même id)
        $(document).on("submit.o_troupesDehors", "#formulaireChoixArmee", (e) => {
            const formulaire = $(e.currentTarget), unite = TroupesDehors.uniteFormulaire(formulaire);
            if(String(formulaire.attr("action")).indexOf("AcquerirTerrain") > -1) return;
            if(unite) TroupesDehors.enregistrerAttaque(unite, formulaire.find("[name='pseudoCible']").val(), formulaire.find("[name='lieu']").val());
        });
        // formulaire de chasse du jeu : avec les champs d'unités on les lit, sinon (hors Compte+) le jeu
        // envoie toute l'armée du terrain de chasse, relue juste avant l'envoi puis le formulaire est
        // renvoyé tel quel, quoi qu'il arrive à la lecture
        $("form[action='AcquerirTerrain.php']").each((i, form) => {
            // null : rien en cours ; "lecture" : page Armée relue, envoi retenu ; "envoi" : renvoi du formulaire, laissé passer
            let etat = null;
            $(form).on("submit.o_troupesDehors", (e) => {
                if(etat === "lecture"){
                    // second clic pendant la relecture : il partirait en plus de l'envoi retenu (deux chasses)
                    e.preventDefault();
                    return;
                }
                if(etat === "envoi" || !(numeral($(form).find("#AcquerirTerrain").val()).value() > 0)) return;
                const unite = TroupesDehors.uniteFormulaire($(form)), terrain = numeral($(form).find("#AcquerirTerrain").val()).value();
                if(unite){
                    TroupesDehors.enregistrerChasse(unite, terrain);
                    return;
                }
                if(typeof form.requestSubmit !== "function") return;
                e.preventDefault();
                etat = "lecture";
                const bouton = e.originalEvent && e.originalEvent.submitter;
                // lecture prioritaire, et la chasse part au bout de 3 secondes quoi qu'il arrive : l'attente dans la file
                // (messagerie ou forum en cours de lecture) ne retient pas le clic du joueur
                const partir = () => {
                    if(etat !== "lecture") return;
                    etat = "envoi";
                    form.requestSubmit(bouton || undefined);
                };
                setTimeout(partir, TroupesDehors.ATTENTE_CHASSE);
                Promise.resolve(RequeteJeu.fetch({url : location.origin + "/Armee.php", timeout : 4000, priorite : true}))
                    .then((html) => { if(etat === "lecture") TroupesDehors.enregistrerChasse(TroupesDehors.lireArmee(Dom.parseHtml(html), 1), terrain); })
                    .catch(() => {})
                    .finally(partir);
            });
        });
    }
}
/** Repères qui prouvent qu'une réponse est bien la page Armée ou la page Ressources du jeu. */
TroupesDehors.REPERE_ARMEE = "table.simulateur";
TroupesDehors.REPERE_RESSOURCES = "#boite_tdc";
// sans colonie, la page du jeu n'a que son menu
TroupesDehors.REPERE_COLONIES = ".caseColonie, #menu";
// instant du chargement de la page : celui des listes qu'elle affiche
TroupesDehors.CHARGEMENT = Date.now();
// sans Compte+, délai au bout duquel une chasse part même si la page Armée n'a pas pu être relue (ms)
TroupesDehors.ATTENTE_CHASSE = 3000;

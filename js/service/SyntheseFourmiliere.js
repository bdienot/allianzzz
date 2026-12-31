/*
 * service/SyntheseFourmiliere.js
 * Données de la synthèse de la fourmilière : lecture des pages du jeu (avec cache de session), de l'API et calculs, sans HTML.
 * Extrait de page/Fourmiliere.js (lot L5) ; l'affichage reste dans PageFourmiliere.
 **********************************************************************/

/**
* Données de la page fourmiliere.php : ressources (page courante et Ressources.php), pontes (Reine.php),
* constructions (construction.php), recherches (laboratoire.php) et informations publiques du joueur (API).
*
* @class SyntheseFourmiliere
*/
class SyntheseFourmiliere
{
    constructor()
    {
        this.donneesRessources = null;
        this.donneesReine = null;
        this.donneesConstruction = null;
        this.donneesRecherche = null;
        this.donneesJoueur = null;
    }
    /**
    * Charge toutes les données : les pages du jeu l'une après l'autre (pas de rafale), le joueur depuis l'API
    * en parallèle. Chaque chargement retombe sur les dernières données connues en cas d'échec : on affiche ce qu'on a.
    *
    * @method charger
    * @param {Progression} progression avancement réel : une étape par page du jeu à lire, une pour l'API
    * @param {Function} surEtape appelée après chaque lecture (affichage corrigé au fil de l'eau)
    * @return {Promise<SyntheseFourmiliere>}
    */
    async charger(progression = null, surEtape = null)
    {
        const etape = () => { if(surEtape) surEtape(this); };
        this._progression = progression;
        progression?.prevoir(1 + SyntheseFourmiliere.PAGES.filter((page) => !SyntheseFourmiliere.estFraiche(page)).length, "Informations du joueur");
        let joueurLu = false;
        const joueur = this.chargerDonneesJoueur().catch((erreur) => console.warn("Allianzzz : données du joueur indisponibles", erreur)).then(() => {
            joueurLu = true;
            progression?.avancer();
            etape();
        });
        for(const charger of [this.chargerDonneesRessources, this.chargerDonneesReine, this.chargerDonneesConstruction, this.chargerDonneesRecherche]){
            try{
                await charger.call(this);
            }catch(erreur){
                console.warn("Allianzzz : impossible de charger certaines données de la synthèse", erreur);
            }
            etape();
        }
        if(!joueurLu) progression?.etape("Informations du joueur");
        await joueur;
        this._progression = null;
        return this;
    }
    /**
    * Dernières données connues, sans aucune requête : ressources de la page courante, et ce que la session a déjà lu
    * des pages du jeu et de l'API, même ancien. Ce qui manque est affiché d'après le profil.
    *
    * @method apercu
    * @return {SyntheseFourmiliere}
    */
    apercu()
    {
        const cache = SyntheseFourmiliere.lireCache(), connu = (cle) => cache[cle] ? cache[cle].d : null;
        this.analyserProductionLocale();
        if(connu("Ressources.php")) this.donneesRessources = {...this.donneesRessources, ...connu("Ressources.php")};
        this.donneesReine = connu("Reine.php");
        this.donneesConstruction = connu("construction.php");
        this.donneesRecherche = connu("laboratoire.php");
        this.donneesJoueur = connu(SyntheseFourmiliere.CLE_JOUEUR);
        return this;
    }
    /**
    * La page du jeu a-t-elle été lue il y a moins de 2 minutes ?
    *
    * @static
    */
    static estFraiche(page)
    {
        const entree = SyntheseFourmiliere.lireCache()[page];
        return !!entree && Date.now() - entree.t < SyntheseFourmiliere.DUREE_CACHE;
    }
    static _garder(cle, donnees)
    {
        const maj = SyntheseFourmiliere.lireCache();
        maj[cle] = {t : Date.now(), d : donnees};
        maj._pseudo = SyntheseFourmiliere._pseudo();
        try{ sessionStorage.setItem(SyntheseFourmiliere.CLE_CACHE, JSON.stringify(maj)); }catch(e){ /* stockage plein : sans cache */ }
    }

    // ========================================
    // LECTURE DES PAGES DU JEU
    // ========================================

    /**
    * Lit une page du jeu et en extrait des données : une requête, une seule analyse dans un document inerte
    * (ni images ni scripts chargés). Le résultat est gardé 2 minutes pour la session ; content.js l'efface
    * quand on visite la page d'origine (une ponte ou une construction lancée y apparaît aussitôt).
    *
    * @private
    * @method _extraire
    * @param {String} page page du jeu (Ressources.php…)
    * @param {Function} extraire (document jQuery) => données sérialisables en JSON
    * @param {*} parDefaut données renvoyées si la page est inaccessible et n'a jamais été lue
    * @param {String} nom ce qui est lu, pour la progression
    * @return {Promise}
    */
    _extraire(page, extraire, parDefaut, nom = page)
    {
        const entree = SyntheseFourmiliere.lireCache()[page], progression = this._progression || null;
        if(entree && Date.now() - entree.t < SyntheseFourmiliere.DUREE_CACHE) return Promise.resolve(entree.d);
        progression?.etape(nom);
        return Promise.resolve(RequeteJeu.fetch({url : `${location.origin}/${page}`, dataType : "html", timeout : 15000, suivi : progression})).then((html) => {
            const doc = Dom.parseHtml(html);
            // réponse qui n'est pas la page attendue (session expirée, maintenance, erreur) : prise pour une page vide,
            // elle remplacerait la dernière bonne lecture par « aucune ponte » ou « 0 ouvrière »
            if(!doc.find(SyntheseFourmiliere.REPERES[page]).length) throw new Error("page du jeu illisible");
            const donnees = extraire(doc);
            SyntheseFourmiliere._garder(page, donnees);
            return donnees;
        // page illisible : la dernière lecture, même ancienne, vaut mieux que rien
        }).catch(() => entree ? entree.d : parDefaut).finally(() => progression?.avancer());
    }
    // pseudo du joueur connecté, auquel le cache de l'onglet est lié
    static _pseudo()
    {
        return typeof monProfil !== "undefined" && monProfil ? String(monProfil.pseudo).trim().toLowerCase() : "";
    }
    /**
    * Données gardées pour la session, par page du jeu : {page : {t : date de lecture, d : données}}.
    *
    * @static
    * @method lireCache
    * @return {Object}
    */
    static lireCache()
    {
        try{
            const cache = JSON.parse(sessionStorage.getItem(SyntheseFourmiliere.CLE_CACHE)) || {};
            // autre compte dans le même onglet : ses pontes et ses niveaux ne sont pas ceux du joueur
            return cache._pseudo === SyntheseFourmiliere._pseudo() ? cache : {};
        }catch(e){ return {}; }
    }
    /**
    * Périme les données gardées pour une page du jeu (appelé quand on la visite) : elles seront relues, mais restent
    * affichées en attendant.
    *
    * @static
    * @method oublierPage
    * @param {String} page page du jeu (Reine.php…)
    */
    static oublierPage(page)
    {
        const cache = SyntheseFourmiliere.lireCache();
        if(!cache[page]) return;
        cache[page].t = 0;
        sessionStorage.setItem(SyntheseFourmiliere.CLE_CACHE, JSON.stringify(cache));
    }
    /**
    * Ouvrières affectées à la récolte (Ressources.php), ajoutées à la production lue sur la page courante.
    *
    * @method chargerDonneesRessources
    * @return {Promise<Object>}
    */
    chargerDonneesRessources()
    {
        // ouvrières déjà connues (aperçu) gardées pendant la lecture : elles ne repassent pas à 0
        const {ouvrieresNourriture, ouvrieresMateriaux} = this.donneesRessources || {};
        this.analyserProductionLocale();
        if(ouvrieresNourriture !== undefined) this.donneesRessources = {...this.donneesRessources, ouvrieresNourriture, ouvrieresMateriaux};
        // champs du jeu : chiffres, éventuellement séparés par des espaces
        const entier = (champ) => parseInt(String(champ.val() || "").replace(/\D/g, "")) || 0;
        return this._extraire("Ressources.php", (page) => {
            // la même page donne les chasses en cours à l'onglet Armée
            try{ TroupesDehors.retenirRessources(page); }catch(erreur){ console.warn("Allianzzz : chasses de la page Ressources non retenues", erreur); }
            return {ouvrieresNourriture : entier(page.find("#RecolteNourriture")), ouvrieresMateriaux : entier(page.find("#RecolteMateriaux"))};
        }, {}, "Ressources").then((ouvrieres) => {
            this.donneesRessources = {...this.donneesRessources, ...ouvrieres};
            return this.donneesRessources;
        });
    }
    /**
    * Pontes en cours (Reine.php) : {rang : {unites, garnison, temps_requis, temps_restant}}.
    *
    * @method chargerDonneesReine
    * @return {Promise<Object>}
    */
    chargerDonneesReine()
    {
        return this._extraire("Reine.php", (page) => {
            const pontes = {};
            page.find(".tableau_leger tr").each((e, ligne) => {
                if(e > 0){
                    const td = $(ligne).find("td");
                    pontes[e] = {
                        unites : td.eq(0).text().trim(),
                        garnison : td.eq(1).text().trim(),
                        temps_requis : td.eq(2).text().trim(),
                        temps_restant : td.eq(3).text().trim()
                    };
                }
            });
            return pontes;
        }, {}, "Reine").then((pontes) => this.donneesReine = pontes);
    }
    /**
    * Constructions (construction.php).
    *
    * @method chargerDonneesConstruction
    * @return {Promise<Object>} {encours : {encours, fin_encours}, liste : [{titre, niveau, infos}]}
    */
    chargerDonneesConstruction()
    {
        return this._chargerAmeliorations("construction.php", " se termine dans : ", "Constructions").then((d) => this.donneesConstruction = d);
    }
    /**
    * Recherches (laboratoire.php), présentées dans le jeu comme les constructions.
    *
    * @method chargerDonneesRecherche
    * @return {Promise<Object>} {encours : {encours, fin_encours}, liste : [{titre, niveau, infos}]}
    */
    chargerDonneesRecherche()
    {
        return this._chargerAmeliorations("laboratoire.php", " terminé dans: ", "Laboratoire").then((d) => this.donneesRecherche = d);
    }
    /**
    * @private
    * @method _chargerAmeliorations
    * @param {String} page construction.php ou laboratoire.php
    * @param {String} separateur texte entre le nom de l'évolution en cours et sa durée restante
    */
    _chargerAmeliorations(page, separateur, nom)
    {
        return this._extraire(page, (doc) => ({
            encours : SyntheseFourmiliere.parserDateFin(doc.find("nav#menu").nextAll("strong").text(), separateur),
            liste : doc.find(".desciption_amelioration").map((e, bloc) => {
                const br = $(bloc).find(".pas_sur_telephone br").get(0);
                return {
                    titre : $(bloc).find("H2").text(),
                    niveau : parseInt($(bloc).find(".niveau_amelioration").text().split(" ")[1]),
                    infos : br && br.nextSibling ? br.nextSibling.nodeValue : ""
                };
            }).get()
        }), {encours : {encours : "", fin_encours : ""}, liste : []}, nom);
    }
    /**
    * Évolution en cours : « - Nom<separateur>1J 2H 3m 4s reste… » → nom et date de fin (jj/mm/aaaa hh:mm).
    * La durée est lue par Temps.timeToInt (seuls les éléments « nombre + J, H, m ou s » sont gardés).
    *
    * @static
    * @method parserDateFin
    * @param {String} texte ligne de la page
    * @param {String} separateur texte entre le nom et la durée
    * @return {Object} {encours, fin_encours}, vides si rien n'est en cours
    */
    static parserDateFin(texte, separateur)
    {
        if(!texte) return {encours : "", fin_encours : ""};
        const [debut, suite] = texte.split(separateur),
            duree = (suite || "").split("reste")[0].split(" ").filter((element) => /^\d+[JHms]$/i.test(element)).join(" "),
            fin = new Date(Date.now() + Temps.timeToInt(duree) * 1000);
        return {
            encours : debut.replace("- ", ""),
            fin_encours : fin.toLocaleString("fr-FR", {year : "numeric", month : "2-digit", day : "2-digit", hour : "2-digit", minute : "2-digit"})
        };
    }
    /**
    * Données publiques du joueur connecté, lues dans l'export de l'API Fourmizzz ({} si indisponibles).
    *
    * @method chargerDonneesJoueur
    * @return {Promise<Object>}
    */
    async chargerDonneesJoueur()
    {
        let joueur = null;
        try{
            joueur = await ApiFourmizzz.joueur(monProfil.pseudo);
        }catch(erreur){
            console.warn("Allianzzz : impossible de charger les données du joueur depuis l'API Fourmizzz :", erreur);
        }
        // API muette : les informations déjà connues restent affichées, sans être enregistrées de nouveau
        this.joueurLu = !!joueur;
        if(!joueur) return this.donneesJoueur = this.donneesJoueur || {};
        const etats = [];
        if(joueur.isBanned) etats.push("Banni");
        if(joueur.onHoliday) etats.push("En vacances");
        if(joueur.masterPlayerId){
            const colonisateur = await ApiFourmizzz.joueurParId(joueur.masterPlayerId).catch(() => null);
            etats.push("Colonisé" + (colonisateur ? " par " + colonisateur.pseudo : ""));
        }
        const donnees = {
            alliance : joueur.alliance || "",
            etat : etats.length ? etats.join(", ") : "Normal",
            colonies : String(await ApiFourmizzz.nombreColonies(joueur.id).catch(() => "N/A")),
            x : joueur.x,
            y : joueur.y,
            terrain : numeral(joueur.field).format() + " cm²",
            fourmilière : numeral(joueur.buildingScore).format(),
            technologie : numeral(joueur.technologyScore).format(),
            combat : numeral(joueur.trophyScore).format() + " (trophées)"
        };
        SyntheseFourmiliere._garder(SyntheseFourmiliere.CLE_JOUEUR, donnees);
        return this.donneesJoueur = donnees;
    }
    /**
    * Ressources lues sur la page courante (fourmiliere.php) : stocks et remplissage de la boîte d'infos,
    * production de l'infobulle du terrain (totaux par Production.productionParJour, détail par detailInfobulle).
    * Sans infobulle, la production est inconnue (productionConnue faux) ; sans boîte d'infos non plus, {}.
    *
    * @method analyserProductionLocale
    */
    analyserProductionLocale()
    {
        try{
            const boite = $("#tableau_boite_info"), totaux = Production.productionParJour(), detail = totaux ? SyntheseFourmiliere.detailInfobulle() : null;
            if(!detail && !boite.length){
                this.donneesRessources = {};
                return this;
            }
            const stock = (i) => parseInt(boite.find(".texte_ligne_boite_info").eq(i).text().replace(/[\s,]/g, "")) || 0,
                remplissage = (jauge) => parseFloat((boite.find(jauge).attr("style") || "").replace("width:", "").replace(";", "").replace("%", "")) || 0;
            this.donneesRessources = {
                stockNourriture : stock(1),
                stockMateriaux : stock(2),
                pourcentageNourriture : remplissage(".jauge_nourriture"),
                pourcentageMateriaux : remplissage(".jauge_materiaux"),
                totalProductionNourriture : detail ? totaux.nourriture : 0,
                totalProductionMateriaux : detail ? totaux.materiaux : 0,
                productionRecolteNourriture : detail ? detail.recolteNourriture : 0,
                productionRecolteMateriaux : detail ? detail.recolteMateriaux : 0,
                productionChampignonniere : detail ? detail.champignonniere : 0,
                consommationTroupes : detail ? detail.consommation : 0,
                autresNourriture : detail ? detail.autresNourriture : 0,
                autresMateriaux : detail ? detail.autresMateriaux : 0,
                nombreOuvrieres : parseInt($("#nb_ouvrieres").text()) || 0,
                productionConnue : !!detail
            };
        }catch(erreur){
            this.donneesRessources = {};
        }
        return this;
    }
    /**
    * Lignes de l'infobulle du terrain que Production.productionParJour ne renvoie pas, lues d'après leur libellé
    * (« Terrain », « Champignon… », « Armée ») : une ligne absente vaut 0, une ligne inconnue (tribut d'une
    * colonie…) est comptée dans « autres », pour que les lignes retombent toujours sur le total du jeu.
    *
    * @static
    * @method detailInfobulle
    * @return {Object|null} {recolteNourriture, recolteMateriaux, champignonniere, consommation (sans signe),
    *                        autresNourriture, autresMateriaux (avec signe)}
    */
    static detailInfobulle()
    {
        const lignes = Production.lignesInfobulle();
        if(!lignes || !lignes.toArray().some((tr) => $(tr).text().includes("Total par Jour"))) return null;
        const detail = {recolteNourriture : 0, recolteMateriaux : 0, champignonniere : 0, consommation : 0, autresNourriture : 0, autresMateriaux : 0},
            valeur = (tr, colonne) => parseInt($(tr).find("td").eq(colonne).text().replace(/[^\d-]/g, "")) || 0;
        lignes.each((i, tr) => {
            const libelle = $(tr).find("td").first().text().trim();
            if(!libelle || libelle.includes("Total par Jour")) return;
            if(libelle === "Terrain"){
                detail.recolteNourriture += valeur(tr, 1);
                detail.recolteMateriaux += valeur(tr, 2);
            }else if(libelle.startsWith("Champignon"))
                detail.champignonniere += valeur(tr, 1);
            else if(libelle === "Armée")
                detail.consommation += Math.abs(valeur(tr, 1));
            else{
                detail.autresNourriture += valeur(tr, 1);
                detail.autresMateriaux += valeur(tr, 2);
            }
        });
        return detail;
    }

    // ========================================
    // CALCULS
    // ========================================

    /**
    * Bilan quotidien des ressources. Une valeur que la page ne donne pas vaut null (affichée « ? ») :
    * la production du terrain et la consommation de l'armée ne sont connues que par l'infobulle du terrain.
    * Le solde est le « Total par Jour » du jeu (production moins armée, plus les autres lignes : tribut…), et
    * c'est lui qui donne le délai avant que l'entrepôt soit plein.
    *
    * @method bilanRessources
    * @return {Object} {nourriture : {...}, materiaux : {...}, champignonniere, consommation}
    */
    bilanRessources()
    {
        const r = this.donneesRessources || {}, connue = !!r.productionConnue,
            champignonniere = this.productionChampignonniere(),
            consommation = connue ? r.consommationTroupes : null,
            ressource = (stock, capacite, pourcentage, terrain, ouvrieres, production, autres, solde) => ({
                stock, capacite, pourcentage, terrain, ouvrieres, production, autres, solde,
                joursAvantPlein : SyntheseFourmiliere.joursAvantPlein(stock, capacite, solde)
            }),
            terrainN = connue ? r.productionRecolteNourriture : null,
            terrainM = connue ? r.productionRecolteMateriaux : null,
            nourriture = ressource(Jeu.nourriture, this.capaciteNourriture(), this.pourcentageNourriture(), terrainN, r.ouvrieresNourriture || 0,
                terrainN === null ? null : terrainN + champignonniere, connue ? r.autresNourriture || 0 : null, connue ? r.totalProductionNourriture : null),
            materiaux = ressource(Jeu.materiaux, this.capaciteMateriaux(), this.pourcentageMateriaux(), terrainM, r.ouvrieresMateriaux || 0,
                terrainM, connue ? r.autresMateriaux || 0 : null, connue ? r.totalProductionMateriaux : null);
        return {nourriture, materiaux, champignonniere, consommation};
    }
    /**
    * Jours avant que l'entrepôt soit plein au solde quotidien donné.
    *
    * @static
    * @method joursAvantPlein
    * @return {Number|null} 0 si l'entrepôt est déjà plein, Infinity s'il ne se remplit pas, null si le solde est inconnu
    */
    static joursAvantPlein(stock, capacite, solde)
    {
        if(capacite > 0 && stock >= capacite) return 0;
        if(solde === null || !(capacite > 0)) return null;
        return solde > 0 ? (capacite - stock) / solde : Infinity;
    }
    /**
    * Production quotidienne de la champignonnière : celle de l'infobulle, sinon celle de son niveau (Couts).
    *
    * @method productionChampignonniere
    * @return {Integer}
    */
    productionChampignonniere()
    {
        if(this.donneesRessources?.productionConnue) return this.donneesRessources.productionChampignonniere;
        return Couts.productionChampignonniere(monProfil.niveauConstruction[CONSTR.CHAMPIGNONNIERE] || 0);
    }
    /**
    * Capacité de l'entrepôt de nourriture : celle de son niveau (formule du jeu), sinon déduite du stock et du
    * remplissage de la boîte d'infos (approximative : le jeu arrondit ce remplissage au pourcent).
    *
    * @method capaciteNourriture
    * @return {Integer} 0 si le niveau est inconnu (plutôt qu'une capacité fausse)
    */
    capaciteNourriture()
    {
        return this._capacite(this.donneesRessources?.stockNourriture, this.donneesRessources?.pourcentageNourriture, CONSTR.ENTREPOT_NOURRITURE);
    }
    /**
    * Capacité de l'entrepôt de matériaux (voir capaciteNourriture).
    *
    * @method capaciteMateriaux
    * @return {Integer}
    */
    capaciteMateriaux()
    {
        return this._capacite(this.donneesRessources?.stockMateriaux, this.donneesRessources?.pourcentageMateriaux, CONSTR.ENTREPOT_MATERIAUX);
    }
    /**
    * @private
    * @method _capacite
    */
    _capacite(stock, pourcentage, construction)
    {
        const niveau = parseInt(monProfil.niveauConstruction[construction]);
        if(Number.isInteger(niveau) && niveau >= 0) return Couts.capaciteEntrepot(niveau);
        return pourcentage > 0 && stock > 0 ? Math.round(stock / (pourcentage / 100)) : 0;
    }
    /**
    * Remplissage de l'entrepôt de nourriture (%) : stock / capacité, sinon celui (arrondi) de la boîte d'infos.
    *
    * @method pourcentageNourriture
    * @return {Number}
    */
    pourcentageNourriture()
    {
        return this._pourcentage(Jeu.nourriture, this.capaciteNourriture(), this.donneesRessources?.pourcentageNourriture);
    }
    /**
    * Remplissage de l'entrepôt de matériaux (%), voir pourcentageNourriture.
    *
    * @method pourcentageMateriaux
    * @return {Number}
    */
    pourcentageMateriaux()
    {
        return this._pourcentage(Jeu.materiaux, this.capaciteMateriaux(), this.donneesRessources?.pourcentageMateriaux);
    }
    /**
    * @private
    * @method _pourcentage
    */
    _pourcentage(stock, capacite, affiche)
    {
        if(capacite > 0 && stock >= 0) return Math.min(100, (stock / capacite) * 100);
        return affiche > 0 ? affiche : 0;
    }
    /**
    * Somme des niveaux de recherche connus.
    *
    * @method niveauTechnologique
    * @return {Integer}
    */
    niveauTechnologique()
    {
        return monProfil.niveauRecherche.reduce((total, niveau) => total + Math.max(0, niveau || 0), 0); // -1 : niveau inconnu
    }
    /**
    * Somme des niveaux de construction connus.
    *
    * @method niveauConstruction
    * @return {Integer}
    */
    niveauConstruction()
    {
        return monProfil.niveauConstruction.reduce((total, niveau) => total + Math.max(0, niveau || 0), 0); // -1 : niveau inconnu
    }
    /**
    * Données réellement lues (et non calculées), pour le message sous la synthèse.
    *
    * @method donneesReelles
    * @return {Array} libellés
    */
    donneesReelles()
    {
        const r = this.donneesRessources || {}, liste = [];
        if(r.productionChampignonniere > 0) liste.push("Champignonnière");
        if(r.productionRecolteNourriture > 0 || r.productionRecolteMateriaux > 0) liste.push("Production terrain");
        if(r.consommationTroupes > 0) liste.push("Consommation troupes");
        if(r.totalProductionNourriture > 0 || r.totalProductionMateriaux > 0) liste.push("Totaux production");
        if(r.ouvrieresNourriture > 0 || r.ouvrieresMateriaux > 0) liste.push("Ouvrières affectées");
        if(this.donneesReine && Object.keys(this.donneesReine).length > 0) liste.push("Ponte de la reine");
        if(this.donneesConstruction?.liste?.length > 0) liste.push("Constructions");
        if(this.donneesRecherche?.liste?.length > 0) liste.push("Recherches");
        if(this.donneesJoueur && Object.keys(this.donneesJoueur).length > 0) liste.push("Informations détaillées du joueur");
        return liste;
    }

    // ========================================
    // ENREGISTREMENT
    // ========================================

    /**
    * Reporte dans le profil (monProfil, puis Joueur.sauvegarder) ce que la synthèse a lu, si l'API a répondu :
    * niveaux (seulement les listes complètes : une liste vide ou partielle effacerait les niveaux connus),
    * coordonnées, et informations descriptives (alliance, état, colonies, combat). Terrain, fourmilière et
    * technologie sont des chaînes formatées ici : elles écraseraient les valeurs numériques du profil.
    *
    * @method sauvegarder
    * @return {SyntheseFourmiliere}
    */
    sauvegarder()
    {
        try{
            if(!this.joueurLu || !this.donneesJoueur || !Object.keys(this.donneesJoueur).length) return this;
            const constructions = this.donneesConstruction?.liste?.map((item) => item.niveau),
                recherches = this.donneesRecherche?.liste?.map((item) => item.niveau),
                complements = {};
            if(constructions && constructions.length === CONSTRUCTION.length) monProfil.niveauConstruction = constructions;
            if(recherches && recherches.length === RECHERCHE.length) monProfil.niveauRecherche = recherches;
            if(Number.isFinite(this.donneesJoueur.x) && Number.isFinite(this.donneesJoueur.y)){
                monProfil.x = this.donneesJoueur.x;
                monProfil.y = this.donneesJoueur.y;
            }
            for(const cle of ["alliance", "etat", "colonies", "combat"])
                if(cle in this.donneesJoueur) complements[cle] = this.donneesJoueur[cle];
            complements.timestampDetaillees = new Date().toISOString();
            monProfil.sauvegarder(complements);
        }catch(erreur){
            console.warn("Allianzzz : erreur lors de la mise à jour des données du joueur :", erreur);
        }
        return this;
    }
}
SyntheseFourmiliere.CLE_CACHE = "allianzzz_synthese";
SyntheseFourmiliere.DUREE_CACHE = 120000;
SyntheseFourmiliere.PAGES = ["Ressources.php", "Reine.php", "construction.php", "laboratoire.php"];
// informations de l'API gardées avec celles des pages
SyntheseFourmiliere.CLE_JOUEUR = "joueur";
// ce qui prouve qu'une réponse est bien la page du jeu demandée
SyntheseFourmiliere.REPERES = {"Ressources.php" : "#RecolteNourriture", "Reine.php" : "form[action='Reine.php'], .tableau_leger", "construction.php" : ".desciption_amelioration", "laboratoire.php" : ".desciption_amelioration"};

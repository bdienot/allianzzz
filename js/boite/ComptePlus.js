/*
 * boite/ComptePlus.js
 * Boîte Compte+ : suivi des évolutions en cours (ponte, constructions, recherches, attaques, convois, chasses).
 * Hraesvelg
 **********************************************************************/
/**
* Creer la boite compte plus.
*
* @class BoiteComptePlus
* @constructor
*/
class BoiteComptePlus
{
    constructor()
    {
        // attributs de la classe (accesseurs ponte, startPonte… définis en fin de fichier)
        for(const cle of BoiteComptePlus.CLES_SAUVEGARDE)
            this["_" + cle] = BoiteComptePlus.LISTES.includes(cle) ? [] : (cle === "construction" || cle === "recherche" ? "" : 0);
        // on charge les données depuis le storage
        this.getData();
    }
    /**
    * Vrai si la liste lue sur la page diffère de celle mémorisée : autre nombre d'éléments, autre premier
    * élément (selon cle) ou autre échéance (plus d'une seconde d'écart). Évite de réécrire le stockage à chaque visite.
    */
    static aChange(memorisee, lue, cle = null)
    {
        if(!Array.isArray(memorisee) || memorisee.length !== lue.length) return true;
        return lue.some((element, i) => {
            const avant = memorisee[i];
            if(cle && String(avant[cle]) !== String(element[cle])) return true;
            return !avant["exp"] || Math.abs(moment(element["exp"]).diff(moment(avant["exp"]), "s")) > 1;
        });
    }
    /**
    * Enregistre une liste lue sur une page du jeu (pontes, attaques, convois ou chasses) si elle diffère
    * de celle mémorisée (aChange) : nouvelle liste, début du suivi (maintenant, ou 0 si la liste est vide),
    * sauvegarde puis mise à jour de sa ligne dans la boîte.
    *
    * @method enregistrer
    * @param {String} type "ponte", "attaque", "convoi" ou "chasse" (BoiteComptePlus.LISTES)
    * @param {Array} liste éléments lus sur la page, chacun avec son échéance exp
    * @param {String} cle propriété comparée sur chaque élément (aChange), ou null
    */
    enregistrer(type, liste, cle = null)
    {
        if(!BoiteComptePlus.aChange(this["_" + type], liste, cle)) return this;
        const suffixe = type.charAt(0).toUpperCase() + type.slice(1);
        this["_" + type] = liste;
        this["_start" + suffixe] = liste.length ? moment() : 0;
        return this.sauvegarder()["maj" + suffixe]();
    }
    /**
    * Récupére les données mémorisées (une valeur vide garde la valeur par défaut).
    *
    * @method getData
    */
    getData()
    {
        let data = Donnees.lireStockage(STOCKAGE.EVOLUTION, {});
        for(const cle of BoiteComptePlus.CLES_SAUVEGARDE)
            if(data[cle]) this["_" + cle] = data[cle];
        return this;
    }
    /**
    * Données à sauvegarder : les valeurs non vides, dans l'ordre de CLES_SAUVEGARDE.
    */
    toJSON()
    {
        let data = {};
        for(const cle of BoiteComptePlus.CLES_SAUVEGARDE){
            const valeur = this["_" + cle];
            if(Array.isArray(valeur) ? valeur.length : valeur) data[cle] = valeur;
        }
        return data;
    }
    /**
    * Sauvegarde les évolutions suivies, sans écrire si le stockage les contient déjà telles quelles.
    */
    sauvegarder()
    {
        // Préserver les données existantes ajoutées par page/Fourmiliere.js
        const brut = localStorage.getItem(STOCKAGE.EVOLUTION);
        let dataExistantes = {};
        try{ dataExistantes = JSON.parse(brut) || {}; }catch(e){}
        // les clés gérées par cette boîte sont réécrites intégralement : une évolution terminée (valeur vide,
        // omise par toJSON) ne doit pas être restaurée depuis l'ancienne sauvegarde, sinon elle est recomptée à chaque page
        for(const cle of BoiteComptePlus.CLES_SAUVEGARDE) delete dataExistantes[cle];
        // Fusionner les données (données existantes + nouvelles données de ComptePlus)
        const dataFinale = JSON.stringify({...dataExistantes, ...this.toJSON()});
        if(dataFinale !== brut) localStorage.setItem(STOCKAGE.EVOLUTION, dataFinale);
        return this;
    }
    /**
    * Retire les évolutions terminées (et met à jour les niveaux du profil), puis sauvegarde si besoin.
    */
    verifierDonnees()
    {
        const maintenant = Date.now();
        // si la construction est fini
        if(this._construction && moment(this._expConstruction).valueOf() < maintenant){
            // on met à jour le niveau de la construction
            let index = CONSTRUCTION.findIndex((elt) => {return this._construction.toLowerCase().includes(elt.toLowerCase());});
            if(index >= 0) monProfil.niveauConstruction[index]++;
            monProfil.sauvegarder();
            // si la construction est une evolution de ponte, on met a jour les pontes
            if(this._construction.includes("Couveuse") || this._construction.includes("Solarium"))
                this.recalculeTempsPonte();
            this._startConstruction = 0;
            this._expConstruction = 0;
            this._construction = "";
        }
        // si la recherche est fini
        if(this._recherche && moment(this._expRecherche).valueOf() < maintenant){
            // on met à jour le niveau de la recherche
            let index = RECHERCHE.findIndex((elt) => {return this._recherche.toLowerCase().includes(elt.toLowerCase());});
            if(index >= 0) monProfil.niveauRecherche[index]++;
            monProfil.sauvegarder();
            // si la recherche est une evolution de ponte, on met a jour les pontes
            if(this._recherche.includes("Technique de ponte"))
                this.recalculeTempsPonte();
            this._expRecherche = 0;
            this._startRecherche = 0;
            this._recherche = "";
        }
        // pontes, attaques, convois et chasses finis
        for(const cle of BoiteComptePlus.LISTES){
            const liste = this["_" + cle];
            for(let i = liste.length ; i-- ; )
                if(moment(liste[i].exp).valueOf() < maintenant)
                    liste.splice(i, 1);
            if(!liste.length) this["_start" + cle.charAt(0).toUpperCase() + cle.slice(1)] = 0;
        }
        return this.sauvegarder();
    }
    recalculeTempsPonte()
    {
        this._ponte.forEach((ponte) => {ponte.exp = moment().add(Math.round((moment(ponte.exp).diff(moment()) / 1000) * 0.9), 's');});
    }
    /**
    * Affiche la boite.
    *
    * @private
    * @method afficher
    */
    afficher()
    {
        if(!Jeu.comptePlus){
            // une ligne par évolution suivie, comme la boîte du Compte+ du jeu : icône du jeu (classes mini_icone_* de
            // sa feuille de style), libellé centré, temps restant à droite ; barre de progression sous le libellé
            const ligne = ([titre, page, icone, suffixe, libelle]) => `<tr class='lien o_cpLigne' title='${titre}'><td class='o_cpIcone'><a href='${page}'><div class='${icone}'></div></a></td><td class='o_cpLibelle'><a href='${page}'><div id='o_reste${suffixe}' class='o_labelBoite'>${libelle}</div><div id='o_progress${suffixe}' class='o_cpProgress'></div></a></td><td class='o_cpTemps'><a href='${page}' id='o_temps${suffixe}' class='o_labelTempsBoite'></a></td></tr>`;
            $("#boiteComptePlus").replaceWith("<div id='boiteComptePlus' class='boite_compte_plus'><div class='titre_colonne_cliquable'><span class='titre_compte_plus'>Allianzzz " + VERSION.substring(0, 2) + "<span class='o_reduce'>" + VERSION.substring(2) + "</span></span></div><div class='contenu_boite_compte_plus'><table>"
                + BoiteComptePlus.LIGNES.map(ligne).join("")
                // Formulaire de recherche
                + "</table><form method='post' action='classementAlliance.php' id='o_rechercheBoite'><input type='text' name='requete' id='o_rechercheAlliance' placeholder='Joueur ou Alliance'/></form></div></div>");
            // Remplissage des champs
            this.verifierDonnees().majPonte().majConstruction().majRecherche().majAttaque().majConvoi().majChasse().creerBoiteAlliance();

            // Exposer l'instance pour les mises à jour
            window.boiteComptePlus = this;
            // infobulles des lignes : leur title (HTML), mis à jour avec la ligne
            Infobulle.attacher("#boiteComptePlus table tr", {position : "droite"});
            // recherche d'un joueur ou d'une alliance : suggestions au fil de la frappe, page ouverte au choix
            Autocompletion.attacher("#o_rechercheAlliance", {
                source : (terme) => Joueur.rechercher(terme).then((data) => Dom.extraitRecherche(data)),
                choisir : (suggestion) => Jeu.naviguer(suggestion.url)
            });
        }else{
            window.boiteComptePlus = this;
            this.creerBoiteAlliance();
        }
        // effet highlight si du terrain est decouvert
        const scriptConso = $("#tableau_boite_info").next().text();
        if(!scriptConso.includes("content:")) return;
        // lu hors de la page (Dom.parseHtml) : le HTML de l'infobulle n'est jamais inséré dans le document
        const tooltipConso = Dom.parseHtml("<div>" + scriptConso.split("content:")[1].split("})")[0].replace(/"/g, '').replace(/\/$/, '') + "</div>");
        if(Jeu.terrain * 48 !== numeral(tooltipConso.find("td:eq(7)").text()).value() + numeral(tooltipConso.find("td:eq(8)").text()).value() && Jeu.ouvrieres > Jeu.terrain)
            $("#boite_info_tdc .jauge").addClass("o_highlight_error");
    }
    /**
    * Boîte « Alliance » à part, sous la boîte Compte+ (celle du jeu, ou celle recréée sans Compte+) : même titre
    * et même fond que les boîtes du jeu, sans toucher au contenu de la sienne. Elle porte les membres de
    * l'alliance et le rappel des convois.
    *
    * @method creerBoiteAlliance
    */
    creerBoiteAlliance()
    {
        const compte = $("#boiteComptePlus");
        if(!compte.length) return this;
        if(!$("#o_boiteAlliance").length){
            compte.after("<div id='o_boiteAlliance' class='boite_compte_plus'><div class='titre_colonne_cliquable' data-o-href='alliance.php?Membres' role='link' tabindex='0' title='Membres de l&#39;alliance'><span id='o_titreAlliance'>Alliance</span></div>"
                + "<div class='contenu_boite_compte_plus'><div id='o_membresAlliance'></div></div></div>");
            this.surveillerPlacement();
            BoiteComptePlus.bloquerDefilementPage(document.getElementById("o_boiteAlliance"));
        }
        return this.afficherMembresAlliance();
    }
    /**
    * La molette au-dessus de la boîte Alliance ne fait jamais défiler la page : elle fait défiler la liste des
    * membres quand elle est au-dessus d'elle et qu'il y a de quoi défiler, sinon elle ne fait rien. Arrivée en haut
    * ou en bas de la liste, la page ne prend pas le relais (overscroll-behavior:contain, dans allianzzz.css).
    *
    * @static
    * @method bloquerDefilementPage
    * @param {HTMLElement} boite boîte Alliance
    */
    static bloquerDefilementPage(boite)
    {
        if(!boite) return;
        boite.addEventListener("wheel", (e) => {
            // Ctrl+molette (et pincement du pavé tactile) : zoom du navigateur, laissé tel quel
            if(e.ctrlKey) return;
            const liste = e.target instanceof Element ? e.target.closest(".o_membresListe") : null;
            if(liste && boite.contains(liste) && liste.scrollHeight > liste.clientHeight) return;
            e.preventDefault();
        }, {passive : false});
    }
    /**
    * Replace la boîte Alliance quand la boîte Compte+, la boîte Alliance ou la fenêtre changent de taille.
    *
    * @private
    * @method surveillerPlacement
    */
    surveillerPlacement()
    {
        let attente = false;
        // mesure à l'image suivante : la boîte a fini de se dessiner, et aucune boucle de ResizeObserver
        const placer = () => {
            if(attente) return;
            attente = true;
            requestAnimationFrame(() => { attente = false; this.placerBoiteAlliance(); });
        };
        window.addEventListener("resize", placer);
        if(typeof ResizeObserver === "function"){
            const observateur = new ResizeObserver(placer);
            // le conteneur des boîtes grandit aussi quand une boîte du jeu au-dessus change de taille (boîte d'infos)
            const compte = document.getElementById("boiteComptePlus");
            if(compte && compte.parentElement) observateur.observe(compte.parentElement);
            for(const e of document.querySelectorAll("#boiteComptePlus .contenu_boite_compte_plus, #o_boiteAlliance .contenu_boite_compte_plus"))
                observateur.observe(e);
        }
    }
    /**
    * Place la boîte Alliance juste sous la boîte Compte+, alignée sur elle, puis règle la hauteur de la
    * liste des membres (qui défile). Le jeu empile ses boîtes de deux façons : positionnées une à une (position
    * absolute, ancienne mise en page) ou les unes sous les autres dans une colonne (flex) ; dans la seconde, la
    * boîte Alliance entre dans la colonne, juste après le Compte+, et suit les boîtes du dessus quand elles
    * changent de taille. La liste elle s'arrête au bas de la fenêtre (les boîtes du jeu sont fixes et ne
    * défilent pas), et la boîte reste dans la partie unie de son fond (HAUTEUR_FOND : au-delà, le fond du jeu,
    * le bas d'une image commune, montre une autre partie de l'image).
    *
    * @method placerBoiteAlliance
    */
    placerBoiteAlliance()
    {
        const boite = document.getElementById("o_boiteAlliance"), compte = document.getElementById("boiteComptePlus");
        if(!boite || !compte) return this;
        const styleCompte = getComputedStyle(compte);
        if(styleCompte.position === "absolute"){
            const contenuCompte = compte.querySelector(".contenu_boite_compte_plus");
            const bas = compte.offsetTop + (contenuCompte ? contenuCompte.offsetTop + contenuCompte.offsetHeight : compte.offsetHeight);
            boite.style.position = boite.style.order = "";
            boite.style.left = compte.offsetLeft + "px";
            boite.style.top = (bas + BoiteComptePlus.ECART_BOITES) + "px";
        }else{
            // dans la colonne du jeu : même rang que le Compte+ (order ; placée après lui dans la page, elle vient
            // juste dessous), même décalage (left), écart donné par la colonne
            boite.style.position = "relative";
            boite.style.order = styleCompte.order;
            boite.style.left = styleCompte.left;
            boite.style.top = "";
        }
        const contenu = boite.querySelector(".contenu_boite_compte_plus"), liste = boite.querySelector(".o_membresListe");
        if(!contenu || !liste) return this;
        // place restante, sous la fenêtre et sous le fond : la liste grandit ou rétrécit d'autant
        const place = Math.min(window.innerHeight - BoiteComptePlus.MARGE_BAS - contenu.getBoundingClientRect().bottom,
            BoiteComptePlus.HAUTEUR_FOND - contenu.offsetHeight);
        const hauteur = Math.max(BoiteComptePlus.HAUTEUR_LISTE_MIN, Math.round(liste.clientHeight + place)) + "px";
        if(liste.style.maxHeight !== hauteur) liste.style.maxHeight = hauteur;
        return this;
    }
    /**
    * Met à jour une ligne de la boite : libellé, barre de progression, temps restant (décompté à moins d'une heure,
    * mis en valeur à moins de 10 minutes) et infobulle ; sinon le libellé « vide » si la ligne en a un.
    *
    * @private
    * @method majLigne
    * @param {String} suffixe suffixe des id de la ligne (o_resteUnite, o_tempsUnite, o_progressUnite…)
    * @param {Object} ligne {actif, libelle, debut, fin, rang (de la ligne dans le tableau), titre (infobulle), vide (html)}
    */
    majLigne(suffixe, {actif, libelle, debut, fin, rang = -1, titre = "", vide = null})
    {
        // l'élément précédent de la ligne n'est plus suivi : son compte à rebours et sa surbrillance s'arrêtent
        if(actif || vide !== null){
            Temps.arreterCompte("o_temps" + suffixe);
            $("#o_progress" + suffixe).removeClass("o_highlight_success");
        }
        if(actif){
            $("#o_reste" + suffixe).text(libelle);
            BoiteComptePlus.progression(suffixe, (moment().valueOf() - moment(debut).valueOf()) * 100 / (moment(fin).valueOf() - moment(debut).valueOf()));
            if(titre) $("#boiteComptePlus table tr:eq(" + rang + ")").attr("title", titre);
            let tempsR = moment(fin).diff(moment()) / 1000;
            $("#o_temps" + suffixe).text(Temps.shortcutTime(tempsR));
            if(tempsR <= 3600) Temps.decreaseTime(tempsR, "o_temps" + suffixe);
            if(tempsR <= 600) $("#o_progress" + suffixe).addClass("o_highlight_success");
        }else if(vide !== null){
            $("#o_reste" + suffixe).html(vide);
            $("#o_temps" + suffixe).text("");
            BoiteComptePlus.progression(suffixe, 0);
        }
        return this;
    }
    /**
    * Barre de progression d'une ligne (pourcentage borné à 0–100).
    *
    * @static
    * @param {String} suffixe suffixe de l'id de la barre (o_progressUnite…)
    * @param {Number} pourcentage
    */
    static progression(suffixe, pourcentage)
    {
        const valeur = Math.max(0, Math.min(100, Number(pourcentage) || 0)), $barre = $("#o_progress" + suffixe);
        if(!$barre.children(".o_progressValeur").length) $barre.attr({role : "progressbar", "aria-valuemin" : 0, "aria-valuemax" : 100}).append("<div class='o_progressValeur'></div>");
        $barre.attr("aria-valuenow", Math.round(valeur)).children(".o_progressValeur").css("width", valeur + "%");
        return $barre;
    }
    /**
    * Date de retour arrondie à la minute suivante, pour les infobulles.
    */
    static retour(exp)
    {
        return moment(exp).add(1, "minute").startOf("minute").format("D MMM YYYY à HH[h]mm");
    }
    /**
    * Met à jour les pontes si elles ne correspondent pas.
    *
    * @private
    * @method majPonte
    */
    majPonte()
    {
        let table = "<table>";
        this._ponte.forEach((ponte, i) => {
            let nombreU = ponte["nombre"], tempsU = TEMPS_UNITE[indiceNomUnite(ponte.unite)];
            if(i === 0) nombreU = Math.ceil((moment(ponte.exp).diff(moment()) / 1000) / (tempsU * Math.pow(0.9, monProfil.getTDP())));
            table += `<tr><td class='o_gras o_right'>${(nombreU < 1000 ? nombreU : numeral(nombreU).format("0[.]00a"))}</td><td>${Texte.echapper(ponte.unite)}</td><td>${BoiteComptePlus.retour(ponte.exp)}</td></tr>`;
        });
        return this.majLigne("Unite", {actif : this._ponte.length > 0, libelle : this._ponte.length ? this._ponte[0].unite : "", debut : this._startPonte, fin : this._ponte.length ? this._ponte[0].exp : 0,
            rang : 0, titre : table + "</table>", vide : "<span class='o_red_light'>Aucune ponte</span>"});
    }
    /**
    * Met à jour la construction en cours si elle change.
    *
    * @private
    * @method majConstruction
    */
    majConstruction()
    {
        return this.majLigne("Construction", {actif : !!this._construction, libelle : this._construction, debut : this._startConstruction, fin : this._expConstruction});
    }
    /**
    * Met à jour la recherche en cours si elle change.
    *
    * @private
    * @method majRecherche
    */
    majRecherche()
    {
        return this.majLigne("Recherche", {actif : !!this._recherche, libelle : this._recherche, debut : this._startRecherche, fin : this._expRecherche});
    }
    /**
    * Met à jour les attaques si elles ne correspondent pas.
    *
    * @private
    * @method majAttaque
    */
    majAttaque()
    {
        const titre = "<table>" + this._attaque.map((a) => `<tr><td class='o_gras'>${Texte.echapper(a.cible)}</td><td>&nbsp;</td><td>Arrivée le ${BoiteComptePlus.retour(a.exp)}</td></tr>`).join("") + "</table>";
        return this.majLigne("Attaque", {actif : this._attaque.length > 0, libelle : this._attaque.length ? this._attaque[0].cible : "", debut : this._startAttaque, fin : this._attaque.length ? this._attaque[0].exp : 0,
            rang : 4, titre, vide : "Aucune attaque"});
    }
    /**
    * Met à jour les convois si ils ne correspondent pas.
    *
    * @private
    * @method majConvoi
    */
    majConvoi()
    {
        const titre = "<table id='o_titleConvoi'>" + this._convoi.map((c) => `<tr><td>${(c.envoi ?? c.sens) ? "<img src='" + IMG_UP + "' alt='livraison'/>" : "<img src='" + IMG_DOWN + "' alt='reception'/>"}</td><td class='o_gras'>${Texte.echapper(c.cible)}</td><td>&nbsp;</td><td class="o_right">${numeral(c.nou).format("0[.]00a")} <img alt="nourritures" src="images/icone/icone_pomme.png" height="17"></td><td class="o_right">${numeral(c.mat).format("0[.]00a")} <img alt="materiaux" src="images/icone/icone_bois.png" height="17"></td><td>Arrivée le ${BoiteComptePlus.retour(c.exp)}</td></tr>`).join("") + "</table>";
        return this.majLigne("Convoi", {actif : this._convoi.length > 0, libelle : this._convoi.length ? this._convoi[0].cible : "", debut : this._startConvoi, fin : this._convoi.length ? this._convoi[0].exp : 0,
            rang : 5, titre, vide : "Aucun convoi"});
    }
    /**
    * Met à jour les chasses si elles ne correspondent pas.
    *
    * @private
    * @method majChasse
    */
    majChasse()
    {
        const total = this._chasse.reduce((somme, c) => somme + c.quantite, 0),
            titre = "<table>" + this._chasse.map((c) => `<tr><td><span class="o_gras">${numeral(c.quantite).format()}</span> cm²</td><td>Retour le ${BoiteComptePlus.retour(c.exp)}</td></tr>`).join("") + "</table>";
        return this.majLigne("Chasse", {actif : this._chasse.length > 0, libelle : numeral(total).format() + " cm²", debut : this._startChasse, fin : this._chasse.length ? this._chasse[0].exp : 0,
            rang : 3, titre, vide : "Aucune chasse"});
    }

    /**
     * Rappel des convois de l'alliance, sous les membres (CommerceConvois).
     */
    afficherRappelConvois()
    {
        const section = $("#o_membresAlliance");
        if(!section.length || typeof CommerceConvois === "undefined") return this;
        if(!$("#o_rappelConvois").length) section.after("<div id='o_rappelConvois' class='o_membres'></div>");
        CommerceConvois.afficherRappel($("#o_rappelConvois"));
        return this.placerBoiteAlliance();
    }
    /**
     * Affiche les membres d'alliance dans la boîte Alliance (titre « Alliance TAG ») ; sans alliance, la boîte est cachée.
     */
    afficherMembresAlliance()
    {
        const membres = Alliance.membresActuels();
        const section = $("#o_membresAlliance");
        // sans alliance : ni boîte, ni liste, ni invitation à la mettre à jour
        if (!Alliance.tagActuel()) {
            section.empty();
            $("#o_boiteAlliance").hide();
            return this;
        }
        $("#o_boiteAlliance").show();
        $("#o_titreAlliance").text(("Alliance " + Jeu.alliance.trim()).trim());

        if (Object.keys(membres).length === 0) {
            section.html(`
                <button class="o_membresMaj" data-o-href="alliance.php?Membres">
                    <div class='o_mini_icone_info'></div> Membres Alliance<br>
                    <small>Mise à jour nécessaire...<br>Cliquez <b>ici</b></small>
                </button>
                <button class="o_membresMajIci" data-o-action="majMembresAlliance">
                    Mettre à jour depuis cette page
                </button>
            `);
            return this.afficherRappelConvois();
        }

        let html = `
            <div class="o_membres">
            <div class="o_membresListe">
        `;

        // entrepôt et version de l'extension de chaque joueur, d'après le sujet du stockage gardé dans le navigateur (sans requête)
        let fiches = new Map();
        try { if (typeof ForumConvois !== "undefined") fiches = ForumConvois.fichesConnues(); } catch (e) {}
        const entier = (n) => numeral(n).format("0,0"), maintenant = Date.now(),
            // capacité sur trois chiffres au plus, sans espace, pour tenir sur la ligne : 39,3M ; 139M
            court = (n) => n >= 1000 ? numeral(n).format(n / Math.pow(1000, Math.floor(Math.log10(n) / 3)) >= 100 ? "0a" : "0.0a") : entier(n),
            icone = (fichier, nom) => `<img src="images/icone/${fichier}" alt="${nom}" class="o_membreRessource" height="9">`;
        let mien = null;
        try {
            const bois = Chaine.entrepot(CONSTR.ENTREPOT_MATERIAUX), nourriture = Chaine.entrepot(CONSTR.ENTREPOT_NOURRITURE);
            if (bois) mien = {...bois, nourriture, date : maintenant};
        } catch (e) {}
        $.each(membres, (pseudo, membre) => {
            // entrepôts : rien pour un joueur sans stockage publié, « ancienne » si sa publication a plus de Chaine.DUREE_FICHE
            // le joueur lui-même : ses entrepôts de l'instant, lus dans la page, qu'il ait publié son stockage ou non
            const fiche = pseudo === monProfil.pseudo && mien ? mien : fiches.get(String(pseudo).toLowerCase()), ancienne = !!fiche && maintenant - fiche.date > Chaine.DUREE_FICHE,
                detail = !fiche ? "" : `Entrepôt de bois : ${entier(fiche.capacite)} (${entier(fiche.libre)} libres)`
                    + (fiche.nourriture ? ` ; de nourriture : ${entier(fiche.nourriture.capacite)} (${entier(fiche.nourriture.libre)} libres)` : "")
                    + ` ; publié le ${Chaine.dateHeureParis(fiche.date)}`,
                entrepot = !fiche ? "" : `<span class="o_membreEntrepot${ancienne ? " o_membreAncienne" : ""}" title="${Texte.echapper(detail)}">${ancienne ? "ancienne"
                    : icone("icone_bois.gif", "Bois") + Texte.echapper(court(fiche.capacite)) + (fiche.nourriture ? " " + icone("icone_pomme.gif", "Nourriture") + Texte.echapper(court(fiche.nourriture.capacite)) : "")}</span>`;
            // terrain du joueur et portées : ceux de l'instant, pas ceux de la dernière lecture de la liste
            const portee = Alliance.portee(pseudo, membre);
            const classes = ["o_membre", BoiteComptePlus.CLASSES_ETAT[membre.etat] || "", pseudo === monProfil.pseudo ? "o_membreMoi" : "", portee.attaque ? "o_membreAttaque" : ""].filter((c) => c).join(" ");
            html += `
                <button title="${Texte.echapper(pseudo)}" data-o-href="Membre.php?Pseudo=${encodeURIComponent(pseudo)}" class="${classes}">
                    <span class="o_membrePseudo">
                        ${pseudo === monProfil.pseudo ? "" : `<span class="o_membreEcrire" data-o-href="messagerie.php?defaut=Ecrire&amp;destinataire=${encodeURIComponent(pseudo)}" title="Envoyer un message à ${Texte.echapper(pseudo)}"><svg viewBox="0 0 20 14" width="13" height="9" role="img" aria-label="Envoyer un message"><rect x="0.75" y="0.75" width="18.5" height="12.5" rx="1.5"/><path d="M1.5 1.5 10 8l8.5-6.5"/></svg></span>`}${Texte.echapper(pseudo.toUpperCase())}
                        <span class="o_membreIcones">${pseudo === monProfil.pseudo ? "" : (portee.attaque ? BoiteComptePlus.iconeAttaquable(membre) : BoiteComptePlus.IMG_NON_ATTAQUABLE) + (portee.defense ? BoiteComptePlus.IMG_MENACE : BoiteComptePlus.IMG_SANS_MENACE)}</span>
                    </span><br>
                    <span class="o_membreTechno"><span title="Technologie">T ${Texte.echapper(Texte.texteDe(membre.technologie) || "?")}</span> · <span title="Fourmilière">F ${Texte.echapper(Texte.texteDe(membre.fourmiliere) || "?")}</span></span>
                    ${membre.colo ? BoiteComptePlus.IMG_COLONISE : ""}<span class="o_membreRang">${Texte.echapper(Texte.texteDe(membre.rang))}</span><br>
                    <span class="o_membreLigne3">
                        <span class="o_membreTerrain" title="Terrain : ${Texte.echapper(portee.exact || "?")} cm²">${Texte.echapper(portee.terrain || "?")} cm²</span>
                        ${entrepot}
                    </span>
                </button>
            `;
        });

        html += "</div></div>";
        // la liste garde sa position de défilement : quand elle est redessinée (membres relus), et d'une page du jeu à
        // l'autre (position gardée dans l'onglet)
        const lire = () => { try { return parseInt(sessionStorage.getItem(BoiteComptePlus.CLE_DEFILEMENT), 10) || 0; } catch (e) { return 0; } };
        const ancienne = section.find(".o_membresListe"), defilement = ancienne.length ? ancienne.scrollTop() || 0 : lire();
        section.html(html);
        const liste = section.find(".o_membresListe");
        if(defilement){
            liste.scrollTop(defilement);
            // redonnée une fois la boîte placée : une liste pas encore mise en page ne défile pas
            setTimeout(() => { if(!liste.scrollTop()) liste.scrollTop(defilement); }, 0);
        }
        liste.on("scroll", () => { try { sessionStorage.setItem(BoiteComptePlus.CLE_DEFILEMENT, Math.round(liste.scrollTop())); } catch (e) {} });
        return this.afficherRappelConvois();
    }
}
BoiteComptePlus.CLES_SAUVEGARDE = ["ponte", "startPonte", "construction", "expConstruction", "startConstruction", "recherche", "expRecherche", "startRecherche", "attaque", "startAttaque", "convoi", "startConvoi", "chasse", "startChasse"];
BoiteComptePlus.LISTES = ["ponte", "attaque", "convoi", "chasse"];
// position de défilement de la liste des membres, gardée dans l'onglet d'une page à l'autre
BoiteComptePlus.CLE_DEFILEMENT = "allianzzz_membresDefilement";
// lignes du tableau : [infobulle, page, icône, suffixe des id, libellé initial] ; l'ordre fixe le rang utilisé par majLigne
BoiteComptePlus.LIGNES = [
    ["Aller sur Reine", "Reine.php", "mini_icone_ponte", "Unite", ""],
    ["Aller sur Construction", "construction.php", "mini_icone_construction", "Construction", "Aucune construction"],
    ["Aller sur Laboratoire", "laboratoire.php", "mini_icone_recherche", "Recherche", "Aucune recherche"],
    ["Aller sur Ressource", "Ressources.php", "mini_icone_chasse", "Chasse", ""],
    ["Aller sur Armée", "Armee.php", "mini_icone_attaque", "Attaque", ""],
    ["Aller sur Convoi", "commerce.php", "mini_icone_convoi", "Convoi", ""]
];
// icônes de portée des membres : celles de la page des membres de l'alliance du jeu
BoiteComptePlus.IMG_ATTAQUABLE = "<img src='images/icone/icone_degat_attaque.gif' class='o_membreIcone' alt='Attaquable' title='Attaquable : à votre portée' width='14' height='14'/>";
/**
 * Icône « Attaquable » : comme sur la page des membres, un clic ouvre l'attaque de ce membre
 * (lien relevé sur la page des membres ; sans lui, l'icône reste une simple image).
 */
BoiteComptePlus.iconeAttaquable = (membre) => /^ennemie\.php\?Attaquer=\d+&lieu=\d+$/.test(membre.lienAttaque || "")
    ? `<span class='o_membreAttaquer' data-o-href='${membre.lienAttaque}' title='Attaquer cette Fourmilière'>${BoiteComptePlus.IMG_ATTAQUABLE.replace(/ title='[^']*'/, "")}</span>`
    : BoiteComptePlus.IMG_ATTAQUABLE;
// membre colonisé : icône d'alerte de la page des membres du jeu
// épées grisées : les deux épées sont toujours là, en gris clair quand elles ne s'appliquent pas
BoiteComptePlus.IMG_NON_ATTAQUABLE = "<img src='images/icone/icone_degat_attaque.gif' class='o_membreIcone o_membreIconeGrise' alt='' title='Pas attaquable : hors de votre portée' width='14' height='14'/>";
BoiteComptePlus.IMG_SANS_MENACE = "<img src='images/icone/icone_degat_defense.gif' class='o_membreIcone o_membreIconeGrise' alt='' title='Ne peut pas vous attaquer : vous êtes hors de sa portée' width='14' height='14'/>";
BoiteComptePlus.IMG_COLONISE = "<img src='images/attention.gif' class='o_membreColo' alt='Colonisé' title='Colonisé' width='12' height='12'/>";
BoiteComptePlus.IMG_MENACE = "<img src='images/icone/icone_degat_defense.gif' class='o_membreIcone' alt='Peut vous attaquer' title='Peut vous attaquer : vous êtes à sa portée' width='14' height='14'/>";
// boîte Alliance : hauteur de la partie unie du fond des boîtes du jeu, hauteur minimale de la liste des membres,
// écart avec la boîte Compte+ et marge laissée au bas de la fenêtre
BoiteComptePlus.HAUTEUR_FOND = 450;
BoiteComptePlus.HAUTEUR_LISTE_MIN = 100;
BoiteComptePlus.ECART_BOITES = 5;
BoiteComptePlus.MARGE_BAS = 10;
// bordure des membres selon leur état
BoiteComptePlus.CLASSES_ETAT = {"Actif" : "o_etatActif", "Inactif depuis 3 jours" : "o_etatInactif3", "Inactif depuis 10 jours" : "o_etatInactif10", "Vacances" : "o_etatVacances", "Bannie" : "o_etatBannie"};
// accesseurs publics : boiteComptePlus.attaque, .startAttaque… lisent et écrivent _attaque, _startAttaque…
for(const cle of BoiteComptePlus.CLES_SAUVEGARDE)
    Object.defineProperty(BoiteComptePlus.prototype, cle, {
        get(){return this["_" + cle];},
        set(valeur){this["_" + cle] = valeur;},
        configurable : true
    });

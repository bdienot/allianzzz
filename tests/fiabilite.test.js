// Corrections de la révision du 31 décembre 2026 : annulations de convois jugées sur une page fraîche, page Armée relue une
// seule fois, lecture de la messagerie reprise à la page suivante, page du jeu illisible, cache de la synthèse lié au compte,
// niveaux inconnus, durée limite et écart des requêtes, recherche de la section partagée, durées sans bibliothèque.
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || path.join(__dirname, ".."));
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };

function contexte(url = "https://s4.fourmizzz.fr/fourmiliere.php", html = "<!DOCTYPE html><body><div id='pseudo'>Moi</div></body>", fichiers = [])
{
    const dom = new JSDOM(html, {runScripts : "outside-only", url}), w = dom.window, ctx = dom.getInternalVMContext();
    w.moment = require("moment"); w.numeral = require("numeral");
    w.jQuery = w.$ = require("jquery")(w);
    w.chrome = {runtime : {getURL : (p) => "chrome-extension://x/" + p, getManifest : () => ({version : "0"})}};
    require("./outils/faux_chrome_storage")(w);
    w.monProfil = {pseudo : "Moi"};
    w.charger = (liste) => {
        for(const f of liste){
            let src = fs.readFileSync(path.join(repo, f), "utf8");
            src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
            vm.runInContext(src, ctx, {filename : f});
        }
    };
    w.charger(["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Progression.js",
        "js/commun/Jeu.js", "js/donnees/couts.js", "js/service/RequeteJeu.js", ...fichiers]);
    w.RequeteJeu._derniere = 0;
    return w;
}
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
    /* ---- durées et textes --------------------------------------------------------------------- */
    {
        const w = contexte(), T = w.Temps.intToTime;
        verifier("durée : 0 → « 0 sec », éléments nuls omis", T(0) === "0 sec" && T(3725) === "1h 2m 5s" && T(3600) === "1h" && T(90061) === "1J 1h 1m 1s" && T(-65) === "1m 5s", [T(0), T(3725), T(3600), T(90061), T(-65)].join(" | "));
        verifier("durée de plus d'un an : années gardées", T(400 * 86400 + 5) === "1A 35J 5s", T(400 * 86400 + 5));
        verifier("texte sans balise : rendu tel quel ; avec balise ou entité : nettoyé", w.Texte.texteDe("12 345") === "12 345" && w.Texte.texteDe("<b>Chef</b> &amp; Co") === "Chef & Co" && w.Texte.texteDe(null) === "" && w.Texte.texteDe(7) === "7");
    }
    /* ---- requêtes au jeu : durée limite et écart ------------------------------------------------ */
    {
        const w = contexte(), R = w.RequeteJeu, appels = [];
        R.DELAI_MINIMAL = 60;
        w.$.ajax = (o) => { appels.push({quand : Date.now(), limite : o.timeout}); return Promise.resolve("x"); };
        await Promise.all([R.fetch({url : "/a"}), R.fetch({url : "/b", timeout : 4000})]);
        verifier("requête sans durée limite : 20 secondes par défaut ; durée précisée gardée", appels[0].limite === 20000 && appels[1].limite === 4000, JSON.stringify(appels));
        verifier("deux requêtes : écart minimal tenu", appels[1].quand - appels[0].quand >= 55, String(appels[1].quand - appels[0].quand));
        // verrou du navigateur refusé : la requête part quand même
        w.Donnees.verrouiller = () => Promise.reject(new Error("verrou refusé"));
        await R.fetch({url : "/c"});
        verifier("verrou indisponible : requête envoyée quand même", appels.length === 3);
    }
    /* ---- synthèse : page illisible, cache lié au compte ------------------------------------------- */
    {
        const w = contexte(undefined, undefined, ["js/service/SyntheseFourmiliere.js"]), S = w.SyntheseFourmiliere;
        const reine = '<html><body><form action="Reine.php"></form><table class="tableau_leger"><tr><th>h</th></tr><tr><td>10 JSN</td><td>5</td><td>1h</td><td>30m</td></tr></table></body></html>';
        let reponse = reine, demandes = 0;
        w.$.ajax = () => { demandes++; return Promise.resolve(reponse); };
        w.RequeteJeu.DELAI_MINIMAL = 0;
        const s = Object.create(S.prototype);
        await s.chargerDonneesReine();
        verifier("page Reine lue", s.donneesReine[1] && s.donneesReine[1].unites === "10 JSN");
        const cache = JSON.parse(w.sessionStorage.getItem(S.CLE_CACHE)); cache["Reine.php"].t = 0; w.sessionStorage.setItem(S.CLE_CACHE, JSON.stringify(cache));
        reponse = "<html><body><div class='boite_connexion_titre'>Connexion</div></body></html>";
        const s2 = Object.create(S.prototype);
        await s2.chargerDonneesReine();
        verifier("session expirée : la dernière lecture reste, pas « aucune ponte »", demandes === 2 && s2.donneesReine[1] && s2.donneesReine[1].unites === "10 JSN" && S.lireCache()["Reine.php"].t === 0, JSON.stringify(s2.donneesReine));
        w.monProfil.pseudo = "Autre";
        verifier("autre compte dans le même onglet : cache ignoré", Object.keys(S.lireCache()).length === 0 && !new S().apercu().donneesReine);
        w.monProfil.pseudo = "MOI ";
        verifier("même compte (casse, espaces) : cache gardé", !!S.lireCache()["Reine.php"]);
    }
    /* ---- niveaux inconnus : pas redemandés à chaque page ------------------------------------------ */
    {
        const w = contexte(undefined, undefined, ["js/modele/Joueur.js"]), J = w.Joueur, j = Object.create(J.prototype);
        let demandes = 0;
        w.$.ajax = () => { demandes++; return Promise.resolve("<html></html>"); };
        w.RequeteJeu.DELAI_MINIMAL = 0;
        j.niveauConstruction = [-1, null, -1]; j.niveauRecherche = [3, 2];
        const premiere = j._niveauxEnregistres("niveauConstruction", "construction.php");
        await premiere;
        j.noterNiveaux();
        verifier("niveaux inconnus : page demandée, échec retenu", premiere !== null && demandes === 1 && !!w.localStorage.getItem(J.CLE_ECHEC + "niveauConstruction") && !w.localStorage.getItem(J.CLE_ECHEC + "niveauRecherche"));
        verifier("page suivante : pas redemandée", j._niveauxEnregistres("niveauConstruction", "construction.php") === null && demandes === 1);
        w.localStorage.setItem(J.CLE_ECHEC + "niveauConstruction", String(Date.now() - 11 * 60e3));
        const apres = j._niveauxEnregistres("niveauConstruction", "construction.php");
        await apres;
        verifier("dix minutes plus tard : nouvel essai", apres !== null && demandes === 2);
        j.niveauConstruction = [4, 5, 6];
        j.noterNiveaux();
        verifier("niveaux lus : échec oublié", !w.localStorage.getItem(J.CLE_ECHEC + "niveauConstruction") && j._niveauxEnregistres("niveauConstruction", "construction.php") === null);
    }
    /* ---- messagerie : analyse réservée pour quelques secondes -------------------------------------- */
    {
        const w = contexte(undefined, undefined, ["js/service/AnalyseMessagerie.js"]), A = w.AnalyseMessagerie;
        A.reserver();
        const reste = Number(w.localStorage.getItem(w.STOCKAGE.HISTORIQUE_ANALYSE)) + A.DELAI_ANALYSE - Date.now();
        verifier("analyse en cours : les autres pages attendent 20 secondes, pas 15 minutes", reste > 15000 && reste <= 20000, String(reste));
        w.$.ajax = () => Promise.resolve("<html><body><table id='table_liste_conversations'></table></body></html>");
        w.RequeteJeu.DELAI_MINIMAL = 0;
        w.localStorage.removeItem(w.STOCKAGE.HISTORIQUE_ANALYSE);
        await new A().analyserMessagerie();
        verifier("analyse allée au bout : prochaine dans 15 minutes", Date.now() - Number(w.localStorage.getItem(w.STOCKAGE.HISTORIQUE_ANALYSE)) < 2000);
    }
    /* ---- page Armée : relue une seule fois, à l'instant du chargement ------------------------------ */
    {
        const w = contexte("https://s4.fourmizzz.fr/Ressources.php", "<!DOCTYPE html><body><div id='pseudo'>Moi</div><div id='boite_tdc'></div></body>",
            ["js/modele/Armee.js", "js/service/TroupesDehors.js"]), TD = w.TroupesDehors, lectures = [];
        TD.extraireChasses = (racine, t) => { lectures.push(t); return []; };
        TD.synchroniserChasses = () => {};
        TD.CHARGEMENT = 1000;
        TD.synchroniserPage();
        TD.synchroniserPage();
        verifier("page restée ouverte : sa liste n'est lue qu'une fois, datée du chargement", lectures.length === 1 && lectures[0] === 1000, JSON.stringify(lectures));
        TD.retenirRessources(w.$("<div><div id='boite_tdc'></div></div>"), 5000);
        verifier("page Ressources lue par la synthèse : gardée pour l'onglet Armée", lectures.length === 2 && lectures[1] === 5000);
        TD.retenirRessources(w.$("<div>Connexion</div>"), 6000);
        verifier("page illisible : rien de retenu", lectures.length === 2);
    }
    /* ---- forum : recherche de la section partagée -------------------------------------------------- */
    {
        const w = contexte(undefined, undefined, ["js/service/ForumAlliance.js", "js/modele/DemandeConvoi.js", "js/service/ForumConvois.js", "js/service/Chaine.js"]), F = w.ForumConvois;
        let demandes = 0;
        w.$.ajax = async () => { demandes++; await attendre(20); return '<html><body><div id="cat_forum"><span class="forum970 categorie_forum">Convois Allianzzz</span></div></body></html>'; };
        w.RequeteJeu.DELAI_MINIMAL = 0;
        w.localStorage.setItem(F.CLE_SECTION, "970");
        const client = {}, ids = await Promise.all([new F(client).section(), new F(client).section()]);
        verifier("deux lecteurs de la même page : une seule recherche de la section", demandes === 1 && ids.join() === "970,970", demandes + " " + ids.join());
        await new F(client).section();
        verifier("section vérifiée : pas redemandée de la journée, y compris dans un autre onglet", demandes === 1 && F._recherche === null);
        w.localStorage.setItem(F.CLE_VERIFIEE, String(Date.now() - 25 * 3600e3));
        await new F(client).section();
        verifier("le lendemain : revérifiée", demandes === 2);
        // liste des sujets : demandée une fois pour deux lecteurs simultanés du même client
        let listes = 0;
        const c2 = {consulterSection : async () => { listes++; await attendre(20); return '<xjx><cmd><![CDATA[<span class="forum970 ligne_paire">Convois Allianzzz</span><form id="form_cat"><table></table></form>]]></cmd></xjx>'; }};
        const [l1, l2] = await Promise.all([new F(c2)._liste("970"), new F(c2)._liste("970")]);
        verifier("deux lecteurs : la liste des sujets demandée une seule fois", listes === 1 && l1 === l2, String(listes));
    }
    /* ---- convois : annulations jugées une fois, annulation constatée gardée ------------------------- */
    {
        const w = contexte("https://s4.fourmizzz.fr/commerce.php", undefined, ["js/service/ForumAlliance.js", "js/modele/DemandeConvoi.js", "js/service/ForumConvois.js",
            "js/service/Chaine.js", "js/service/ConvoisRecus.js", "js/page/CommerceConvois.js"]), CC = w.CommerceConvois, maintenant = Date.now();
        const passe = {id : "a", joueur : "Bob", m : 10, n : 0, fin : maintenant - 60000};
        verifier("convoi arrivé, jamais vu annulé : pas une annulation", CC.annules([{...passe}], [], maintenant, true).length === 0);
        verifier("annulation constatée sur la page : gardée après l'heure d'arrivée", CC.annules([{...passe, constate : true}], [], maintenant, false).length === 1);
        const vue = Object.create(CC.prototype), appels = [];
        Object.assign(vue, {_lu : true, _horsCommerce : false, _convois : [], _envoisLisibles : true, _notes : [],
            _forum : {cloreAnciennes : async () => false, publierFiche : async () => false},
            annulations : async () => { appels.push("annulations"); return false; }, retirerAnnules : async () => { appels.push("retirer"); return false; },
            noterReleves : async () => { appels.push("noter"); return false; }});
        w.Chaine.entrepot = () => null;
        await vue._enregistrer();
        await vue._enregistrer();
        verifier("« Actualiser » : les convois sont notés, les annulations ne sont pas rejugées sur une page ancienne", appels.join() === "annulations,retirer,noter,noter", appels.join());
        // la page ne montre plus un envoi encore en route : constaté tout de suite, sans attendre le forum
        w.localStorage.setItem(CC.CLE_ENVOYES, JSON.stringify([{id : "b", sujet : "1", joueur : "Bob", m : 10, n : 0, fin : maintenant + 3600e3}]));
        vue.constaterAnnulations(maintenant);
        const garde = JSON.parse(w.localStorage.getItem(CC.CLE_ENVOYES));
        verifier("envoi disparu de la page : annulation constatée au chargement", garde.length === 1 && garde[0].constate === true, JSON.stringify(garde));
    }
    /* ---- compteurs de non lus de l'en-tête ------------------------------------------------------ */
    {
        const page = (m, c, h) => `<!DOCTYPE html><body><div id='pseudo'>Moi</div><table><tr><td id='NonLuMess'>${m}</td><td id='NonLuRapComb'>${c}</td><td id='NonLuRapChass'>${h}</td></tr></table></body>`;
        const w = contexte(undefined, page(0, 1, 0), ["js/service/ConvoisRecus.js", "js/service/AnalyseMessagerie.js"]), A = w.AnalyseMessagerie, t = 1e12;
        const compteurs = (m, c, h) => { w.document.getElementById("NonLuMess").textContent = m; w.document.getElementById("NonLuRapComb").textContent = c; w.document.getElementById("NonLuRapChass").textContent = h; };
        const due = () => t - (parseInt(w.localStorage.getItem(w.STOCKAGE.HISTORIQUE_ANALYSE)) || 0) >= A.DELAI_ANALYSE;
        w.localStorage.setItem(w.STOCKAGE.HISTORIQUE_ANALYSE, t - 60000);
        w.Donnees.ecrireStockage(w.ConvoisRecus.CLE, {lu : t - 1000, recus : {a : {date : 1}}, conversations : {}});
        let r = A.suivreNonLus(t);
        verifier("non lus : première page, rien n'est avancé", r.rapports === false && r.messages === false && !due());
        r = A.suivreNonLus(t);
        verifier("non lus : compteurs inchangés, rien n'est avancé", r.rapports === false && !due());
        compteurs(0, 2, 0); r = A.suivreNonLus(t);
        verifier("non lus : un rapport de combat en plus avance l'analyse", r.rapports === true && due() && w.Donnees.lireStockage(w.ConvoisRecus.CLE, {}).lu === t - 1000);
        w.localStorage.setItem(w.STOCKAGE.HISTORIQUE_ANALYSE, t - 60000);
        compteurs(0, 0, 0); r = A.suivreNonLus(t);
        verifier("non lus : un compteur qui baisse n'avance rien", r.rapports === false && !due());
        compteurs(0, 0, 1); r = A.suivreNonLus(t);
        verifier("non lus : un rapport de chasse en plus avance l'analyse", r.rapports === true && due());
        w.localStorage.setItem(w.STOCKAGE.HISTORIQUE_ANALYSE, t - A.DELAI_ANALYSE + A.DUREE_RESERVE);
        compteurs(0, 3, 1); r = A.suivreNonLus(t);
        verifier("non lus : analyse en cours ailleurs, sa réservation est gardée", r.rapports === true && !due());
        compteurs(1, 3, 1); r = A.suivreNonLus(t);
        const garde = w.Donnees.lireStockage(w.ConvoisRecus.CLE, {});
        verifier("non lus : un message en plus fait relire les convois reçus, sans les oublier", r.messages === true && r.rapports === false && garde.lu === 0 && garde.recus.a.date === 1, JSON.stringify(garde));
        w.document.getElementById("NonLuMess").remove();
        verifier("non lus : page sans compteurs, rien n'est conclu ni retenu", A.suivreNonLus(t) === null && w.Donnees.lireStockage(A.CLE_NON_LUS, {}).messages === 1);
    }
    console.log(`\n${ok} OK, ${ko} KO`);
    process.exit(ko ? 1 : 0);
})().catch((erreur) => { console.log("ERREUR", erreur); process.exit(1); });

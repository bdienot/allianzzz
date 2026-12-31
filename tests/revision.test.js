// Corrections de la révision de décembre 2026 : unités d'élite des rapports, évolution annulée ailleurs, historique enregistré
// au fil de la lecture, pseudos avec un point, export de l'API après un échec, niveau de recherche inconnu, délai entre
// requêtes d'une page à l'autre, profil d'un autre compte.
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || path.join(__dirname, ".."));
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };

function contexte(url = "https://s4.fourmizzz.fr/fourmiliere.php", html = "<!DOCTYPE html><body><div id='pseudo'>Moi</div></body>")
{
    const dom = new JSDOM(html, {runScripts : "outside-only", url}), w = dom.window, ctx = dom.getInternalVMContext();
    w.moment = require("moment"); w.numeral = require("numeral");
    w.jQuery = w.$ = require("jquery")(w);
    w.chrome = {runtime : {getURL : (p) => "chrome-extension://x/" + p, getManifest : () => ({version : "0"})}};
    require("./outils/faux_chrome_storage")(w);
    vm.runInContext(fs.readFileSync(path.join(repo, "js/lib/moment-duration-format.js"), "utf8"), ctx);
    w.charger = (fichiers) => {
        for(const f of fichiers){
            let src = fs.readFileSync(path.join(repo, f), "utf8");
            src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
            vm.runInContext(src, ctx, {filename : f});
        }
    };
    w.charger(["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Progression.js",
        "js/commun/Jeu.js", "js/donnees/couts.js", "js/modele/Armee.js", "js/modele/Combat.js", "js/service/RequeteJeu.js"]);
    return w;
}
const lire = (armee) => armee.unite.join(",");
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
    /* ---- unités d'élite : apostrophe du jeu ---------------------------------------------------- */
    {
        const w = contexte(), A = (texte) => lire(new w.Armee().parseArmee(texte));
        const attendu = [100, 0, 50, 0, 0, 0, 3, 0, 2, 20, 0, 10, 0, 5].join(",");
        verifier("élites écrites avec l'apostrophe du jeu (d’Élite)", A("100 Jeunes Soldates Naines, 50 Naines d’Élite, 20 Soldates d’Élite, 10 Tanks d’Élite, 5 Tueuses d’Élite, 3 Concierges d’Élite, 2 Artilleuses d’Élite") === attendu,
            A("100 Jeunes Soldates Naines, 50 Naines d’Élite, 20 Soldates d’Élite, 10 Tanks d’Élite, 5 Tueuses d’Élite, 3 Concierges d’Élite, 2 Artilleuses d’Élite"));
        verifier("élites écrites avec l'apostrophe droite (d'Elite)", A("100 Jeunes Soldates Naines, 50 Naines d'Elite, 20 Soldates d'Elite, 10 Tanks d'Elite, 5 Tueuses d'Elite, 3 Concierges d'Elite, 2 Artilleuses d'Elite") === attendu);
        verifier("élites au pluriel (Naines d’Élites)", A("85 Jeunes Soldates Naines, 7 Naines d’Élites") === [85, 0, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0].join(","), A("85 Jeunes Soldates Naines, 7 Naines d’Élites"));
        verifier("unités simples et abréviations inchangées", A("30 000 jsn, 500 sn, 12 ne, 3 tke") === [30000, 500, 12, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0].join(","), A("30 000 jsn, 500 sn, 12 ne, 3 tke"));
        /* ---- niveau de recherche jamais lu ------------------------------------------------------ */
        const armee = new w.Armee({unite : {"Jeune Soldate Naine" : 1000}});
        armee.parseArmee("1000 jsn");
        verifier("bouclier jamais lu (-1) : vie de base, pas de malus", armee.getTotalVie(-1) === armee.getTotalVie(0) && armee.getTotalVie(undefined) === armee.getTotalVie(0), armee.getTotalVie(-1));
        verifier("bouclier 10 : vie doublée", armee.getTotalVie(10) === 2 * armee.getTotalVie(0));
    }
    /* ---- construction annulée depuis un autre appareil ------------------------------------------- */
    {
        const page = (enCours) => `<!DOCTYPE html><body><div id="pseudo">Moi</div><div id="boiteComptePlus"></div><div id="centre">${enCours}
            <div class="ligneAmelioration"><span class="niveau_amelioration">niveau 32</span></div></div></body>`;
        const boite = (w) => ({construction : "Entrepôt de Matériaux", expConstruction : w.moment().add(1, "h"), startConstruction : w.moment().subtract(1, "h"), sauve : 0,
            sauvegarder(){ this.sauve++; return this; }, majConstruction(){ return this; }});
        let w = contexte("https://s4.fourmizzz.fr/construction.php", page(""));
        w.charger(["js/page/Construction.js"]);
        let b = boite(w);
        w.PageConstruction.suivreEvolution(b, "Construction", "#centre > strong", "se termine", "Annuler");
        verifier("page Construction sans évolution : celle retenue est oubliée", b.construction === "" && !b.expConstruction && b.sauve === 1, JSON.stringify(b));
        w = contexte("https://s4.fourmizzz.fr/construction.php", "<!DOCTYPE html><body><div id='boiteComptePlus'></div><div id='centre'>Maintenance</div></body>");
        w.charger(["js/page/Construction.js"]);
        b = boite(w);
        w.PageConstruction.suivreEvolution(b, "Construction", "#centre > strong", "se termine", "Annuler");
        verifier("page sans la liste des constructions (maintenance) : rien n'est oublié", b.construction === "Entrepôt de Matériaux" && b.sauve === 0);
    }
    /* ---- profil d'un autre compte ---------------------------------------------------------------- */
    {
        const w = contexte();
        w.charger(["js/modele/Parametre.js", "js/modele/Joueur.js"]);
        w.eval("var monProfil = null;");
        w.localStorage.setItem("allianzzz_joueur", JSON.stringify({pseudo : "Ancien", id : 111, x : 5, y : 6, niveauConstruction : new Array(13).fill(30), niveauRecherche : new Array(10).fill(9)}));
        verifier("profil enregistré par un autre compte : ignoré", JSON.stringify(w.Joueur.lireStockage()) === "{}", JSON.stringify(w.Joueur.lireStockage()));
        w.localStorage.setItem("allianzzz_joueur", JSON.stringify({pseudo : "moi", id : 7, x : 1, y : 2}));
        verifier("profil du même compte (casse ignorée) : gardé", w.Joueur.lireStockage().id === 7);
        w.localStorage.setItem("allianzzz_joueur", JSON.stringify({id : 8, x : 1, y : 2}));
        verifier("profil enregistré par une version précédente (sans pseudo) : gardé", w.Joueur.lireStockage().id === 8);
    }
    /* ---- pseudo avec un point ------------------------------------------------------------------- */
    {
        const w = contexte();
        w.charger(["js/service/AnalyseMessagerie.js"]);
        const P = (texte, amorce) => (w.AnalyseMessagerie.pseudoPhrase(texte, amorce) || [])[1];
        verifier("pseudo avec un point gardé entier", P("Ces terres appartenaient à Jo.Bar. Bravo.", /Ces terres appartenaient à\s+/) === "Jo.Bar", P("Ces terres appartenaient à Jo.Bar. Bravo.", /Ces terres appartenaient à\s+/));
        verifier("pseudo simple en fin de texte", P("Ces terres appartenaient à Alice.", /Ces terres appartenaient à\s+/) === "Alice");
        verifier("pseudo sans point final", P("Les ressources appartenaient à Alice", /ressources appartenaient à\s+/i) === "Alice");
        verifier("cible d'une rébellion avec un point", w.AnalyseMessagerie.cibleRebellion("Rebellion réussie contre Jo.Bar") === "Jo.Bar", w.AnalyseMessagerie.cibleRebellion("Rebellion réussie contre Jo.Bar"));
    }
    /* ---- historique enregistré au fil de la lecture --------------------------------------------- */
    {
        const w = contexte();
        w.charger(["js/service/StockageArmee.js", "js/service/StockageHistorique.js", "js/service/Historique.js", "js/service/AnalyseMessagerie.js"]);
        w.RequeteJeu.DELAI_MINIMAL = 0;
        w.ApiFourmizzz = {joueur : async () => null};
        const avertir = console.warn; console.warn = () => {};
        const N = 6, liste = `<table id="table_liste_conversations">${Array.from({length : N}, (_, i) => `<tr id="conversation_${i + 1}" data-type="Chasses"><td class="td_objet"><a>Chasse ${i + 1}</a></td></tr>`).join("")}</table>`;
        let requetes = [], limite = 4;
        w.AnalyseMessagerie._requete = (o) => {
            requetes.push(o.type + (o.data ? ":" + o.data.conversation : ""));
            // au-delà de la limite, la réponse n'arrive jamais : la page a été quittée
            return requetes.length > limite ? new Promise(() => {}) : Promise.resolve(o.type === "GET" ? `<html><body>${liste}</body></html>` : `<html><body><table><tr id="message_${900 + +o.data.conversation}"><td>x</td></tr></table></body></html>`);
        };
        w.AnalyseMessagerie.prototype.analyserDetailMessage = function(page){ const id = String(page).match(/message_(\d+)/)[1]; return [{messageId : "message_" + id, type : "Chasse", date : "2026-12-13T18:11:00+01:00", qte : 1}]; };
        w.AnalyseMessagerie.rapportsArmee = () => [];
        const histo = () => Object.keys(JSON.parse(w.localStorage.getItem("chrome:allianzzz_historique_S4") || "{}")).sort().join(","),
            connues = () => Object.keys(JSON.parse(w.localStorage.getItem("allianzzz_historique_conversations") || "{}")).sort().join(",");
        new w.Historique().analyserMessagerie(false).catch(() => {});
        await attendre(300);
        verifier("analyse interrompue : les rapports déjà lus sont enregistrés", histo() === "message_901,message_902,message_903", histo());
        verifier("analyse interrompue : leurs conversations sont retenues", connues() === "1,2,3", connues());
        requetes = []; limite = 1e9;
        w.localStorage.setItem("allianzzz_historique_derniereAnalyse", Date.now() - 16 * 60e3);
        await new w.Historique().analyserMessagerie(false);
        verifier("essai suivant : seules les conversations restantes sont relues", requetes.join(" ") === "GET POST:4 POST:5 POST:6", requetes.join(" "));
        verifier("essai suivant : historique complet, toutes les conversations retenues", histo().split(",").length === 6 && connues() === "1,2,3,4,5,6", histo() + " | " + connues());
        requetes = [];
        w.localStorage.setItem("allianzzz_historique_derniereAnalyse", Date.now() - 16 * 60e3);
        await new w.Historique().analyserMessagerie(false);
        verifier("analyse suivante : plus rien à relire", requetes.join(" ") === "GET", requetes.join(" "));
        console.warn = avertir;
    }
    /* ---- délai entre requêtes, d'une page à l'autre et entre onglets --------------------------- */
    {
        const w = contexte();
        w.RequeteJeu.DELAI_MINIMAL = 400;
        const moments = [];
        w.$.ajax = () => { moments.push(Date.now()); return Promise.resolve("ok"); };
        // un autre onglet vient d'envoyer une requête
        w.RequeteJeu._derniere = 0;
        const depart = Date.now();
        w.localStorage.setItem(w.RequeteJeu.CLE, String(depart));
        await w.RequeteJeu.fetch({url : "a"});
        verifier("requête d'un autre onglet à l'instant : la suivante attend le délai", moments[0] - depart >= 380, moments[0] - depart);
        verifier("date de la requête partagée entre onglets", Number(w.localStorage.getItem(w.RequeteJeu.CLE)) >= moments[0]);
        // page tout juste chargée : la première requête attend aussi
        w.localStorage.removeItem(w.RequeteJeu.CLE);
        w.RequeteJeu._derniere = Date.now();
        const chargee = Date.now();
        await w.RequeteJeu.fetch({url : "b"});
        verifier("page tout juste chargée : la première requête attend le délai", moments[1] - chargee >= 380, moments[1] - chargee);
        // date partagée en avance (horloge modifiée) : la file n'est pas bloquée
        w.RequeteJeu._derniere = 0;
        w.localStorage.setItem(w.RequeteJeu.CLE, String(Date.now() + 3600e3));
        const avant = Date.now();
        await w.RequeteJeu.fetch({url : "c"});
        verifier("date partagée en avance : requête envoyée sans attendre", moments[2] - avant < 300, moments[2] - avant);
    }
    /* ---- export de l'API : pas de nouveau téléchargement juste après un échec ------------------- */
    {
        require("fake-indexeddb/auto");
        const joueurs = [{id : 1, pseudo : "moi", alliance : "A", x : 1, y : 1, field : 1}];
        let versions = {players : ["202612120900"], alliances : []}, appels = [], echec = false;
        const onglet = () => {
            const ctx = {console : {warn(){}, log(){}}, setTimeout, clearTimeout, Date, Promise, Map, Set, WeakMap, JSON, Math, parseInt, URL, String, Number, indexedDB, IDBKeyRange, AbortController, navigator : {}, location : {origin : "https://s1.fourmizzz.fr"},
                fetch : async (url) => {
                    const type = new URL(url).pathname.split("/")[3];
                    appels.push(type || "versions");
                    if(type && echec) throw Object.assign(new Error("aborted"), {name : "AbortError"});
                    return {ok : true, status : 200, json : async () => !type ? versions : joueurs};
                }};
            ctx.window = ctx; vm.createContext(ctx);
            vm.runInContext(fs.readFileSync(path.join(repo, "js/commun/Donnees.js"), "utf8"), ctx);
            vm.runInContext(fs.readFileSync(path.join(repo, "js/service/ApiFourmizzz.js"), "utf8") + "\nthis.A = ApiFourmizzz;", ctx);
            return ctx.A;
        };
        let A = onglet();
        await A.joueurs();
        // une heure plus tard : nouvel export publié, téléchargement en échec
        versions = {players : ["202612121000", "202612120900"], alliances : []};
        const meta = await A._lireSur("cache", "meta:players");
        await A._ecrireSur("cache", "meta:players", {...meta, verifieLe : 0});
        echec = true; appels = [];
        A = onglet();
        const repli = await A.joueurs();
        verifier("téléchargement en échec : l'ancien export sert", Array.isArray(repli) && repli.length === 1 && appels.join(" ") === "versions players", appels.join(" "));
        appels = [];
        A = onglet();
        await A.joueurs();
        verifier("page suivante : pas de nouvel essai pendant la pause", appels.length === 0, appels.join(" "));
        const m2 = await A._lireSur("cache", "meta:players");
        await A._ecrireSur("cache", "meta:players", {...m2, echecLe : Date.now() - 11 * 60e3});
        echec = false; appels = [];
        A = onglet();
        await A.joueurs();
        verifier("pause passée : nouvel export téléchargé", appels.join(" ") === "versions players" && String((await A._lireSur("cache", "meta:players")).version) === "202612121000" && !(await A._lireSur("cache", "meta:players")).echecLe, appels.join(" "));
    }
    console.log(`\n${ok} OK, ${ko} KO`);
    process.exit(ko ? 1 : 0);
})().catch((erreur) => { console.log("ERREUR", erreur); process.exit(1); });

// Test du client ApiFourmizzz : IndexedDB simulée, fetch servi depuis des fichiers locaux.
require("fake-indexeddb/auto");
const fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || require("path").join(__dirname, "..")), donnees = process.argv[3] || require("path").join(__dirname, "donnees", "api");
if(!require("fs").existsSync(require("path").join(donnees, "players.json"))){ console.log("SAUTÉ : données réelles absentes (" + donnees + ")"); process.exit(0); }
const fichiers = {
    "players:202612120902": path.join(donnees, "players_prev.json"),
    "players:202612121002": path.join(donnees, "players.json"),
    "alliances:202612120902": path.join(donnees, "alliances_prev.json"),
    "alliances:202612121002": path.join(donnees, "alliances.json"),
};
let versions = {players : ["202612120902"], alliances : ["202612120902"]}, appels = [], panne = false;
const fetchSimule = async (url) => {
    appels.push(url);
    if(panne) throw new TypeError("Failed to fetch");
    const u = new URL(url), type = u.pathname.split("/")[3], version = u.searchParams.get("version");
    const corps = !type ? JSON.stringify(versions) : fs.readFileSync(fichiers[type + ":" + version], "utf8");
    return {ok : true, status : 200, json : async () => JSON.parse(corps)};
};
const ctx = {console, setTimeout, clearTimeout, Date, Promise, Map, Set, JSON, Math, parseInt, URL,
    indexedDB, IDBKeyRange, AbortController, fetch : fetchSimule, navigator : {},
    location : {origin : "https://s1.fourmizzz.fr"}};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(repo, "js/lib/moment.min.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(repo, "js/commun/Donnees.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(repo, "js/service/ApiFourmizzz.js"), "utf8") + "\nthis.A = ApiFourmizzz;", ctx);
const A = ctx.A;
const ok = (cond, msg) => { console.log((cond ? "OK  " : "ÉCHEC ") + msg); if(!cond) process.exitCode = 1; };

(async () => {
    // 1. premier chargement : télécharge et met en cache
    ok(A.surNouvelleVersion === undefined && A.versionEnCache === undefined && A.ajouterALaListe === undefined, "écouteurs de version et journal du traceur retirés (hors du périmètre de l'extension)");
    const j1 = await A.joueurs();
    ok(j1.length > 40000, "premier chargement des joueurs : " + j1.length);
    ok((await A.joueur("jonathandu47")) && (await A.membres("-FADA")).length > 0, "index joueur et membres");

    // 2. vérification immédiate : aucun appel réseau, pas de relecture
    appels = [];
    await A.verifier("players");
    ok(appels.length == 0, "vérification récente : aucun appel réseau");

    // 3. nouvelle version publiée, vérification après délai : téléchargement + écouteur avec l'ancien export
    versions = {players : ["202612121002", "202612120902"], alliances : ["202612121002", "202612120902"]};
    const meta = await A.lire("cache", "meta:players"); meta.verifieLe = 0; await A.ecrire("cache", "meta:players", meta);
    A._memoVersions = null; A._memo = {};
    await A.verifier("players");
    ok((await A.lire("cache", "meta:players")).version == "202612121002", "méta mise à jour");

    // 4. l'index suit le nouvel export après expiration du mémo
    A._memo = {};
    ok((await A.joueurs()).length == JSON.parse(fs.readFileSync(fichiers["players:202612121002"])).length, "derniere() renvoie le nouvel export");

    // 5. plus d'instantané quotidien (historique retiré)

    // 6. panne réseau avec cache : on sert le cache
    panne = true; A._memoVersions = null; A._memo = {};
    const m2 = await A.lire("cache", "meta:players"); m2.verifieLe = 0; await A.ecrire("cache", "meta:players", m2);
    ok((await A.joueurs()).length > 40000, "API en panne : cache servi");
    const r = await A.rechercher("jona");
    ok(Array.isArray(r.joueurs), "recherche robuste en panne");

    // 7. panne réseau sans cache (alliances jamais chargées) : erreur propre
    let erreur = null;
    try{ await A.alliances(); }catch(e){ erreur = e; }
    ok(erreur && /fetch/i.test(erreur.message), "API en panne sans cache : erreur propagée (" + (erreur && erreur.message) + ")");
    ok((await A.rechercher("fad")).alliances.length == 0, "recherche d'alliance vide sans planter");

    // 8. plus de journal du traceur
})().catch((e) => { console.error(e); process.exitCode = 1; });

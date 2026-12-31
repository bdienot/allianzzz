// Tests de l'index persistant des joueurs d'ApiFourmizzz (store "indexJoueurs").
// Lancement : node api_index.test.js [dossier du projet] [dossier des exports]
// Chaque "onglet" est un contexte vm distinct qui partage la même IndexedDB simulée.
const {IDBFactory, IDBKeyRange} = require("fake-indexeddb");
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert");
const repo = (process.argv[2] || require("path").join(__dirname, "..")), dossier = process.argv[3] || require("path").join(__dirname, "donnees", "api");
if(!require("fs").existsSync(require("path").join(dossier, "players.json"))){ console.log("SAUTÉ : données réelles absentes (" + dossier + ")"); process.exit(0); }
const V1 = "202612120902", V2 = "202612121002";
const fichiers = {
    ["players:" + V1] : path.join(dossier, "players_prev.json"),
    ["players:" + V2] : path.join(dossier, "players.json"),
    ["alliances:" + V1] : path.join(dossier, "alliances_prev.json"),
    ["alliances:" + V2] : path.join(dossier, "alliances.json"),
};
const export1 = JSON.parse(fs.readFileSync(fichiers["players:" + V1], "utf8"));
const export2 = JSON.parse(fs.readFileSync(fichiers["players:" + V2], "utf8"));
const sourceApi = fs.readFileSync(path.join(repo, "js/service/ApiFourmizzz.js"), "utf8");
const sourceMoment = fs.readFileSync(path.join(repo, "js/lib/moment.min.js"), "utf8");

let serveur = {versions : {players : [V1], alliances : [V1]}, panne : false, appels : []};
const fetchSimule = async (url) => {
    serveur.appels.push(url);
    if(serveur.panne) throw new TypeError("Failed to fetch");
    const u = new URL(url), type = u.pathname.split("/")[3], version = u.searchParams.get("version");
    const corps = !type ? JSON.stringify(serveur.versions) : fs.readFileSync(fichiers[type + ":" + version], "utf8");
    return {ok : true, status : 200, json : async () => JSON.parse(corps)};
};
const consoleCalme = {...console, warn : () => {}};
function onglet(idb)
{
    const ctx = {console : consoleCalme, setTimeout, clearTimeout, Date, Promise, JSON, Math, parseInt, URL,
        indexedDB : idb, IDBKeyRange, AbortController, fetch : fetchSimule, navigator : {},
        location : {origin : "https://s1.fourmizzz.fr"}};
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(sourceMoment, ctx);
    vm.runInContext(fs.readFileSync(path.join(repo, "js/commun/Donnees.js"), "utf8"), ctx);
    vm.runInContext(sourceApi + "\nthis.A = ApiFourmizzz;", ctx);
    const A = ctx.A;
    // espion des lectures (lire passe par _operation, _lireSur passe par lire)
    A.lectures = [];
    const lire = A.lire;
    A.lire = function(store, cle){ A.lectures.push(store + "/" + cle); return lire.call(A, store, cle); };
    return A;
}
const lecturesExport = (A) => A.lectures.filter((l) => l == "cache/data:players").length;
const attendreVerrouLibre = (A) => A._avecVerrou("players", async () => {}); // sans Web Locks : immédiat
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function attendre(cond, ms = 60000)
{
    const fin = Date.now() + ms;
    while(!(await cond())){ if(Date.now() > fin) throw new Error("délai dépassé"); await pause(20); }
}
async function versionIndex(A)
{
    const v = await A._lireSur("indexJoueurs", "version");
    return v ? v.v : null;
}
const meme = (a, b) => { try{ assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b))); return true; }catch(e){ return false; } };
let nbOk = 0, nbEchecs = 0;
const ok = (cond, msg) => { cond ? nbOk++ : nbEchecs++; console.log((cond ? "OK  " : "ÉCHEC ") + msg); if(!cond) process.exitCode = 1; };

// référence : l'ancien comportement (Map, le dernier l'emporte)
function reference(joueurs)
{
    const parPseudo = new Map(), parId = new Map();
    for(const j of joueurs){ parPseudo.set(j.pseudo.toLowerCase(), j); parId.set(j.id, j); }
    return {parPseudo, parId};
}

(async () => {
    const ref1 = reference(export1), ref2 = reference(export2);
    const cible = export1.find((j) => /[A-Z]/.test(j.pseudo) && j.alliance);
    const absentPseudo = "pseudo_qui_n_existe_pas_" + Date.now(), absentId = 987654321;

    /* 1. premier téléchargement : l'index est écrit, puis un nouvel onglet lit un seul enregistrement */
    let idb = new IDBFactory();
    let A = onglet(idb);
    await A.joueurs();
    ok((await versionIndex(A)) == V1, "téléchargement : index écrit avec la version de l'export");
    A = onglet(idb);
    serveur.appels = [];
    const trouve = await A.joueur("  " + encodeURIComponent(cible.pseudo.toUpperCase()) + " ");
    ok(meme(trouve, ref1.parPseudo.get(cible.pseudo.toLowerCase())), "joueur() via l'index : même objet que l'ancien chemin (" + cible.pseudo + ")");
    ok(lecturesExport(A) == 0 && !A._index.players && !A._memo.players, "joueur() via l'index : export ni relu ni indexé en mémoire");
    ok(serveur.appels.length == 0, "joueur() via l'index : aucun appel réseau (vérification récente)");
    ok(meme(await A.joueurParId(String(cible.id)), ref1.parId.get(cible.id)), "joueurParId() via l'index (id en texte)");
    ok((await A.joueur(absentPseudo)) === null && (await A.joueurParId(absentId)) === null, "joueur absent : null (pseudo et id)");
    ok(lecturesExport(A) == 0, "toujours aucune lecture de l'export");
    ok((await A.joueurParId("abc")) === null, "id non numérique : null (chemin complet)");

    /* 2. comparaison exhaustive avec l'ancien chemin sur un échantillon + doublons de pseudo éventuels */
    const comptes = new Map();
    for(const j of export1) comptes.set(j.pseudo.toLowerCase(), (comptes.get(j.pseudo.toLowerCase()) || 0) + 1);
    const doublons = [...comptes.entries()].filter(([, n]) => n > 1).map(([p]) => p);
    const echantillon = export1.filter((j, i) => i % 40 == 0).map((j) => j.pseudo).concat(doublons);
    A = onglet(idb);
    let differences = 0;
    for(const p of echantillon){
        if(!meme(await A.joueur(p), ref1.parPseudo.get(A.cle(p)) || null)) differences++;
    }
    for(const j of export1.filter((j, i) => i % 97 == 0)){
        if(!meme(await A.joueurParId(j.id), ref1.parId.get(j.id))) differences++;
    }
    ok(differences == 0 && lecturesExport(A) == 0, `index identique à l'ancien chemin sur ${echantillon.length} pseudos (${doublons.length} doublon(s) en minuscules) et ${Math.ceil(export1.length / 97)} ids`);

    /* 3. index absent (vidé) : repli sur l'ancien chemin, puis reconstruction en arrière-plan */
    await new Promise((resolve, reject) => {
        const r = idb.open("allianzzz_api"); // version courante, quelle qu'elle soit
        r.onsuccess = () => { const t = r.result.transaction("indexJoueurs", "readwrite"); t.objectStore("indexJoueurs").clear(); t.oncomplete = () => { r.result.close(); resolve(); }; t.onerror = reject; };
        r.onerror = reject;
    });
    A = onglet(idb);
    ok(meme(await A.joueur(cible.pseudo), ref1.parPseudo.get(cible.pseudo.toLowerCase())) && lecturesExport(A) == 1, "index absent : repli sur l'export complet, résultat identique");
    await attendre(async () => (await versionIndex(A)) == V1);
    ok(true, "index absent : reconstruit depuis l'export lu (version " + V1 + ")");
    A = onglet(idb);
    ok(meme(await A.joueur(cible.pseudo), ref1.parPseudo.get(cible.pseudo.toLowerCase())) && lecturesExport(A) == 0, "après reconstruction : lecture d'un seul enregistrement");

    /* 4. index d'une autre version que l'export en cache : repli */
    A = onglet(idb);
    await A.ecrire("indexJoueurs", "version", {v : "199901010000"});
    A = onglet(idb);
    ok(meme(await A.joueur(cible.pseudo), ref1.parPseudo.get(cible.pseudo.toLowerCase())) && lecturesExport(A) == 1, "index d'une autre version : repli sur l'export complet");
    ok((await A.joueur(absentPseudo)) === null, "index d'une autre version : joueur absent → null");
    await attendre(async () => (await versionIndex(A)) == V1);

    /* 5. nouvel export publié : téléchargé par joueur() (vérification expirée), index remplacé */
    serveur.versions = {players : [V2, V1], alliances : [V2, V1]};
    A = onglet(idb);
    const meta = await A.lire("cache", "meta:players"); meta.verifieLe = 0; await A.ecrire("cache", "meta:players", meta);
    A = onglet(idb);
    const change = export2.find((j) => ref1.parId.has(j.id) && !meme(j, ref1.parId.get(j.id)));
    const nouveau = export2.find((j) => !ref1.parId.has(j.id)), parti = export1.find((j) => !ref2.parId.has(j.id));
    serveur.appels = [];
    const apres = await A.joueurParId(change.id);
    ok(serveur.appels.some((u) => u.includes("version=" + V2)) && (await versionIndex(A)) == V2 && (await A.lire("cache", "meta:players")).version == V2, "nouvel export : téléchargé, index remplacé (version " + V2 + ")");
    ok(meme(apres, ref2.parId.get(change.id)) && !meme(apres, ref1.parId.get(change.id)), "nouvel export : joueur modifié lu dans sa nouvelle version");
    ok(lecturesExport(A) == 0, "nouvel export sans écouteur : l'ancien export n'est pas relu");
    ok(!nouveau || meme(await A.joueurParId(nouveau.id), nouveau), "nouvel export : nouveau joueur trouvé" + (nouveau ? "" : " (aucun dans les données)"));
    ok(!parti || (await A.joueur(parti.pseudo)) === null || ref2.parPseudo.has(parti.pseudo.toLowerCase()), "nouvel export : joueur disparu → null" + (parti ? "" : " (aucun dans les données)"));
    const cles = await A._operation("indexJoueurs", "readonly", (s) => s.getAllKeys()); // ApiFourmizzz.cles retirée (jamais appelée par l'extension)
    let nbId = 0, nbPseudo = 0;
    for(const c of cles){
        const v = await A.lire("indexJoueurs", c);
        if(c.startsWith("i:")) nbId += v.length; else if(c.startsWith("p:")) nbPseudo += v.length;
    }
    ok(nbId == ref2.parId.size && nbPseudo == ref2.parPseudo.size && cles.length <= 2 * A.SEAUX_INDEX + 2, `nouvel export : index sans reliquat (${cles.length} enregistrements, ${nbId} joueurs par id, ${nbPseudo} par pseudo)`);

    /* 6. nouvel export : l'ancien n'est pas relu (plus d'écouteurs) ; repli sur le cache si le téléchargement échoue */
    // on "republie" l'export V1 sous une version plus récente pour forcer un téléchargement
    serveur.versions = {players : ["202612121102"], alliances : [V1]}; fichiers["players:202612121102"] = fichiers["players:" + V1];
    A = onglet(idb);
    const m2 = await A.lire("cache", "meta:players"); m2.verifieLe = 0; await A.ecrire("cache", "meta:players", m2);
    A = onglet(idb);
    ok(A.surNouvelleVersion === undefined, "écouteurs de nouvelle version retirés (hors du périmètre de l'extension)");
    await A.verifier("players");
    ok(lecturesExport(A) == 0, "nouvel export : ancien export non relu");
    ok((await versionIndex(A)) == "202612121102", "nouvel export : index à jour");
    // panne pendant le téléchargement, avec cache : derniere() sert le cache, l'index reste cohérent avec le cache
    serveur.versions.players = ["202612121202"];
    A = onglet(idb);
    const m3 = await A.lire("cache", "meta:players"); m3.verifieLe = 0; await A.ecrire("cache", "meta:players", m3);
    A = onglet(idb);
    await A.versions();
    serveur.panne = true;
    const servi = await A.joueurs();
    ok(servi.length == export1.length && lecturesExport(A) >= 1, "téléchargement impossible : repli sur l'export en cache (lu dans le catch)");
    A = onglet(idb);
    A._memoVersions = {le : Date.now(), promesse : Promise.resolve(serveur.versions)};
    ok(meme(await A.joueur(cible.pseudo), ref1.parPseudo.get(cible.pseudo.toLowerCase())) && lecturesExport(A) == 0, "téléchargement impossible : joueur() lu dans l'index en cache");
    serveur.panne = false;

    /* 7. mise à niveau du schéma depuis une base v1 contenant des données */
    idb = new IDBFactory();
    await new Promise((resolve, reject) => {
        const r = idb.open("allianzzz_api", 1);
        r.onupgradeneeded = () => { for(const s of ["cache", "histo", "evenements"]) r.result.createObjectStore(s); };
        r.onsuccess = () => {
            const t = r.result.transaction(["cache", "histo", "evenements"], "readwrite");
            t.objectStore("cache").put(export1, "data:players");
            t.objectStore("cache").put({version : V1, verifieLe : Date.now()}, "meta:players");
            t.objectStore("histo").put({v : V1, d : {1 : ["x"]}}, "players:20261212");
            t.objectStore("evenements").put([1, 2, 3], "players");
            t.oncomplete = () => { r.result.close(); resolve(); };
            t.onerror = reject;
        };
        r.onerror = reject;
    });
    serveur.versions = {players : [V1], alliances : [V1]}; serveur.appels = [];
    A = onglet(idb);
    ok(meme(await A.joueur(cible.pseudo), ref1.parPseudo.get(cible.pseudo.toLowerCase())) && lecturesExport(A) == 1 && serveur.appels.length == 0, "base v1 : mise à niveau, repli sur l'export en cache sans téléchargement");
    ok((await A.lire("histo", "players:20261212")).v == V1 && (await A.lire("evenements", "players")).length == 3 && (await A.lire("cache", "meta:players")).version == V1, "base v1 : historique, journal et méta conservés");
    await attendre(async () => (await versionIndex(A)) == V1);
    A = onglet(idb);
    ok(meme(await A.joueur(cible.pseudo), ref1.parPseudo.get(cible.pseudo.toLowerCase())) && lecturesExport(A) == 0, "base v1 : index construit puis utilisé");

    /* 8. IndexedDB indisponible : ancien chemin, un seul téléchargement */
    const idbCassee = {open(){ const r = {}; setTimeout(() => { r.error = new Error("indisponible"); r.onerror && r.onerror(); }); return r; }};
    serveur.appels = [];
    A = onglet(idbCassee);
    ok(meme(await A.joueur(cible.pseudo), ref1.parPseudo.get(cible.pseudo.toLowerCase())) && serveur.appels.filter((u) => u.includes("/players/")).length == 1, "IndexedDB indisponible : ancien chemin, un seul téléchargement");

    /* 9. appels simultanés (page de combat) : une seule vérification, résultats corrects */
    A = onglet(idb);
    const m4 = await A.lire("cache", "meta:players"); m4.verifieLe = 0; await A.ecrire("cache", "meta:players", m4);
    A = onglet(idb); serveur.appels = [];
    const pseudos = export1.slice(0, 20).map((j) => j.pseudo);
    const res = await Promise.all(pseudos.map((p) => A.joueur(p)));
    ok(res.every((r, i) => meme(r, ref1.parPseudo.get(pseudos[i].toLowerCase()))) && serveur.appels.length == 1 && lecturesExport(A) == 0, "20 joueur() simultanés : une seule requête de versions, aucun export relu");

    /* 10. export synthétique : joueur supprimé, joueur ajouté, pseudo en double (casse différente : le dernier l'emporte) */
    const V3 = "202612121302", supprime = export2[0], doublon = export2[7];
    const export3 = export2.slice(1).concat([{...export2[5], id : 999999999, pseudo : "ZZ_Nouveau"}, {...export2[6], id : 999999998, pseudo : doublon.pseudo.toUpperCase()}, {...export2[9], pseudo : "ZZ_MemeId"}]);
    const fichierSynth = path.join(__dirname, "players_synth_" + process.pid + ".json");
    fs.writeFileSync(fichierSynth, JSON.stringify(export3));
    fichiers["players:" + V3] = fichierSynth;
    try{
        const ref3 = reference(export3);
        serveur.versions = {players : [V3], alliances : [V1]};
        A = onglet(idb);
        const m5 = await A.lire("cache", "meta:players"); m5.verifieLe = 0; await A.ecrire("cache", "meta:players", m5);
        A = onglet(idb);
        ok((await A.joueur(supprime.pseudo)) === null && (await A.joueurParId(supprime.id)) === null, "export synthétique : joueur supprimé → null (index vidé avant remplissage)");
        ok(meme(await A.joueur("zz_nouveau"), ref3.parId.get(999999999)) && (await versionIndex(A)) == V3, "export synthétique : joueur ajouté trouvé");
        ok(meme(await A.joueur(doublon.pseudo), ref3.parPseudo.get(doublon.pseudo.toLowerCase())) && (await A.joueur(doublon.pseudo)).id == 999999998
            && meme(await A.joueurParId(doublon.id), doublon), "export synthétique : pseudo en double, même gagnant que l'ancien chemin");
        ok(meme(await A.joueur(export2[9].pseudo), export2[9]) && (await A.joueurParId(export2[9].id)).pseudo == "ZZ_MemeId"
            && meme(await A.joueur("zz_memeid"), ref3.parId.get(export2[9].id)), "export synthétique : id en double, mêmes résultats que l'ancien chemin");
        ok(lecturesExport(A) == 0, "export synthétique : aucune lecture de l'export");
    }finally{
        fs.unlinkSync(fichierSynth);
    }

    /* 9. base plus récente que le code (créée par une autre version de l'extension) */
    {
        const idbNeuf = new IDBFactory();
        await new Promise((resolve, reject) => {
            const r = idbNeuf.open("allianzzz_api", 7);
            r.onupgradeneeded = () => { for(const s of ["cache", "histo", "evenements", "indexJoueurs", "activite"]) r.result.createObjectStore(s); };
            r.onsuccess = () => { r.result.close(); resolve(); };
            r.onerror = reject;
        });
        const B = onglet(idbNeuf);
        await B.ecrire("cache", "test", 42);
        ok((await B.lire("cache", "test")) === 42, "base en version 7 : ouverte telle quelle, lecture et écriture possibles");
    }
    /* 10. mise à niveau bloquée par une connexion qui ne se ferme pas : erreur lisible après le délai */
    {
        const idbBloque = new IDBFactory();
        const vieille = await new Promise((resolve, reject) => {
            const r = idbBloque.open("allianzzz_api", 1);
            r.onupgradeneeded = () => { for(const s of ["cache", "histo", "evenements"]) r.result.createObjectStore(s); };
            r.onsuccess = () => resolve(r.result);
            r.onerror = reject;
        });
        const B = onglet(idbBloque);
        B.ATTENTE_BLOCAGE = 50;
        let erreur = null;
        try{ await B.lire("cache", "x"); }catch(e){ erreur = e; }
        ok(erreur && /bloquée par un autre onglet/.test(B.texteErreur(erreur)), "mise à niveau bloquée : refus après le délai, message lisible");
        vieille.close();
        await pause(20);
        ok((await B._lireSur("indexJoueurs", "rien")) === undefined, "connexion fermée : nouvel essai, base passée en v2 avec l'index des joueurs");
    }
    {
        const B = onglet(new IDBFactory());
        const de = (name, message) => Object.assign(new Error(message), {name});
        ok(B.texteErreur(de("QuotaExceededError", "q")).startsWith("espace de stockage du navigateur plein") && B.texteErreur(de("NotFoundError", "absent")) === "NotFoundError : absent", "texteErreur : nom et message de l'erreur");
    }

    console.log(`${nbOk} OK, ${nbEchecs} échec(s)`);
})().catch((e) => { console.error(e); process.exitCode = 1; });

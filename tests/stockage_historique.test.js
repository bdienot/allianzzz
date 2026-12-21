// Test de l'historique TDC illimité : js/service/StockageHistorique.js (chrome.storage.local + unlimitedStorage),
// et plus aucun plafond dans Historique.js.
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = (process.argv[2] || require("path").join(__dirname, ".."));
const lire = (f) => fs.readFileSync(path.join(R, f), 'utf8').replace(/\r\n/g, '\n');
let ok = 0, ko = 0;
const chk = (nom, cond, detail) => { if (cond) { ok++; console.log('OK ' + nom); } else { ko++; console.log('KO ' + nom + (detail !== undefined ? '\n   -> ' + detail : '')); } };
const json = JSON.stringify;

class FauxLocalStorage {
    constructor() { this.d = {}; }
    getItem(k) { this.lectures = (this.lectures || 0) + 1; return k in this.d ? this.d[k] : null; }
    setItem(k, v) { this.d[k] = String(v); }
    removeItem(k) { delete this.d[k]; }
}
class FauxChromeLocal {
    constructor() { this.d = {}; this.ecritures = 0; }
    async get(k) { return k in this.d ? {[k]: JSON.parse(JSON.stringify(this.d[k]))} : {}; }
    async set(o) { this.ecritures++; for (const [k, v] of Object.entries(o)) this.d[k] = JSON.parse(JSON.stringify(v)); }
}
const env = (avecChrome, serveur = 'S1') => {
    const ctx = {localStorage: new FauxLocalStorage(), console, JSON, Object, Promise};
    ctx.STOCKAGE = {HISTORIQUE: 'allianzzz_historique'};
    const stockage = {
        lireStockage(cle, defaut = null, s = ctx.localStorage) { try { return JSON.parse(s.getItem(cle)) ?? defaut; } catch (e) { return defaut; } },
        ecrireStockage(cle, v, s = ctx.localStorage) { s.setItem(cle, JSON.stringify(v)); }
    };
    ctx.Texte = {neutraliser: (v) => JSON.parse(JSON.stringify(v).replace(/</g, '&lt;'))};
    ctx.chrome = {storage: {local: avecChrome}};
    ctx.Donnees = {serveur, ...stockage};
    vm.createContext(ctx);
    vm.runInContext(lire('js/service/StockageHistorique.js') + '\n;this.StockageHistorique = StockageHistorique;', ctx);
    return ctx;
};

(async () => {
    console.log('--- 1. Manifeste ---');
    const m = JSON.parse(lire('manifest.json'));
    const js = m.content_scripts.flatMap((c) => c.js);
    chk('permissions storage, unlimitedStorage et webRequest (chasses d\'un lanceur tiers)', json(m.permissions) === json(['storage', 'unlimitedStorage', 'webRequest']), json(m.permissions));
    chk('StockageHistorique.js chargé avant Historique.js', js.indexOf('js/service/StockageHistorique.js') >= 0 && js.indexOf('js/service/StockageHistorique.js') < js.indexOf('js/service/Historique.js'));

    console.log('\n--- 2. Lecture et écriture ---');
    const zone = new FauxChromeLocal(), e1 = env(zone, 'S1');
    e1.localStorage.setItem('allianzzz_historique', json({m1: {type: 'Vol', qte: 5}}));
    zone.d['allianzzz_historique_S1'] = {m2: {type: 'Butin', date: '2025-06-01T10:00:00Z', qte: 99}};
    const lu = await e1.StockageHistorique.lire();
    chk('clé par serveur', e1.StockageHistorique._cle() === 'allianzzz_historique_S1');
    chk('lecture : seulement le stockage de l\'extension, rien n\'est repris du localStorage', json(Object.keys(lu)) === json(['m2']) && zone.ecritures === 0 && 'allianzzz_historique' in e1.localStorage.d);
    chk('plus de migration', e1.StockageHistorique._migrer === undefined);

    console.log('\n--- 3. Écriture sans limite de taille de localStorage ---');
    const gros = {};
    for (let i = 0; i < 60000; i++) gros['message_' + i] = {type: 'Chasse', resultat: 'réussie', date: new Date(Date.UTC(2020, 0, 1) + i * 3600000).toISOString(), qte: i, cible: 'Joueur' + (i % 50)};
    await e1.StockageHistorique.ecrire({...gros, timestamp: 't', serveur: 's1'});
    const taille = json(zone.d['allianzzz_historique_S1']).length;
    chk(`60000 entrées (près de 7 ans, ${(taille / 1048576).toFixed(1)} Mo) écrites et relues entières`, Object.keys(await e1.StockageHistorique.lire()).length === 60002 && taille > 5 * 1048576);

    console.log('\n--- 4. Serveurs séparés ---');
    const e2 = env(zone, 'S2');
    await e2.StockageHistorique.ecrire({z: {type: 'Vol', date: '2026-01-01T00:00:00Z', qte: 1}});
    chk('un serveur n\'écrase pas l\'autre', zone.d['allianzzz_historique_S2'].z && Object.keys(zone.d['allianzzz_historique_S1']).length === 60002);

    console.log('\n--- 5. Plus de repli sur localStorage (limite de 5 Mo) ---');
    chk('aucun repli : chrome.storage.local seulement', !/_zone|ecrireStockage/.test(lire('js/service/StockageHistorique.js')));

    console.log('\n--- 6. Historique.js : plus de plafond, accès au stockage centralisé ---');
    const h = lire('js/service/Historique.js');
    chk('plus de DUREE_CONSERVATION, NB_MAX_ENTREES, plafonner ni slice', !/DUREE_CONSERVATION|NB_MAX_ENTREES|plafonner|\.slice\(/.test(h));
    chk('plus d\'accès direct à STOCKAGE.HISTORIQUE (tout passe par StockageHistorique)', !/STOCKAGE\.HISTORIQUE\b(?!_)/.test(h) && /StockageHistorique\.lire\(\)/.test(h) && /StockageHistorique\.ecrire\(/.test(h));
    const autres = ['js/service/ForumAlliance.js', 'js/donnees/constantes.js', 'js/service/AnalyseMessagerie.js', 'js/vue/VueHistorique.js', 'js/page/Fourmiliere.js', 'js/content.js'].filter((f) => /STOCKAGE\.HISTORIQUE\b(?!_)/.test(lire(f)));
    chk('aucun autre fichier ne lit l\'historique dans localStorage', autres.length === 0, json(autres));

    console.log('--- 2. Fusion des entrées relues ---');
    const ctxH = vm.createContext({console, Object, JSON});
    vm.runInContext(lire('js/service/Historique.js') + '\n;this.Historique = Historique;', ctxH);
    const enregistre = {a : {type : 'Attaque', cible : 'Bob', alliance : 'ANCIENNE', qte : 10}, b : {type : 'Chasse', qte : 5}};
    const relues = {a : {type : 'Attaque', cible : 'Bob', alliance : 'ACTUELLE', qte : 12}, c : {type : 'Butin', cible : 'Zed', alliance : 'ZZ', qte : 1}};
    const fus = ctxH.Historique.fusionner(enregistre, relues);
    chk('entrée relue : données mises à jour, alliance de l\'époque gardée ; entrées non relues et nouvelles gardées',
        fus.a.qte === 12 && fus.a.alliance === 'ANCIENNE' && fus.b.qte === 5 && fus.c.alliance === 'ZZ', json(fus));
    const sansAlliance = ctxH.Historique.fusionner({a : {cible : 'Bob'}}, {a : {cible : 'Bob', alliance : 'NOUV'}});
    chk('entrée enregistrée sans alliance : celle de la relecture est prise', sansAlliance.a.alliance === 'NOUV', json(sansAlliance));

    console.log(`\n${ok} OK, ${ko} KO`);
})();

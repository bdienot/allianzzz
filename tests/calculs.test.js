// Corrections de calcul (relevés de règles du jeu) ; le départ synchronisé est retiré (hors du périmètre de l'extension).
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = (process.argv[2] || require("path").join(__dirname, ".."));
const lire = (f) => fs.readFileSync(path.join(R, f), 'utf8').replace(/\r\n/g, '\n');
let ok = 0, ko = 0;
const chk = (nom, cond, detail) => { if (cond) { ok++; console.log('OK ' + nom); } else { ko++; console.log('KO ' + nom + (detail !== undefined ? '\n   -> ' + detail : '')); } };
const T = (j, h, m, s) => ((j * 24 + h) * 60 + m) * 60 + s;

const ctx = {Math, console, Date, URLSearchParams, URL};
vm.createContext(ctx);
vm.runInContext(lire('js/donnees/couts.js') + lire('js/modele/Trajet.js') + lire('js/modele/Joueur.js')
    + '\n;this.Couts = Couts; this.Trajet = Trajet; this.Joueur = Joueur;', ctx);
const {Couts, Trajet, Joueur} = ctx;

console.log('--- Champignonnière ---');
chk('production niveau 7 = 2 954', Couts.productionChampignonniere(7) === 2954, Couts.productionChampignonniere(7));
chk('production niveau 8 = 5 022 (tronquée)', Couts.productionChampignonniere(8) === 5022, Couts.productionChampignonniere(8));
chk('production niveau 0 = 0', Couts.productionChampignonniere(0) === 0);
chk('temps niveau 39, archi 32 (S4) = 45 j 2 h 18 min 12 s', Couts.tempsConstruction(0, 39, 32) === T(45, 2, 18, 12), Couts.tempsConstruction(0, 39, 32));
chk('temps niveau 8, archi 1 (S5) = 2 899 s', Couts.tempsConstruction(0, 8, 1) === 2899, Couts.tempsConstruction(0, 8, 1));
// les autres constructions gardent les seuils de temps (relevés S4, archi 32)
const s4 = [[1, 32, T(16, 6, 5, 6)], [4, 32, T(28, 13, 41, 47)], [7, 34, T(20, 19, 18, 32)], [12, 16, T(0, 1, 38, 58)]];
for (const [i, n, t] of s4) chk(`construction ${i} niveau ${n} inchangée`, Couts.tempsConstruction(i, n, 32) === t, Couts.tempsConstruction(i, n, 32) + ' / ' + t);
chk('recherche Poison 12 inchangée', Couts.tempsRecherche(9, 12, 31) === T(3, 9, 12, 34), Couts.tempsRecherche(9, 12, 31));
// paliers : niveaux < 24 en × 1,6, puis 1,3 / 1,2 / 1,12
const brut = (n) => Couts.tempsBrut(120, 1.6, n, [24, 32, 38]);
chk('palier 24 : × 1,3', Math.abs(brut(24) / brut(23) - 1.3) < 1e-9);
chk('palier 32 : × 1,2', Math.abs(brut(32) / brut(31) - 1.2) < 1e-9);
chk('palier 38 : × 1,12', Math.abs(brut(38) / brut(37) - 1.12) < 1e-9);
chk('niveau 23 : × 1,6', Math.abs(brut(23) / brut(22) - 1.6) < 1e-9);
chk('niveau 1 = temps de base', brut(1) === 120);

console.log('--- Trajet ---');
const exact = (va, d) => Math.pow(0.9, va) * 637200 * (1 - Math.exp(-d / 350));
let tronque = true;
for (const va of [0, 3, 7, 12]) for (const d of [1, 10, 57, 300, 1000]) if (Trajet.tempsDistance(va, d) !== Math.floor(exact(va, d))) tronque = false;
chk('temps de trajet tronqué (arrondi inférieur)', tronque);
chk('distance nulle : 0 s', Trajet.tempsDistance(5, 0) === 0);

console.log('--- Portée ---');
chk('50 % inclus', Joueur.estAPortee(1000, 500) === true);
chk('moins de 50 % exclu', Joueur.estAPortee(1000, 499) === false);
chk('terrain impair : 50 % exact inclus (1001 → 500,5)', Joueur.estAPortee(1001, 501) === true && Joueur.estAPortee(1001, 500) === false);
chk('300 % exclu', Joueur.estAPortee(1000, 3000) === false);
chk('juste sous 300 % inclus', Joueur.estAPortee(1000, 2999) === true);
chk('Attaquer : plus de simulation de flood (hors du périmètre de l\'extension)', !lire('js/page/Attaquer.js').includes('tdcCible'));

console.log('--- Synchronisation ---');
chk('départ synchronisé retiré (hors du périmètre de l\'extension)', Joueur.prototype.attenteSynchro === undefined && Joueur.MARGE_SYNCHRO === undefined
    && !lire('js/page/Attaquer.js').includes('lancerSynchro'));

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);

// Corrections de calcul (relevés de règles du jeu) ; le départ synchronisé est retiré (hors du périmètre de l'extension).
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = (process.argv[2] || require("path").join(__dirname, ".."));
const lire = (f) => fs.readFileSync(path.join(R, f), 'utf8').replace(/\r\n/g, '\n');
let ok = 0, ko = 0;
const chk = (nom, cond, detail) => { if (cond) { ok++; console.log('OK ' + nom); } else { ko++; console.log('KO ' + nom + (detail !== undefined ? '\n   -> ' + detail : '')); } };

const ctx = {Math, console, Date, URLSearchParams, URL};
vm.createContext(ctx);
vm.runInContext(lire('js/donnees/couts.js') + lire('js/modele/Joueur.js')
    + '\n;this.Couts = Couts; this.Joueur = Joueur;', ctx);
const {Couts, Joueur} = ctx;

console.log('--- Champignonnière ---');
chk('production niveau 7 = 2 954', Couts.productionChampignonniere(7) === 2954, Couts.productionChampignonniere(7));
chk('production niveau 8 = 5 022 (tronquée)', Couts.productionChampignonniere(8) === 5022, Couts.productionChampignonniere(8));
chk('production niveau 0 = 0', Couts.productionChampignonniere(0) === 0);

console.log('--- Portée ---');
chk('50 % inclus', Joueur.estAPortee(1000, 500) === true);
chk('moins de 50 % exclu', Joueur.estAPortee(1000, 499) === false);
chk('terrain impair : 50 % exact inclus (1001 → 500,5)', Joueur.estAPortee(1001, 501) === true && Joueur.estAPortee(1001, 500) === false);
chk('300 % exclu', Joueur.estAPortee(1000, 3000) === false);
chk('juste sous 300 % inclus', Joueur.estAPortee(1000, 2999) === true);

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);

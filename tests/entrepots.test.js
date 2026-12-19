// Tests du lot L1 (bugs de la revue de lisibilité) : alliance (création des sujets), capacité des entrepôts, saveConvoi.
const {JSDOM} = require('jsdom'), fs = require('fs');
const R = (process.argv[2] || require("path").join(__dirname, ".."));
let ok = 0, ko = 0; const chk = (n, c, info) => { c ? ok++ : ko++; console.log((c ? 'OK ' : 'KO ') + n + (!c && info !== undefined ? '\n   -> ' + info : '')); };
function fenetre(fichiers)
{
    const w = new JSDOM('<!DOCTYPE html><body></body>', {runScripts: 'outside-only', url: 'https://s1.fourmizzz.fr/alliance.php'}).window;
    for(const f of [require.resolve('jquery'), require.resolve('moment'), require.resolve('numeral')]) w.eval(fs.readFileSync(f, 'utf8'));
    w.eval(fs.readFileSync(R + '/js/lib/moment-duration-format.js', 'utf8'));
    w.eval(`var TOAST_SUCCESS = {}, TOAST_ERROR = {}; var monProfil = {parametre : {forumMembre : {valeur : 42}}, niveauConstruction : new Array(13).fill(-1)};`);
    const src = require('./outils/constantes')(R) + fichiers.map((f) => fs.readFileSync(R + '/' + f, 'utf8')).join('\n;\n'); // L3 : CONSTR / RECH / NB_UNITES
    const classes = [...src.matchAll(/^class (\w+)/gm)].map((m) => `window.${m[1]} = ${m[1]};`).join('');
    w.eval(src + '\n;' + classes);
    return w;
}
(async () => {
    // 1. Alliance : sujets créés un par un, 2 s entre deux, arrêt à la première erreur
    const w = fenetre(['js/commun/Texte.js', 'js/commun/Temps.js', 'js/commun/Dom.js', 'js/commun/Jeu.js', 'js/boite/ComptePlus.js', 'js/service/ForumAlliance.js', 'js/page/Forum.js', 'js/page/Alliance.js']);
    // grades de l'utilitaire retirés : plus de création de sujets de membres
    chk('alliance : « Actualiser l\'alliance » et grades de l\'utilitaire retirés', typeof w.PageAlliance.prototype._actualiserAlliance === 'undefined'
        && typeof w.PageAlliance.prototype.traitementUtilitaire === 'undefined' && typeof w.PageAlliance.prototype.actualiserMembre === 'undefined');

    // 2. Capacité des entrepôts (page/Fourmiliere.js)
    // L5 : calculs passés de PageFourmiliere (calculerCapacite…) à SyntheseFourmiliere (capacite…)
    const f = fenetre(['js/commun/Texte.js', 'js/commun/Temps.js', 'js/commun/Dom.js', 'js/commun/Jeu.js', 'js/donnees/couts.js', 'js/service/SyntheseFourmiliere.js', 'js/page/Fourmiliere.js']);
    const P = Object.create(f.SyntheseFourmiliere.prototype);
    P.donneesRessources = null;
    f.monProfil.niveauConstruction[1] = 10; f.monProfil.niveauConstruction[2] = 0;
    chk('capacité nourriture niveau 10 = Couts.capaciteEntrepot', P.capaciteNourriture() == 500 + 1200 * 1024, P.capaciteNourriture());
    chk('capacité matériaux niveau 0 = 1 700', P.capaciteMateriaux() == 1700);
    f.monProfil.niveauConstruction[2] = -1;
    chk('capacité inconnue (niveau -1) = 0', P.capaciteMateriaux() === 0);
    P.donneesRessources = {pourcentageMateriaux : 50, stockMateriaux : 1000};
    chk('capacité lue depuis la page en priorité', P.capaciteMateriaux() == 2000);

    // 3. Commerce.saveConvoi
    const c = fenetre(['js/commun/Texte.js', 'js/commun/Temps.js', 'js/commun/Dom.js', 'js/commun/Jeu.js', 'js/boite/ComptePlus.js', 'js/page/Commerce.js']);
    const C = Object.create(c.PageCommerce.prototype), m = c.moment;
    let sauvegardes = 0;
    // L4 : saveConvoi est remplacé par BoiteComptePlus.enregistrer("convoi", liste, "cible"), appelé par plus()
    C._boiteComptePlus = Object.assign(Object.create(c.BoiteComptePlus.prototype), {_convoi : null, sauvegarder(){ sauvegardes++; return this; }, majConvoi(){ return this; }});
    C.saveConvoi = (l) => C._boiteComptePlus.enregistrer("convoi", l, "cible");
    const t = m(), liste = [{cible : 'A', exp : t.clone().add(60, 's')}];
    C.saveConvoi(liste);
    chk('saveConvoi : premier enregistrement', sauvegardes == 1 && C._boiteComptePlus.convoi === liste);
    C.saveConvoi([{cible : 'A', exp : t.clone().add(60, 's')}]);
    chk('saveConvoi : identique -> rien', sauvegardes == 1);
    C.saveConvoi([{cible : 'A', exp : t.clone().add(30, 's')}]);
    chk('saveConvoi : échéance avancée -> enregistré (avant : ignoré)', sauvegardes == 2);
    C.saveConvoi([{cible : 'B', exp : t.clone().add(30, 's')}]);
    chk('saveConvoi : autre cible -> enregistré', sauvegardes == 3);
    C.saveConvoi([]);
    chk('saveConvoi : liste vidée -> enregistré, startConvoi à 0', sauvegardes == 4 && C._boiteComptePlus.startConvoi === 0);
    console.log(`\n${ok} OK, ${ko} KO`);
    process.exit(ko ? 1 : 0);
})();

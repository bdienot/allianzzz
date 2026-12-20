// Tests : totaux de la page Alliance (js/modele/Alliance.js, lireTableauMembres) — nombres affichés avec séparateurs de milliers.
// Le tableau des membres est chargé à part par le jeu (absent des pages enregistrées) : il est reconstruit ici, mêmes colonnes.
const {JSDOM} = require("jsdom"), fs = require("fs"), path = require("path");
const repo = process.argv[2] || path.join(__dirname, "..");
let ok = 0, ko = 0;
const verifier = (nom, cond, info) => { cond ? ok++ : ko++; console.log((cond ? "OK  " : "KO  ") + nom + (!cond && info !== undefined ? "\n   -> " + info : "")); };
const lire = (f) => fs.readFileSync(path.join(repo, f), "utf8");

// colonnes de alliance.php?Membres à partir de la 4e (pseudo) : pseudo, défense, terrain, attaque, technologie, fourmilière
const membres = [
    ["Alpha", "12 345 678", "1 012", "45"],
    ["Beta", "987 654", "312", "1 234"],
    ["Gamma", "1\u00a0000", "7", "8"]
];
const lignes = membres.map(([pseudo, terrain, techno, fourmi]) =>
    `<tr><td>1</td><td>1</td><td>Rang</td><td>${pseudo}</td><td></td><td>${terrain}</td><td></td><td>${techno}</td><td>${fourmi}</td></tr>`).join("");
const w = new JSDOM(`<!DOCTYPE html><body><table id="tabMembresAlliance"><tr><th>N</th><th>N</th><th>R</th><th>Pseudo</th><th>D</th><th>Terrain</th><th>A</th><th>Technologie</th><th>Fourmilière</th></tr>${lignes}</table></body>`,
    {runScripts : "outside-only", url : "https://s4.fourmizzz.fr/alliance.php?Membres"}).window;
w.eval(lire("js/lib/jquery.min.js"));
w.eval("var Jeu = {comptePlus : true}; var EFFET = [\"Fade\"]; var NB_UNITES = 14;" + lire("js/modele/Parametre.js") + lire("js/modele/Joueur.js") + lire("js/modele/Alliance.js") + "\nwindow.Alliance = Alliance;");

const alliance = new w.Alliance({tag : "TAG"}).lireTableauMembres(3);
verifier("membres lus", Object.keys(alliance.joueurs).join() === "Alpha,Beta,Gamma", Object.keys(alliance.joueurs).join());
verifier("terrain : séparateurs de milliers (espace, espace insécable)", alliance.calculTerrain() === 12345678 + 987654 + 1000, alliance.calculTerrain());
verifier("technologie : « 1 012 » compte 1 012, pas 0", alliance.calculTechnologie() === 1012 + 312 + 7, alliance.calculTechnologie());
verifier("fourmilière : « 1 234 » compte 1 234, pas 0", alliance.calculFourmiliere() === 45 + 1234 + 8, alliance.calculFourmiliere());
verifier("cellule vide ou sans nombre : 0", w.Alliance.entier("") === 0 && w.Alliance.entier(null) === 0 && w.Alliance.entier("—") === 0 && w.Alliance.entier("1.234") === 1234);

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);

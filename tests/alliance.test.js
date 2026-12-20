// Tests : membres de l'alliance (js/modele/Alliance.js, analyserMembres) — icônes attaque et défense calculées avec le terrain
// de l'entête du jeu. Le tableau des membres est chargé à part par le jeu (absent des pages enregistrées) : il est reconstruit ici.
const {JSDOM} = require("jsdom"), fs = require("fs"), path = require("path");
const repo = process.argv[2] || path.join(__dirname, "..");
let ok = 0, ko = 0;
const verifier = (nom, cond, info) => { cond ? ok++ : ko++; console.log((cond ? "OK  " : "KO  ") + nom + (!cond && info !== undefined ? "\n   -> " + info : "")); };
const lire = (f) => fs.readFileSync(path.join(repo, f), "utf8");

const w = new JSDOM(`<!DOCTYPE html><body></body>`, {runScripts : "outside-only", url : "https://s4.fourmizzz.fr/alliance.php"}).window;
w.eval(lire("js/lib/jquery.min.js"));
w.eval("var Jeu = {comptePlus : true}; var EFFET = [\"Fade\"]; var NB_UNITES = 14;" + lire("js/modele/Parametre.js") + lire("js/modele/Joueur.js") + lire("js/modele/Alliance.js") + "\nwindow.Alliance = Alliance;");

/* ---------- icônes attaque / défense : terrain du joueur pris dans l'entête du jeu ---------- */
w.eval(lire("js/lib/numeral.js") + lire("js/commun/Texte.js") + "\nwindow.Texte = Texte;");
w.eval("Jeu.terrain = 1000000; var monProfil = {terrain : -1};");
const table = w.$(`<div><table id="tabMembresAlliance"><tr><th>Pseudo</th><th>Terrain</th></tr>
    <tr><td><a href="Membre.php?Pseudo=Proche">Proche</a></td><td>1 500 000</td></tr>
    <tr><td><a href="Membre.php?Pseudo=Loin">Loin</a></td><td>5 000 000</td></tr></table></div>`);
const lus = w.Alliance.analyserMembres(table);
verifier("profil jamais chargé (terrain -1) : terrain de l'entête utilisé, icônes justes",
    lus.Proche && lus.Proche.defense && lus.Proche.attaque && lus.Loin && !lus.Loin.defense && !lus.Loin.attaque, JSON.stringify(lus));
w.eval("Jeu.terrain = NaN; monProfil.terrain = 1000000;");
verifier("entête illisible : repli sur le terrain du profil", w.Alliance.monTerrain() === 1000000);
w.eval("monProfil.terrain = -1;");
verifier("aucun terrain connu : 0, aucune icône", w.Alliance.monTerrain() === 0 && !w.Alliance.analyserMembres(table).Proche.defense);

/* ---------- membre colonisé : icône « Colonisé » dans sa propre cellule, après celle de l'état (s5, déc. 2026) ---------- */
w.eval("monProfil.terrain = 1000000;");
const colo = w.Alliance.analyserMembres(w.$(`<div><table id="tabMembresAlliance"><tr><th>Pseudo</th><th>Terrain</th><th>Etat</th><th></th></tr>
    <tr><td><a href="Membre.php?Pseudo=Dragonox">Dragonox</a></td><td>581 735</td><td><img src="/images/icone/1rondvert.gif" title="Actif cette semaine"></td><td><img src="images/attention.gif" title="Colonisé"></td><td><a href="ennemie.php?Attaquer=4242&amp;lieu=1"><img src="images/icone/icone_degat_attaque.gif" title="Attaquer cette Fourmilière"></a></td></tr>
    <tr><td><a href="Membre.php?Pseudo=Libre">Libre</a></td><td>500 000</td><td><img src="/images/icone/1rondvert.gif" title="Actif cette semaine"></td><td></td></tr></table></div>`));
verifier("membre colonisé repéré, son état gardé ; les autres non colonisés", colo.Dragonox && colo.Dragonox.colo === true && colo.Dragonox.etat === "Actif" && colo.Libre && colo.Libre.colo === false && colo.Libre.etat === "Actif", JSON.stringify(colo));

verifier("lien d'attaque du jeu relevé ; aucun lien sans icône", colo.Dragonox.lienAttaque === "ennemie.php?Attaquer=4242&lieu=1" && colo.Libre.lienAttaque === "", JSON.stringify(colo));

/* ---------- liste enregistrée sans lien d'attaque (version précédente) : relue sans attendre l'heure ---------- */
w.eval("var STOCKAGE = {ALLIANCE : 'a'}; var cacheAlliance; var Donnees = {lireStockage : () => cacheAlliance, ecrireStockage(){}}; var appelsPage = 0;"
    + "$.post = function(){ appelsPage++; return {fail(){ return this; }}; };");
const relue = (membres, source) => { w.eval("appelsPage = 0"); w.cacheAlliance = {membres, timestamp : new Date().toISOString(), source}; w.Alliance.recupererMembres(); return w.appelsPage === 1; };
verifier("cache récent sans lien d'attaque : relu ; avec liens, ou venu de l'API : gardé",
    relue({A : {attaque : true}}) && !relue({A : {attaque : true, lienAttaque : "ennemie.php?Attaquer=1&lieu=1"}}) && !relue({A : {attaque : false}}) && !relue({A : {attaque : true}}, "api"));

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);

// Tests : membres de l'alliance (js/modele/Alliance.js, analyserMembres) — icônes attaque et défense calculées avec le terrain
// de l'entête du jeu. Le tableau des membres est chargé à part par le jeu (absent des pages enregistrées) : il est reconstruit ici.
const {JSDOM} = require("jsdom"), fs = require("fs"), path = require("path");
const repo = process.argv[2] || path.join(__dirname, "..");
let ok = 0, ko = 0;
const verifier = (nom, cond, info) => { cond ? ok++ : ko++; console.log((cond ? "OK  " : "KO  ") + nom + (!cond && info !== undefined ? "\n   -> " + info : "")); };
const lire = (f) => fs.readFileSync(path.join(repo, f), "utf8");

const w = new JSDOM(`<!DOCTYPE html><body></body>`, {runScripts : "outside-only", url : "https://s4.fourmizzz.fr/alliance.php"}).window;
w.eval(lire("js/lib/jquery.min.js"));
w.eval("var RequeteJeu = {fetch : function(o){ return new Promise(function(ok, ko){ $.ajax(Object.assign({}, o, {success : ok, error : function(x, s, e){ ko(e || s); }})); }); }};");
w.eval("var Jeu = {comptePlus : true}; var EFFET = [\"Fade\"]; var NB_UNITES = 14;" + lire("js/modele/Parametre.js") + lire("js/modele/Joueur.js") + lire("js/modele/Alliance.js") + "\nwindow.Alliance = Alliance;");

/* ---------- icônes attaque / défense : terrain du joueur pris dans l'entête du jeu ---------- */
w.eval(lire("js/lib/numeral.js") + lire("js/commun/Texte.js") + "\nwindow.Texte = Texte;");
w.eval(lire("js/commun/Dom.js") + "\nwindow.Dom = Dom;");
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
w.eval("Jeu.alliance = 'GDD'; var STOCKAGE = {ALLIANCE : 'a'}; var cacheAlliance; var Donnees = {lireStockage : () => cacheAlliance, ecrireStockage(){}}; var appelsPage = 0;"
    + "RequeteJeu.fetch = function(){ appelsPage++; return Promise.reject('mock'); };");
const relue = (membres, source, tag) => { w.eval("appelsPage = 0"); w.cacheAlliance = {membres, timestamp : new Date().toISOString(), source, tag}; w.Alliance.recupererMembres().catch(() => {}); return w.appelsPage === 1; };
verifier("cache récent sans lien d'attaque : relu ; avec liens, ou venu de l'API : gardé",
    relue({A : {attaque : true}}) && !relue({A : {attaque : true, lienAttaque : "ennemie.php?Attaquer=1&lieu=1"}}) && !relue({A : {attaque : false}}) && !relue({A : {attaque : true}}, "api"));

/* ---------- alliance quittée ou changée, joueur sans alliance ---------- */
const avecLien = {A : {attaque : true, lienAttaque : "ennemie.php?Attaquer=1&lieu=1"}};
{
    const agee = (minutes) => { w.eval("appelsPage = 0"); w.cacheAlliance = {membres : avecLien, timestamp : new Date(Date.now() - minutes * 60000).toISOString(), tag : "GDD"}; w.Alliance.recupererMembres().catch(() => {}); return w.appelsPage === 1; };
    verifier("liste gardée 10 minutes, puis relue", !agee(9) && agee(11));
}
verifier("liste d'une autre alliance : relue ; de la même alliance : gardée", relue(avecLien, undefined, "XYZ") && !relue(avecLien, undefined, "GDD"));
w.eval("Jeu.alliance = '';");
verifier("joueur sans alliance : aucune requête, aucun membre affichable", !relue({A : {attaque : true}}) && Object.keys(w.Alliance.membresActuels()).length === 0);
w.eval("Jeu.alliance = 'GDD';");
w.cacheAlliance = {membres : {A : {}}, tag : "XYZ"};
verifier("membres d'une autre alliance : non affichés", Object.keys(w.Alliance.membresActuels()).length === 0);
w.cacheAlliance = {membres : {A : {}}};
verifier("liste sans tag (version précédente) : gardée", Object.keys(w.Alliance.membresActuels()).length === 1);

/* ---------- l'état n'est lu que dans les icônes : pseudo ou grade contenant « Actif », « Vacances »… ---------- */
const etat = w.Alliance.analyserMembres(w.$(`<div><table id="tabMembresAlliance"><tr><th>Pseudo</th><th>Rang</th><th>Etat</th></tr>
    <tr><td><a href="Membre.php?Pseudo=Actifou">Actifou</a></td><td>En Vacances bientôt</td><td><img src="/images/icone/3rondrouge.gif" title="Inactif depuis 10 jours"></td></tr>
    <tr><td><a href="Membre.php?Pseudo=Autre">Autre</a></td><td>Membre</td><td><img src="/images/icone/vacances.gif" title="En vacances" alt="Vacances"></td></tr></table></div>`));
verifier("pseudo « Actifou » et grade « En Vacances… » : pas pris pour des états", etat.Actifou && etat.Actifou.etat === "Inactif depuis 10 jours" && etat.Autre && etat.Autre.etat === "Vacances", JSON.stringify(etat));

/* ---------- « Mettre à jour depuis cette page » : liste enregistrée avec le tag ; hors page des membres, une explication ---------- */
{
    const messages = [];
    w.eval("var STOCKAGE = {ALLIANCE : 'allianzzz_alliance'}; var TOAST_INFO = {}; var Donnees = {ecrireStockage : (c, v) => localStorage.setItem(c, JSON.stringify(v)), lireStockage : (c, d) => JSON.parse(localStorage.getItem(c)) ?? d};");
    w.Toast = {afficher : (o) => messages.push(o.text)};
    w.document.body.innerHTML = '<span id="tag_alliance">GDD</span><p>Reine</p>';
    const hors = w.Alliance.mettreAJourDepuisPage();
    w.document.body.innerHTML = '<span id="tag_alliance">GDD</span><table id="tabMembresAlliance"><tr><th>Pseudo</th><th>Terrain</th></tr><tr><td><a href="Membre.php?Pseudo=Proche">Proche</a></td><td>1 500 000</td></tr></table>';
    const lus2 = w.Alliance.mettreAJourDepuisPage(), enr = JSON.parse(w.localStorage.getItem("allianzzz_alliance"));
    verifier("mise à jour depuis la page : liste enregistrée avec le tag de l'alliance ; hors page des membres, une explication",
        Object.keys(hors).length === 0 && messages.length === 1 && lus2.Proche && enr && enr.tag === "GDD" && enr.membres.Proche, JSON.stringify(enr));
}

/* ---------- affichage : terrain du joueur pris dans l'entête, portées recalculées ; page des membres suivie ---------- */
(async () => {
    w.eval(lire("js/lib/numeral-locale-fr.js") + "\nnumeral.locale('fr');");
    w.eval("Jeu.terrain = 155115288; monProfil.pseudo = 'Moi'; monProfil.terrain = -1;");
    const P = (pseudo, m) => JSON.stringify(w.Alliance.portee(pseudo, m));
    verifier("mon terrain : celui de l'entête du jeu, pas celui de la liste gardée", P("moi", {terrain : "38 196 932", attaque : true, defense : true}) === JSON.stringify({terrain : "155,12 M", exact : "155 115 288", attaque : true, defense : true}), P("moi", {terrain : "38 196 932"}));
    verifier("portée d'un membre : recalculée avec mon terrain de l'instant", P("Petit", {terrain : "60 000 000", attaque : true, defense : true}) === JSON.stringify({terrain : "60,00 M", exact : "60 000 000", attaque : false, defense : true})
        && P("Egal", {terrain : 100000000, attaque : false, defense : false}) === JSON.stringify({terrain : "100,00 M", exact : "100 000 000", attaque : true, defense : true}), P("Petit", {terrain : "60 000 000"}) + P("Egal", {terrain : 100000000}));
    w.eval("Jeu.terrain = NaN;");
    verifier("mon terrain inconnu : portées relevées à la lecture de la liste", P("Petit", {terrain : "60 000 000", attaque : true, defense : false}) === JSON.stringify({terrain : "60,00 M", exact : "60 000 000", attaque : true, defense : false}));
    verifier("terrain court : k, G, T à deux décimales ; moins de mille en entier", ["1 500", "2 345 678 901", "3 456 000 000 000", "850"].map((t) => JSON.parse(P("X", {terrain : t})).terrain).join("|") === "1,50 k|2,35 G|3,46 T|850", ["1 500", "2 345 678 901", "3 456 000 000 000", "850"].map((t) => P("X", {terrain : t})).join());
    w.eval("Jeu.terrain = 1000000;");
    // page des membres : tableau lu à son arrivée, puis quand le jeu le remplace ; rien tant qu'il est vide
    w.localStorage.removeItem("allianzzz_alliance");
    w.document.body.innerHTML = '<span id="tag_alliance">GDD</span><div id="alliance"><table id="tabMembresAlliance"><tr><th>Pseudo</th><th>Terrain</th></tr></table></div>';
    const enr = () => JSON.parse(w.localStorage.getItem("allianzzz_alliance")), pause = (ms) => new Promise((r) => setTimeout(r, ms));
    w.Alliance.suivrePageMembres();
    const vide = enr();
    w.document.getElementById("alliance").innerHTML = '<table id="tabMembresAlliance"><tr><th>Pseudo</th><th>Terrain</th></tr><tr><td><a href="Membre.php?Pseudo=Un">Un</a></td><td>1 500 000</td></tr></table>';
    await pause(450);
    const un = enr();
    w.document.getElementById("alliance").innerHTML = '<table id="tabMembresAlliance"><tr><th>Pseudo</th><th>Terrain</th></tr><tr><td><a href="Membre.php?Pseudo=Un">Un</a></td><td>2 500 000</td></tr></table>';
    await pause(450);
    verifier("page des membres : liste enregistrée dès que le tableau arrive, puis quand il est remplacé ; pas de liste vide", !vide && un && un.membres.Un.terrain === "1 500 000" && enr().membres.Un.terrain === "2 500 000", JSON.stringify([vide, un, enr()]).slice(0, 300));
    console.log(`\n${ok} OK, ${ko} KO`);
    process.exit(ko ? 1 : 0);
})();

// Tests : rien de ce qu'ajoute Allianzzz ne déborde sur le jeu ou sur une autre extension
// (styles et classes préfixés « o_ », pas de onclick écrit dans le HTML, pont vers le jeu limité, menu Synthèse ajouté sans toucher au menu Aide).
const {JSDOM} = require("jsdom"), fs = require("fs"), path = require("path");
const repo = process.argv[2] || path.join(__dirname, "..");
let ok = 0, ko = 0;
const verifier = (nom, cond, info) => { cond ? ok++ : ko++; console.log((cond ? "OK  " : "KO  ") + nom + (!cond && info !== undefined ? "\n   -> " + info : "")); };
const lire = (f) => fs.readFileSync(path.join(repo, f), "utf8");
const lister = (d) => fs.readdirSync(d, {withFileTypes : true}).flatMap((e) => e.isDirectory() ? lister(path.join(d, e.name)) : [path.join(d, e.name)]);
const scripts = lister(path.join(repo, "js")).filter((f) => f.endsWith(".js") && !f.includes(path.sep + "lib" + path.sep));
const code = scripts.map((f) => fs.readFileSync(f, "utf8")).join("\n");

/* ---- feuilles de style de l'extension ---- */
// découpe une liste de sélecteurs aux virgules, sans couper dans :is(…), :not(…) ou […]
const decouper = (liste) => { const morceaux = []; let niveau = 0, debut = 0; [...liste].forEach((c, i) => { if("([".includes(c)) niveau++; else if(")]".includes(c)) niveau--; else if(c === "," && !niveau){ morceaux.push(liste.slice(debut, i)); debut = i + 1; } }); return morceaux.concat(liste.slice(debut)); };
const selecteurs = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@(keyframes|font-face)[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "").matchAll(/(?:^|\}|\{)\s*([^{}@]+)\{/g)]
    .flatMap((m) => decouper(m[1])).map((s) => s.trim()).filter(Boolean);
// Règles qui visent volontairement un élément du jeu (documentées dans la feuille)
const EXCEPTIONS = [/^#boiteComptePlus\b/, /^#tabChoixArmee$/, /^\.ligneAmelioration$/, /^input\[id\^="input_cout_nombre"\]$/];
const propres = ["css/allianzzz.css", "css/armee.css", "css/historique.css"];
for(const feuille of propres){
    const libres = selecteurs(lire(feuille)).filter((s) => !/[.#]o_|\[id\^="o_/.test(s) && !EXCEPTIONS.some((e) => e.test(s)));
    verifier(feuille + " : chaque règle vise un élément d'Allianzzz (o_) ou une exception connue", libres.length === 0, libres.slice(0, 8).join(" | "));
}
const toasts = selecteurs(lire("css/toasts.css")).filter((s) => !s.includes("jq-"));
verifier("css/toasts.css : chaque règle porte le préfixe de la bibliothèque (jq-)", toasts.length === 0, toasts.slice(0, 5).join(" | "));

/* ---- classes : celles du CSS existent dans le code (un renommage oublié d'un côté se voit ici) ---- */
const classesCss = new Set(propres.flatMap((f) => [...lire(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{[^}]*\}/g, "{}").matchAll(/\.(o_[\w-]+)/g)].map((m) => m[1])));
const inconnues = [...classesCss].filter((c) => !new RegExp("(^|[^\\w-])" + c + "(?![\\w-])").test(code)
    && ![...code.matchAll(/["'`]((?:o_[\w]*_)|(?:o_[a-z]+))\$\{/g)].some((m) => c.startsWith(m[1]))); // classes composées : `o_ar_${type}`
verifier("chaque classe o_ du CSS est employée dans le code", inconnues.length === 0, inconnues.join(" "));
const ANCIENNES = "green red red_light centre left right small reduce souligne gras cursor cursor_copy clear f_error highlight_error highlight_success group mini_icone_ressources mini_icone_info mini_icone_ponte mini_icone_construction mini_icone_recherche mini_icone_attaque mini_icone_chasse mini_icone_convoi".split(" ");
const restes = [];
for(const m of code.matchAll(/class=(["'])([^"']*)\1/g)) for(const c of m[2].split(/\s+/)) if(ANCIENNES.includes(c)) restes.push(c);
for(const m of code.matchAll(/["'`](mini_icone_\w+|highlight_\w+|cursor_copy|red_light|f_error)["'`]/g)) restes.push(m[1]);
verifier("plus aucune ancienne classe sans préfixe", restes.length === 0, restes.join(" "));

/* ---- gestionnaires ---- */
const inline = scripts.filter((f) => /\son\w+\s*=\s*(["'])[^"']*\(/.test(fs.readFileSync(f, "utf8").replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "")) || /attr\(\s*["']on\w+["']\s*,/.test(fs.readFileSync(f, "utf8")));
verifier("aucun gestionnaire écrit dans le HTML (onclick=…)", inline.length === 0, inline.map((f) => path.basename(f)).join(" "));

/* ---- pont vers les fonctions du jeu ---- */
const manifeste = JSON.parse(lire("manifest.json"));
const pont = manifeste.content_scripts.filter((cs) => cs.world === "MAIN");
verifier("un seul script dans la page (monde MAIN) : js/pont.js", pont.length === 1 && pont[0].js.join() === "js/pont.js", JSON.stringify(pont));
const appels = new Set([...code.replace(lire("js/pont.js"), "").matchAll(/data-o-jeu='\["(\w+)"/g)].map((m) => m[1]));
const dom = new JSDOM(`<body><a id="a" href="#x" data-o-jeu='["maxNourriture"]'><img id="img"></a><span id="b" data-o-jeu='["miseEnForme","message","gras"]'></span>
    <span id="c" data-o-jeu='["alert","x"]'></span><span id="d" data-o-jeu='pas du json'></span><span id="e" data-o-jeu='["eval","1"]'></span></body>`, {runScripts : "outside-only"});
const w = dom.window, journal = [];
w.maxNourriture = (...a) => journal.push(["maxNourriture", ...a]);
w.miseEnForme = (...a) => journal.push(["miseEnForme", ...a]);
w.alert = (...a) => journal.push(["alert", ...a]);
w.eval(lire("js/pont.js"));
const cliquer = (id) => { const e = new w.MouseEvent("click", {bubbles : true, cancelable : true}); w.document.getElementById(id).dispatchEvent(e); return e.defaultPrevented; };
const annule = cliquer("img");
cliquer("b"); cliquer("c"); cliquer("d"); cliquer("e");
verifier("pont : fonction du jeu appelée avec ses arguments, y compris depuis un élément enfant", JSON.stringify(journal) === '[["maxNourriture"],["miseEnForme","message","gras"]]' && annule, JSON.stringify(journal));
const autorisees = (lire("js/pont.js").match(/FONCTIONS_AUTORISEES = \[([^\]]*)\]/) || [])[1].match(/\w+/g);
verifier("pont : seules les fonctions employées par l'extension sont autorisées", [...appels].sort().join() === [...autorisees].sort().join(), [...appels].sort().join() + " / " + autorisees);

/* ---- menu Synthèse ---- */
const page = new JSDOM(`<body><ul id="menuFourmiliere"><li><a class="boutonMaFourmiliere" href="fourmiliere.php">Ma Fourmilière</a></li></ul><ul id="boutonAide"><li id="aide">Aide</li></ul></body>`, {runScripts : "outside-only"});
page.window.$ = page.window.jQuery = require("jquery")(page.window);
page.window.eval(lire("js/vue/MenuSynthese.js") + "\nMenuSynthese.afficher(); MenuSynthese.afficher();");
const $p = page.window.$;
verifier("menu Synthèse : une entrée ajoutée une seule fois, vers fourmiliere.php", $p("#o_menuSynthese").length === 1 && $p("#o_menuSynthese a").attr("href") === "fourmiliere.php" && $p("#o_menuSynthese").text() === "Synthèse");
verifier("menu Synthèse : le menu Aide du jeu est intact", $p("#boutonAide").html() === '<li id="aide">Aide</li>');

/* ---- échappement à l'affichage : un texte venu du jeu ou d'un fichier importé reste du texte ---- */
{
    const f = new JSDOM(`<body><table><tbody id="t"></tbody></table></body>`, {runScripts : "outside-only", url : "https://s1.fourmizzz.fr/x"}).window;
    f.eval(["js/lib/numeral.js", "js/lib/moment.min.js"].map(lire).join("\n;\n") + "\nvar Historique = {estFavorable : () => true};\n"
        + ["js/commun/Texte.js", "js/commun/Temps.js", "js/vue/VueHistorique.js"].map(lire).join("\n") + "\nwindow.VueHistorique = VueHistorique;");
    const piege = '<img src=x onerror="window.pirate=1">', vue = Object.create(f.VueHistorique.prototype);
    f.document.getElementById("t").innerHTML = vue.genererLigne({type : "Attaque", date : "2026-12-01T10:00:00Z", cible : piege, alliance : piege, lieu : piege, resultat : piege,
        troupesAttaque : piege, troupesDefense : piege, dureeTyrannie : piege, qte : 5});
    const ligne = f.document.querySelector("#t tr");
    verifier("historique : aucun élément créé par un texte piégé", ligne && !f.document.querySelector("#t img, #t script") && f.pirate === undefined, ligne && ligne.innerHTML.slice(0, 300));
    verifier("historique : le texte piégé est affiché tel quel, et gardé dans les attributs", ligne.querySelector(".o_histo_col_cible a").textContent === piege && ligne.getAttribute("data-cible") === piege
        && ligne.querySelector(".o_histo_col_lieu").textContent.trim() === piege);
    const comptePlus = lire("js/boite/ComptePlus.js");
    verifier("Compte+ : cibles des attaques et des convois échappées dans les infobulles", (comptePlus.match(/Texte\.echapper\([ac]\.cible\)/g) || []).length === 2);
}

/* ---- règles d'écriture ---- */
{
    const laches = [], consoles = [];
    for(const f of scripts){
        fs.readFileSync(f, "utf8").split("\n").forEach((ligne, i) => {
            if(/[^=!<>]==[^=]|!=[^=]/.test(ligne.replace(/[!=]= null\b/g, ""))) laches.push(path.basename(f) + ":" + (i + 1));
            if(/console\.(log|info|debug)\(/.test(ligne) || (/console\.(warn|error)\(/.test(ligne) && !/console\.(warn|error)\(["`]Allianzzz : /.test(ligne))) consoles.push(path.basename(f) + ":" + (i + 1));
        });
    }
    verifier("comparaisons strictes partout (seul « == null » est admis)", laches.length === 0, laches.join(" "));
    verifier("console : avertissements et erreurs seulement, tous préfixés « Allianzzz : »", consoles.length === 0, consoles.join(" "));
}

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);

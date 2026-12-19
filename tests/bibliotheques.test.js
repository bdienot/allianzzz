// Tests : bibliothèques limitées aux éléments d'Allianzzz (thème jQuery UI sous « o_ui », DataTables sous « o_dt »).
const {JSDOM} = require("jsdom"), fs = require("fs"), path = require("path");
const repo = process.argv[2] || path.join(__dirname, "..");
let ok = 0, ko = 0;
const verifier = (nom, cond, info) => { cond ? ok++ : ko++; console.log((cond ? "OK  " : "KO  ") + nom + (!cond && info !== undefined ? "\n   -> " + info : "")); };
const lire = (f) => fs.readFileSync(path.join(repo, f), "utf8");

/* ---- outil de limitation ---- */
const {limiter, limiterSelecteur} = require(path.join(repo, "outils/limiter-css.js"));
verifier("sélecteur de classe : descendant + racine", limiterSelecteur(".ui-tabs .ui-tabs-nav li", "o_ui") === ".o_ui .ui-tabs .ui-tabs-nav li,.o_ui.ui-tabs .ui-tabs-nav li");
verifier("sélecteur d'élément : classe après le nom", limiterSelecteur("table.dataTable thead th", "o_dt") === ".o_dt table.dataTable thead th,table.o_dt.dataTable thead th");
verifier("classes utilitaires ui-helper gardées", limiterSelecteur(".ui-helper-hidden-accessible", "o_ui") === ".ui-helper-hidden-accessible");
verifier("@media parcouru, @keyframes recopié, virgules de :not() respectées",
    limiter("@media print{.a:not(.b,.c),.d{x:1}}@keyframes k{from{o:0}to{o:1}}", "p") === "@media print{.p .a:not(.b,.c),.p.a:not(.b,.c),.p .d,.p.d{x:1}}@keyframes k{from{o:0}to{o:1}}",
    limiter("@media print{.a:not(.b,.c),.d{x:1}}@keyframes k{from{o:0}to{o:1}}", "p"));

verifier("racine du document gardée, suite limitée", limiterSelecteur(":root.dark table.dataTable td", "o_dt") === ":root.dark .o_dt table.dataTable td,:root.dark table.o_dt.dataTable td" && limiterSelecteur(":root", "o_dt") === ":root" && limiterSelecteur("html.dark", "o_dt") === "html.dark");

/* ---- feuilles livrées : plus aucune règle hors portée ---- */
const horsPortee = (css, portee) => [...css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@(keyframes|font-face)[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "").matchAll(/(?:^|\}|\{)\s*([^{}@]+)\{/g)]
    .flatMap((m) => m[1].split(/,(?![^(\[]*[)\]])/)).map((s) => s.trim()).filter((s) => s && !s.includes("." + portee) && !/^\.ui-helper-|^(from|to|\d+%)$|^(:root|html)[^\s>+~]*$/.test(s)); // (étapes d'animation et règles de la seule racine du document ignorées)
const theme = lire("css/jquery-ui/jquery-ui.min.css"), tableaux = lire("css/datatables.css");
verifier("thème jQuery UI : toutes les règles sous .o_ui", horsPortee(theme, "o_ui").length === 0, horsPortee(theme, "o_ui").slice(0, 5).join(" | "));
verifier("DataTables : toutes les règles sous .o_dt", horsPortee(tableaux, "o_dt").length === 0, horsPortee(tableaux, "o_dt").slice(0, 5).join(" | "));
const feuille = lire("css/allianzzz.css").replace(/\/\*[\s\S]*?\*\//g, "");
const globales = [...feuille.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].flatMap((m) => m[1].split(",")).map((s) => s.trim()).filter((s) => /^\.ui-|^table\.dataTable|^\.dataTables/.test(s));
verifier("feuille de l'extension : aucun correctif jQuery UI ou DataTables global", globales.length === 0, globales.join(" | "));

/* ---- éléments créés par le jQuery UI de l'extension : marqués o_ui ---- */
const w = new JSDOM("<!DOCTYPE html><body><div id='onglets'><ul><li><a href='#a'>A</a></li></ul><div id='a'></div></div><input id='nombre'/><div id='barre'></div><div id='curseur'></div>"
    + "<span id='cible' title='aide'>x</span><div id='boite'></div><input id='recherche'/></body>", {runScripts : "outside-only", url : "https://s1.fourmizzz.fr/Reine.php", pretendToBeVisual : true}).window;
w.CSS = w.CSS || {escape : (texte) => String(texte).replace(/([^\w-])/g, "\\$1")}; // absent de jsdom, présent dans les navigateurs
for(const f of ["js/lib/jquery.min.js", "js/lib/jquery-ui.min.js", "js/compat.js"]) w.eval(lire(f));
const $ = w.jQuery;
$("#onglets").tabs(); $("#nombre").spinner(); $("#barre").progressbar({value : 10}); $("#curseur").slider(); $("#boite").draggable();
$("#recherche").autocomplete({source : ["a"]});
verifier("onglets, spinner, barre de progression, curseur : racine marquée", $("#onglets").hasClass("o_ui") && $("#nombre").closest(".ui-spinner").hasClass("o_ui") && $("#barre").hasClass("o_ui") && $("#curseur").hasClass("o_ui"));
verifier("menu d'autocomplétion (ajouté à <body>) : marqué", $("ul.ui-autocomplete").length === 1 && $("ul.ui-autocomplete").hasClass("o_ui"));
verifier("déplacement : la cible n'est pas marquée", !$("#boite").hasClass("o_ui"));
$("#cible").tooltip({classes : {"ui-tooltip" : "ui-corner-all ui-widget-shadow ui-tooltip-brown"}}).tooltip("open");
verifier("infobulle : marquée, classe demandée gardée, cible non marquée", $(".ui-tooltip").length === 1 && $(".ui-tooltip").hasClass("o_ui") && $(".ui-tooltip").hasClass("ui-tooltip-brown") && !$("#cible").hasClass("o_ui"),
    $(".ui-tooltip").attr("class"));

/* ---- tableau triable (DataTables 3) avec les réglages de content.js ---- */
{
    const lignes = [["1", "Alpha", "x", "5 000", "Chef", "a"], ["2", "Bravo", "x", "120 000", "Membre", "b"], ["3", "Charlie", "x", "900", "Membre", "c"]];
    const t = new JSDOM(`<body><table id="tabMembresAlliance"><thead><tr><th>N</th><th>Pseudo</th><th>E</th><th>Terrain</th><th>Rang</th><th>F</th></tr></thead><tbody>${lignes.map((l) => "<tr>" + l.map((c) => `<td>${c}</td>`).join("") + "</tr>").join("")}</tbody></table></body>`,
        {runScripts : "outside-only", pretendToBeVisual : true, url : "https://s1.fourmizzz.fr/classementAlliance.php"}).window;
    t.matchMedia = t.matchMedia || (() => ({matches : false, addEventListener(){}, addListener(){}}));
    for(const f of ["js/lib/jquery.min.js", "js/lib/datatables.min.js", "js/lib/moment.min.js", "js/commun/Temps.js", "js/commun/Dom.js"]) t.eval(lire(f) + (f.includes("commun") ? `;window.${path.basename(f, ".js")} = ${path.basename(f, ".js")};` : ""));
    // réglages DataTables de configurerBibliotheques (content.js), appliqués tels quels
    const reglages = lire("js/content.js").split("\n").filter((l) => /DataTable\./.test(l) && !/^\s*\/\//.test(l));
    t.eval(reglages.join("\n"));
    const $t = t.jQuery, table = $t("#tabMembresAlliance").DataTable(t.Dom.optionsDataTable("Aucun joueur trouvé", {columnDefs : [{type : "quantite-grade", targets : 3}, {sortable : false, targets : [0, 2, 5]}]}));
    const ordre = () => $t("#tabMembresAlliance tbody tr").map((i, tr) => $t(tr).find("td:eq(1)").text()).get().join();
    verifier("DataTables : réglages de content.js retrouvés (3 tris, conteneur, menus de boutons)", reglages.length === 6, reglages.length);
    verifier("DataTables : conteneur du tableau marqué o_dt", $t("#tabMembresAlliance").closest(".dt-container").hasClass("o_dt"));
    table.order([3, "asc"]).draw(); const croissant = ordre();
    table.order([3, "desc"]).draw();
    verifier("DataTables : tri des quantités avec espaces (900 < 5 000 < 120 000)", croissant === "Charlie,Alpha,Bravo" && ordre() === "Bravo,Alpha,Charlie", croissant + " / " + ordre());
    table.search("brav").draw(); const trouve = ordre();
    table.search("zzz").draw(); const vide = $t("#tabMembresAlliance tbody").text().trim();
    table.search("").draw();
    verifier("DataTables : recherche, et texte quand rien n'est trouvé", trouve === "Bravo" && vide === "Aucun joueur trouvé", trouve + " / " + vide);
    verifier("DataTables : boutons en français, ni pagination ni ligne d'information",
        $t(".dt-buttons .dt-button").map((i, b) => $t(b).text().replace(/[^\wé]/g, "")).get().join() === "Colonnes,Copier,CSV,Excel" && !$t(".dt-info, .dt-paging").length && /Rechercher/.test($t(".dt-search").text()),
        $t(".dt-buttons .dt-button").map((i, b) => $t(b).text()).get().join());
    verifier("DataTables : colonnes déclarées non triables", $t("#tabMembresAlliance thead th").map((i, th) => $t(th).hasClass("dt-orderable-none") ? i : null).get().join() === "0,2,5");
    $t(".dt-buttons .dt-button:first").trigger("click");
    verifier("DataTables : menu des colonnes et son fond (ajoutés hors du conteneur) marqués o_dt", $t(".dt-button-collection").hasClass("o_dt") && $t(".dt-button-background").hasClass("o_dt"),
        $t(".dt-button-collection").attr("class") + " / " + $t(".dt-button-background").attr("class"));
}

console.log(`\n${ok} OK, ${ko} KO`);

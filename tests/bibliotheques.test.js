// Tests : bibliothèques limitées aux éléments d'Allianzzz (DataTables sous « o_dt ») ; plus de jQuery UI ni de jquery-toast.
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
const tableaux = lire("css/datatables.css");
verifier("DataTables : toutes les règles sous .o_dt", horsPortee(tableaux, "o_dt").length === 0, horsPortee(tableaux, "o_dt").slice(0, 5).join(" | "));
const feuille = lire("css/allianzzz.css").replace(/\/\*[\s\S]*?\*\//g, "");
const globales = [...feuille.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].flatMap((m) => m[1].split(",")).map((s) => s.trim()).filter((s) => /^\.ui-|^table\.dataTable|^\.dataTables/.test(s));
verifier("feuille de l'extension : aucun correctif jQuery UI ou DataTables global", globales.length === 0, globales.join(" | "));

/* ---- jQuery UI et jquery-toast retirés ---- */
{
    const manifeste = JSON.parse(lire("manifest.json")), scripts = manifeste.content_scripts.flatMap((cs) => [...(cs.js || []), ...(cs.css || [])]);
    verifier("manifeste : ni jQuery UI ni jquery-toast", !scripts.some((f) => /jquery-ui|jquery-toast|toasts\.css/.test(f)) && !fs.existsSync(path.join(repo, "js/lib/jquery-ui.min.js")) && !fs.existsSync(path.join(repo, "js/lib/jquery-toast.min.js")), scripts.join());
    const lister = (d) => fs.readdirSync(d, {withFileTypes : true}).flatMap((e) => e.isDirectory() ? lister(path.join(d, e.name)) : [path.join(d, e.name)]);
    const restes = lister(path.join(repo, "js")).filter((f) => f.endsWith(".js") && !f.includes(path.sep + "lib" + path.sep))
        .filter((f) => /\.(tooltip|spinner|slider|autocomplete|progressbar|draggable|tabs|effect)\(|\$\.toast\(|\$\.ui\b|\bui-(tooltip|widget|corner|state|tabs)/.test(fs.readFileSync(f, "utf8")));
    verifier("code : plus aucun appel à jQuery UI ni à $.toast", restes.length === 0, restes.map((f) => path.relative(repo, f)).join());
}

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

// Tests : bibliothèques retirées (jQuery UI, jquery-toast, DataTables) absentes du manifeste, des fichiers et du code.
const fs = require("fs"), path = require("path");
const repo = process.argv[2] || path.join(__dirname, "..");
let ok = 0, ko = 0;
const verifier = (nom, cond, info) => { cond ? ok++ : ko++; console.log((cond ? "OK  " : "KO  ") + nom + (!cond && info !== undefined ? "\n   -> " + info : "")); };
const lire = (f) => fs.readFileSync(path.join(repo, f), "utf8");

const manifeste = JSON.parse(lire("manifest.json")), scripts = manifeste.content_scripts.flatMap((cs) => [...(cs.js || []), ...(cs.css || [])]);
verifier("manifeste : ni jQuery UI, ni jquery-toast, ni DataTables", !scripts.some((f) => /jquery-ui|jquery-toast|toasts\.css|datatables/i.test(f)), scripts.join());
verifier("fichiers des bibliothèques retirés", ["js/lib/jquery-ui.min.js", "js/lib/jquery-toast.min.js", "js/lib/datatables.min.js", "css/datatables.css", "outils/limiter-css.js"].every((f) => !fs.existsSync(path.join(repo, f))));

const lister = (d) => fs.readdirSync(d, {withFileTypes : true}).flatMap((e) => e.isDirectory() ? lister(path.join(d, e.name)) : [path.join(d, e.name)]);
const restes = lister(path.join(repo, "js")).filter((f) => f.endsWith(".js") && !f.includes(path.sep + "lib" + path.sep))
    .filter((f) => /\.(tooltip|spinner|slider|autocomplete|progressbar|draggable|tabs|effect)\(|\$\.toast\(|\$\.ui\b|\bui-(tooltip|widget|corner|state|tabs)|\bDataTable\b|\.DataTable\(/.test(fs.readFileSync(f, "utf8")));
verifier("code : plus aucun appel à jQuery UI, $.toast ou DataTables", restes.length === 0, restes.map((f) => path.relative(repo, f)).join());

const feuille = lire("css/allianzzz.css").replace(/\/\*[\s\S]*?\*\//g, "");
const globales = [...feuille.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].flatMap((m) => m[1].split(",")).map((s) => s.trim()).filter((s) => /^\.ui-|^table\.dataTable|^\.dataTables|\.o_dt\b/.test(s));
verifier("feuille de l'extension : aucune règle jQuery UI ou DataTables", globales.length === 0, globales.join(" | "));

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);

// Tests : graphiques (js/vue/Graphique.js) dessinés par le vrai Chart.js, sur un faux canevas (jsdom n'en a pas).
const {JSDOM} = require("jsdom"), fs = require("fs"), path = require("path");
const repo = process.argv[2] || path.join(__dirname, "..");
let ok = 0, ko = 0;
const verifier = (nom, cond, info) => { cond ? ok++ : ko++; console.log((cond ? "OK  " : "KO  ") + nom + (!cond && info !== undefined ? "\n   -> " + info : "")); };
const lire = (f) => fs.readFileSync(path.join(repo, f), "utf8");

const w = new JSDOM(`<!DOCTYPE html><body><div id="double"></div><div id="armee"></div><div id="tdc"></div></body>`, {runScripts : "outside-only", pretendToBeVisual : true, url : "https://s1.fourmizzz.fr/x"}).window;
// faux contexte 2D : accepte tous les appels de dessin et retient les textes écrits
const textes = [];
w.HTMLCanvasElement.prototype.getContext = function(){
    const canevas = this;
    return new Proxy({canvas : canevas}, {
        get : (cible, nom) => nom in cible ? cible[nom]
            : nom === "measureText" ? (texte) => ({width : String(texte).length * 6})
            : nom === "fillText" ? (texte) => { textes.push(String(texte)); }
            : nom === "createLinearGradient" ? () => ({addColorStop(){}})
            : nom === "getLineDash" ? () => []
            : () => {},
        set : (cible, nom, valeur) => { cible[nom] = valeur; return true; }
    });
};
for(const propriete of ["clientWidth", "offsetWidth"]) Object.defineProperty(w.HTMLElement.prototype, propriete, {get : () => 800});
for(const propriete of ["clientHeight", "offsetHeight"]) Object.defineProperty(w.HTMLElement.prototype, propriete, {get : () => 400});
w.HTMLElement.prototype.getBoundingClientRect = () => ({x : 0, y : 0, top : 0, left : 0, right : 800, bottom : 400, width : 800, height : 400});
w.ResizeObserver = class { observe(){} unobserve(){} disconnect(){} }; // absent de jsdom
const erreurs = [];
w.console.warn = (...a) => erreurs.push(a.map(String).join(" "));
for(const f of ["js/lib/chart.min.js", "js/lib/numeral.js", "js/lib/numeral-locale-fr.js", "js/lib/moment.min.js", "js/lib/moment-locale-fr.js", "js/lib/moment-duration-format.js"]) w.eval(lire(f));
w.eval("numeral.locale('fr'); moment.locale('fr');");
for(const f of ["js/commun/Temps.js", "js/vue/Graphique.js", "js/vue/VueHistorique.js"]) w.eval(lire(f) + `;window.${path.basename(f, ".js")} = ${path.basename(f, ".js")};`);
const {Graphique, VueHistorique, Temps, numeral, moment} = w;
const echelles = (g) => Object.fromEntries(Object.entries(g.scales).map(([id, e]) => [id, {type : e.type, position : e.position, min : e.min, max : e.max, ticks : e.ticks.map((t) => t.label)}]));
const infobulle = (g, serie, rang) => { const cb = g.options.plugins.tooltip.callbacks, element = {datasetIndex : serie, label : g.data.labels ? g.data.labels[rang] : "", raw : g.data.datasets[serie].data[rang],
    parsed : typeof g.data.datasets[serie].data[rang] === "object" ? g.data.datasets[serie].data[rang] : {x : rang, y : g.data.datasets[serie].data[rang]}}; return {titre : cb.title([element]), ligne : cb.label(element)}; };

verifier("Chart.js chargé, sans Highcharts", w.Chart && /^4\./.test(w.Chart.version) && typeof w.Highcharts === "undefined");
const code = ["js/content.js", "js/compat.js", "js/vue/VueArmee.js", "js/vue/VueHistorique.js", "js/service/Historique.js"].map(lire).join("\n");
verifier("plus aucun appel à Highcharts dans le code", !/Highcharts\s*[.(]/.test(code) && !fs.existsSync(path.join(repo, "js/lib/highcharts.min.js")));
verifier("seul Graphique.js appelle Chart.js", ["js/vue/VueArmee.js", "js/vue/VueHistorique.js"].every((f) => !/new Chart\(/.test(lire(f)) && /Graphique\.tracer\(/.test(lire(f))));

/* ---- retracer dans le même conteneur ---- */
{
    const premier = Graphique.tracer("double", {series : [{nom : "A", points : [[0, 1], [86400000, 2]]}]});
    const second = Graphique.tracer("double", {series : [{nom : "B", points : [[0, 3]]}]});
    verifier("retracer remplace le graphique précédent (un seul canevas)", !!premier && !!second && w.document.querySelectorAll("#double canvas").length === 1 && Graphique._traces.size === 1);
}

/* ---- armée : dates, deux axes linéaires, séries masquées ---- */
{
    const jour = 86400000, debut = new Date(2026, 10, 1, 14, 0).getTime(), t = (n) => debut + n * jour;
    const g = Graphique.tracer("armee", {
        hauteur : 380, x : {dates : true},
        axes : [{titre : "Unités", min : 0, format : (v) => numeral(v).format("0[.]0a")}, {titre : "Vie, attaque, défense", min : 0, droite : true}],
        series : [{nom : "Unités", axe : 0, points : Array.from({length : 40}, (_, i) => [t(i), 1000 + 50 * i])}, {nom : "Vie", axe : 1, masquee : true, points : Array.from({length : 40}, (_, i) => [t(i), 9000 + i])}],
        infobulle : {groupee : true, titre : (x) => moment(x).format("dddd D MMM YYYY"), ligne : (s, v) => s.nom + " : " + numeral(v).format("0,0")}
    });
    const e = g && echelles(g);
    verifier("armée : dessinée, hauteur posée sur le conteneur", !!g && w.document.getElementById("armee").style.height === "380px" && erreurs.length === 0, erreurs.join(" | "));
    verifier("armée : axe des dates borné aux données et gradué par jours entiers (JJ/MM)",
        e.x.min === t(0) && e.x.max === t(39) && e.x.ticks.length >= 5 && e.x.ticks.length <= 12 && e.x.ticks.every((x) => /^\d\d\/\d\d$/.test(x)) && e.x.ticks[0] === "02/11", JSON.stringify(e.x));
    verifier("armée : série masquée au départ, couleurs par défaut distinctes, points au format {x, y}",
        g.data.datasets[1].hidden === true && g.data.datasets[0].hidden === false && g.data.datasets[0].borderColor !== g.data.datasets[1].borderColor && g.data.datasets[0].data[3].y === 1150);
    const etiquettes = g.options.plugins.legend.labels.generateLabels(g);
    verifier("armée : courbe masquée estompée dans la légende, pas barrée",
        etiquettes.length === 2 && etiquettes.every((e) => e.hidden === false) && /^rgba\(.*0\.3\)$/.test(etiquettes[1].fillStyle) && etiquettes[0].fillStyle === g.data.datasets[0].backgroundColor, JSON.stringify(etiquettes.map((e) => [e.text, e.hidden, e.fillStyle])));
    const b = infobulle(g, 0, 3);
    verifier("armée : infobulle (jour en français, nombre)", b.titre === "mercredi 4 nov. 2026" && /^Unités : 1\s150$/.test(b.ligne), JSON.stringify(b));
    verifier("graduations : pas entier de jours, minuit local", Graphique.graduationsJours(t(0), t(39)).every((x, i, l) => new Date(x).getHours() === 0 && (!i || Math.round((x - l[i - 1]) / jour) === 4)), Graphique.graduationsJours(t(0), t(39)).map((x) => new Date(x).toISOString()).join());
}

/* ---- une seule photo (premier jour, ou après une réinstallation) : un point visible au milieu de l'axe ---- */
{
    const t0 = new Date(2026, 11, 22, 14, 0).getTime();
    const g1 = Graphique.tracer("armee", {hauteur : 380, axes : [{min : 0}, {min : 0, droite : true}],
        series : [{nom : "Unités (total)", axe : 0, points : [[t0, 6656]]}, {nom : "Vie de l'armée", axe : 1, points : [[t0, 90000]]}]});
    const e1 = g1 && echelles(g1);
    verifier("une seule photo : axe des dates élargi autour du point (début < point < fin), axe des unités jusqu'au point",
        !!g1 && e1.x.min < t0 && e1.x.max > t0 && e1.y0.max >= 6656 && g1.getDatasetMeta(0).data.length === 1 && g1.getDatasetMeta(0).data[0].x > 0, JSON.stringify(e1));
}

/* ---- historique TDC : courbe et nuages de points, très long historique ---- */
{
    const debut = new Date(2026, 0, 1).getTime(), solde = [], butin = [], vol = [];
    let terrain = 100000;
    for(let i = 0 ; i < 30000 ; i++){
        const x = debut + i * 600000, gain = i % 3 !== 0;
        terrain += gain ? 500 : -300;
        solde.push([x, terrain]);
        (gain ? butin : vol).push({x, y : terrain, qte : gain ? 500 : 300, entree : {type : gain ? "Butin" : "Vol", qte : gain ? 500 : 300, cible : "<b>Pseudo</b>", alliance : i % 2 ? "TAG" : null, lieu : null}});
    }
    const depart = Date.now();
    const vue = Object.create(VueHistorique.prototype);
    vue._donneesGraphique = {solde, butin, vol, chasse : []};
    w.document.getElementById("tdc").id = "o_histo_graphique";
    vue.creerGraphique();
    const g = Graphique._traces.get("o_histo_graphique"), e = g && echelles(g);
    verifier("TDC : 30 000 points dessinés sans erreur, en moins de 5 s", !!g && erreurs.length === 0 && Date.now() - depart < 5000, erreurs.join(" | ") + " " + (Date.now() - depart) + " ms");
    verifier("TDC : courbe sans marque sur chaque point, trois nuages de points devant elle",
        g.data.datasets[0].type === "line" && g.data.datasets[0].pointRadius === 0 && g.data.datasets.slice(1).every((d) => d.type === "scatter" && d.showLine === false && d.order < g.data.datasets[0].order)
        && g.data.datasets.map((d) => d.label).join() === "Évolution TDC,Butin,Vol,Chasse", JSON.stringify(g.data.datasets.map((d) => [d.label, d.type, d.pointRadius])));
    const minY = Math.min(...solde.slice(0, 5000).map((p) => p[1]), 100000), maxY = solde[solde.length - 1][1];
    verifier("TDC : échelle du terrain (5 % de marge, jamais sous zéro), graduations abrégées", e.y0.min === 0 && Math.abs(e.y0.max - (maxY + (maxY - minY) * 0.05)) < 1 && e.y0.ticks.length > 3 && e.y0.ticks.every((x) => /[kM]$|^0/.test(x)), JSON.stringify(e.y0));
    const courbe = infobulle(g, 0, 10), evenement = infobulle(g, 1, 0);
    verifier("TDC : infobulle de la courbe (date et heure, solde)", /^\w+ \d+ \S+ 2026 à \d\d:\d\d$/.test(courbe.titre) && /^Évolution TDC : [\d\s]+ cm²$/.test(courbe.ligne.join()), JSON.stringify(courbe));
    verifier("TDC : infobulle d'un événement (type, cible, alliance, terrain), en texte brut",
        evenement.ligne[0] === "Événement : Butin" && evenement.ligne[1] === "Cible : <b>Pseudo</b>" && evenement.ligne.includes("Alliance : TAG") && /^Terrain : 500 cm²$/.test(evenement.ligne[evenement.ligne.length - 2]), JSON.stringify(evenement));
    vue._donneesGraphique = null; vue.creerGraphique();
    verifier("TDC : sans données, rien n'est redessiné", Graphique._traces.get("o_histo_graphique") === g);
}

/* ---- cas limites ---- */
verifier("conteneur absent : aucun graphique, aucune erreur", Graphique.tracer("inconnu", {series : []}) === null && erreurs.length === 0);
Graphique.effacer("armee"); Graphique.effacer("armee");
verifier("effacer : graphique retiré, second appel sans effet", !Graphique._traces.has("armee"));
verifier("des textes ont bien été écrits sur le canevas", textes.length > 20 && textes.includes("Unités"), textes.length);

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);

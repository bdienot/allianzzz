// Tests des gains rapides : Production, PageCommerce (lecture/format des convois), répartition du ratio.
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || require("path").join(__dirname, ".."));
const dom = new JSDOM(`<!DOCTYPE html><body>
<div id="centre"><h3>Convois en cours</h3>
<strong>- Vous allez livrer 12 000 <img> et 3 500 <img> à <a href="Membre.php?Pseudo=Bob">Bob</a> dans 2H 5m 10s</strong> - <a href="commerce.php?annuler=111&t=abc">Annuler</a><br/>
<strong>- Vous allez recevoir 500 <img> et 0 <img> de <a href="Membre.php?Pseudo=Alice">Alice</a> dans 45m 3s</strong> - <a href="commerce.php?annuler=222&t=abc">Annuler</a><br/>
</div>
<script>var max_ouvriere = 50000; var terrain = 20000;</script>
</body>`, {runScripts : "outside-only", url : "https://s1.fourmizzz.fr/commerce.php"});
const w = dom.window;
w.moment = require("moment"); w.numeral = require("numeral");
w.jQuery = w.$ = require("jquery")(w);
w.monProfil = {niveauConstruction : [0, 5, 6, 0, 0, 0, 0, 0, 0, 0, 0, 10], parametre : {}};
w.IMG_POMME = "P"; w.IMG_MAT = "M";
const ctx = dom.getInternalVMContext();
vm.runInContext(fs.readFileSync(path.join(repo, "js/lib/moment-duration-format.js"), "utf8"), ctx);
vm.runInContext(require("./outils/constantes")(repo), ctx); // L3 : CONSTR / RECH / NB_UNITES
for(const f of ["js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Jeu.js", "js/service/Production.js", "js/donnees/couts.js", "js/page/Commerce.js"]){
    let src = fs.readFileSync(path.join(repo, f), "utf8");
    // les classes déclarées au niveau du script ne deviennent pas des propriétés du contexte : on les expose
    src += "\n;" + [...src.matchAll(/^class (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
    vm.runInContext(src, ctx, {filename : f});
}
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };
const P = w.Production, C = w.PageCommerce;

verifier("capacité entrepôt niv 5", w.Couts.capaciteEntrepot(5) == 500 + 1200 * 32);
verifier("délais de stock retirés (hors du périmètre de l'extension)", P.delaiStock === undefined && P.delaiRessources === undefined);

verifier("capacité ouvrière étable 10", w.Couts.chargeOuvriere() == 15);
const dispo = C.ouvrieresDisponibles();
verifier("ouvrières disponibles", dispo && dispo.disponibles == 30000, JSON.stringify(dispo));
const convois = C.lireConvois();
verifier("2 convois lus", convois.length == 2, convois.length);
verifier("envoi Bob", convois[0].envoi && convois[0].joueur == "Bob" && convois[0].nourriture == 12000 && convois[0].materiaux == 3500 && convois[0].secondes == 2 * 3600 + 5 * 60 + 10, JSON.stringify({...convois[0], elt : null, fin : null}));
verifier("réception Alice", !convois[1].envoi && convois[1].joueur == "Alice" && convois[1].nourriture == 500 && convois[1].secondes == 45 * 60 + 3);
// ligne relevée sur s5 (déc. 2026) : <span class="gras">, nombre réécrit par Optizzz
{
    const div = w.document.createElement("span");
    div.className = "gras";
    div.innerHTML = `- Vous allez recevoir 0 <img> et <span class="optizzz-compact"><span class="optizzz-compact-full">12 088 532</span></span> <img> de <a href="Membre.php?Pseudo=YoyoSantos">YoyoSantos</a> dans 7H 5m 20s `;
    w.document.getElementById("centre").appendChild(div);
    const lu = C.lireConvois().find((c) => c.joueur === "YoyoSantos");
    verifier("convoi à recevoir dans un <span class=gras> : lu", lu && !lu.envoi && lu.nourriture === 0 && lu.materiaux === 12088532 && lu.secondes === 7 * 3600 + 5 * 60 + 20, JSON.stringify(lu && {...lu, elt : null}));
    div.remove();
}
verifier("tableau des convois retiré (hors du périmètre de l'extension)", C.formatForum === undefined && C.prototype.tableauConvois === undefined);

// compte à rebours
const span = w.document.createElement("span"); span.id = "o_test"; w.document.body.appendChild(span);
let zero = false;
w.Temps.compteARebours(0, "o_test", {aZero : () => zero = true});
verifier("compte à rebours à 0 : pas d'aZero si déjà fini", !zero && span.textContent != "");
w.Temps.compteARebours(65, "o_test");
verifier("compte à rebours affiché", /1m 5s|1m 4s/.test(span.textContent), span.textContent);

console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);

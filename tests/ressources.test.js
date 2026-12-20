// Tests : page Ressources.php (PageRessource) sur les vraies pages du jeu : annulation des seules chasses que le jeu
// propose d'annuler (lien « Annuler »), une à la fois, pause et arrêt au premier échec ; affectation des ouvrières
// préparée dans le formulaire du jeu, jamais envoyée sans le clic du joueur.
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || path.join(__dirname, "..")), JEU = path.join(__dirname, "donnees", "jeu"), CHASSE = path.join(__dirname, "donnees", "jeu_chasse");
if(!fs.existsSync(JEU) || !fs.existsSync(CHASSE)){ console.log("SAUTÉ : données réelles absentes (" + JEU + ")"); process.exit(0); }
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };
const SANS_LIEN = fs.readFileSync(path.join(JEU, "Ressources.php.html"), "utf8"), AVEC_LIEN = fs.readFileSync(path.join(CHASSE, "Ressources.php.html"), "utf8");

function contexte(html)
{
    const dom = new JSDOM(html, {runScripts : "outside-only", url : "https://s4.fourmizzz.fr/Ressources.php"}), w = dom.window, ctx = dom.getInternalVMContext();
    w.moment = require("moment"); w.numeral = require("numeral");
    w.jQuery = w.$ = require("jquery")(w);
    w.chrome = {runtime : {getURL : (p) => "chrome-extension://x/" + p, getManifest : () => ({version : "0"})}};
    w.Toast = {afficher : (o) => (w.toasts = w.toasts || []).push(o.text)};
    for(const f of ["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Dom.js", "js/commun/Jeu.js", "js/page/Ressource.js"]){
        let src = fs.readFileSync(path.join(repo, f), "utf8");
        src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
        vm.runInContext(src, ctx, {filename : f});
    }
    const parametre = (valeur) => ({valeur, sauvegarde(){}});
    w.monProfil = {parametre : {affectationRessource : parametre(0), ratioRecolte : parametre(50)}};
    return w;
}

(async () => {
    /* ---------- 1. bouton : seulement les chasses que le jeu propose d'annuler ---------- */
    let w = contexte(SANS_LIEN);
    new w.PageRessource().boutonAnnulerChasses();
    verifier("3 chasses sans lien « Annuler » : pas de bouton (aucune adresse fabriquée)", w.$("#boite_tdc span[id^='chasse_']").length === 3 && !w.$("#o_annulerChasses").length);
    w = contexte(AVEC_LIEN);
    new w.PageRessource().boutonAnnulerChasses();
    verifier("4 chasses dont 1 avec « Annuler » : bouton pour celle-là seulement", w.$("#boite_tdc span[id^='chasse_']").length === 4 && /\(1\)/.test(w.$("#o_annulerChasses").text()), w.$("#o_annulerChasses").text());

    /* ---------- 2. annulation : lien du jeu, réponse vérifiée ---------- */
    const P = w.PageRessource, demandes = [];
    w.$.get = (url) => { demandes.push(url); return Promise.resolve(SANS_LIEN); };
    let r = await P.annulerChasses(["5571819"]);
    verifier("annulation : lien du jeu suivi, chasse disparue de la réponse = annulée", r.annulees === 1 && demandes.join() === "/Ressources.php?annuler=5571819", JSON.stringify([r, demandes]));
    w.$.get = () => Promise.resolve(AVEC_LIEN);
    r = await P.annulerChasses(["5571819"]);
    verifier("chasse toujours en cours dans la réponse : pas annulée", r.annulees === 0);
    w.$.get = () => Promise.resolve("<html><body><div class='boite_connexion_titre'>Connexion</div></body></html>");
    r = await P.annulerChasses(["5571819"]);
    verifier("réponse qui n'est pas la page des ressources (session expirée) : pas annulée", r.annulees === 0);
    demandes.length = 0;
    r = await P.annulerChasses(["5569818"]);
    verifier("chasse sans lien « Annuler » : aucune requête", r.annulees === 0 && !demandes.length);

    /* ---------- 3. plusieurs chasses : une à la fois, pause, arrêt au premier échec ---------- */
    const deuxLiens = AVEC_LIEN.replace(`reste(963752, "chasse_5569818");</script>`, `reste(963752, "chasse_5569818");</script> - <a href="/Ressources.php?annuler=5569818">Annuler</a>`);
    w = contexte(deuxLiens);
    w.PageRessource.PAUSE_ANNULATION = 80;
    const instants = [];
    // chaque réponse retire la chasse annulée et garde le lien de l'autre
    let page = deuxLiens;
    w.$.get = (url) => {
        instants.push(Date.now());
        const id = url.split("=")[1];
        page = page.replace(`id="chasse_${id}"`, `id="x_${id}"`);
        return Promise.resolve(page);
    };
    r = await w.PageRessource.annulerChasses(["5569818", "5571819"]);
    verifier("deux chasses annulées l'une après l'autre, avec la pause entre les deux", r.annulees === 2 && instants.length === 2 && instants[1] - instants[0] >= 75, JSON.stringify([r, instants.map((t) => t - instants[0])]));
    let appels = 0;
    w.$.get = () => { appels++; return Promise.reject({status : 500}); };
    w.console.warn = () => {};
    r = await w.PageRessource.annulerChasses(["5569818", "5571819"]);
    verifier("premier échec : arrêt, la seconde n'est pas tentée", r.annulees === 0 && appels === 1);

    /* ---------- 4. bilan affiché après le rechargement ---------- */
    w = contexte(AVEC_LIEN);
    w.sessionStorage.setItem("allianzzz_chasseAnnulationEchec", JSON.stringify({annulees : 1, total : 3}));
    new w.PageRessource().boutonAnnulerChasses();
    verifier("après rechargement : bilan des annulations, puis oublié", /1 chasse\(s\) annulée\(s\) sur 3/.test((w.toasts || [])[0]) && !w.sessionStorage.getItem("allianzzz_chasseAnnulationEchec"), JSON.stringify(w.toasts));

    /* ---------- 5. affectation des ouvrières : préparée, pas envoyée ---------- */
    w = contexte(SANS_LIEN);
    let envois = 0;
    w.$("#ChangeRessource").on("click", (e) => { envois++; e.preventDefault(); });
    w.$("#ChangeRessource").closest("form").on("submit", (e) => { envois++; e.preventDefault(); });
    const affectables = Math.min(w.Jeu.ouvrieres, w.Jeu.terrain);
    w.$("#RecolteNourriture").val("0"); w.$("#RecolteMateriaux").val("0");
    new w.PageRessource().affecterOuvrieres(3, 30);
    const nourriture = w.numeral(w.$("#RecolteNourriture").val()).value(), materiaux = w.numeral(w.$("#RecolteMateriaux").val()).value();
    verifier("ratio 30 % : champs du jeu remplis", affectables > 0 && nourriture === Math.round(affectables * 0.3) && materiaux === affectables - nourriture, JSON.stringify({affectables, nourriture, materiaux}));
    verifier("ratio : rien n'est envoyé au jeu, un message invite à cliquer sur « Valider »", envois === 0 && /Cliquez sur « Valider »/.test(w.$("#o_affectationPrete").text()), w.$("#o_affectationPrete").text());
    new w.PageRessource().affecterOuvrieres(3, 30);
    verifier("répartition déjà en place : pas de message", envois === 0 && !w.$("#o_affectationPrete").length);
    w.$("#RecolteNourriture").val("0"); w.$("#RecolteMateriaux").val("0");
    new w.PageRessource().affecterOuvrieres(2, 0);
    verifier("mode nourriture : ouvrières libres en nourriture, toujours sans envoi", w.numeral(w.$("#RecolteNourriture").val()).value() === affectables && envois === 0 && w.$("#o_affectationPrete").length === 1);
    w = contexte(SANS_LIEN);
    envois = 0;
    w.$("#ChangeRessource").on("click", (e) => { envois++; e.preventDefault(); });
    w.monProfil.parametre.affectationRessource.valeur = 3;
    w.$("#RecolteNourriture").val("0"); w.$("#RecolteMateriaux").val("0");
    new w.PageRessource().affectation();
    verifier("ouverture de la page en mode Ratio : formulaire préparé, pas envoyé", envois === 0 && w.$("#o_affectationPrete").length === 1);

    console.log(`\n${ok} OK, ${ko} KO`);
})().catch((e) => { console.log("ERREUR", e); console.log(`\n${ok} OK, ${ko + 1} KO`); });

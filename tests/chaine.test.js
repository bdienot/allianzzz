// Tests : chaîne de l'alliance, version simple (Chaine) et bloc « Votre part du jour » de la boîte Convois
// (Chaine.etats, CommerceConvois.blocChaine), convois reçus (ConvoisRecus) et vues (VueChaine). Sans données du jeu.
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || path.join(__dirname, ".."));
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };

const dom = new JSDOM(`<html><body><span id="nb_nourriture">0</span><span id="nb_materiaux">1000000</span><div id="o_convoisListes"></div></body></html>`,
    {runScripts : "outside-only", url : "https://s4.fourmizzz.fr/Armee.php"});
const w = dom.window;
w.moment = require("moment"); w.numeral = require("numeral");
w.jQuery = w.$ = require("jquery")(w);
const ctx = dom.getInternalVMContext();
vm.runInContext(fs.readFileSync(path.join(repo, "js/lib/moment-locale-fr.js"), "utf8"), ctx);
if(!w.numeral.locales.fr) vm.runInContext(fs.readFileSync(path.join(repo, "js/lib/numeral-locale-fr.js"), "utf8"), ctx);
w.numeral.locale("fr"); w.moment.locale("fr");
w.chrome = {runtime : {getURL : (p) => "chrome-extension://x/" + p, getManifest : () => ({version : "0"})}};
require("./outils/faux_chrome_storage")(w);
w.Toast = {afficher : (o) => (w.toasts = w.toasts || []).push(o.text)};
w.confirm = () => true;
w.HTMLElement.prototype.scrollIntoView = function(){};
// fournis par le navigateur, absents du contexte de jsdom
w.TextEncoder = TextEncoder;
w.TextDecoder = TextDecoder;
for(const f of ["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Progression.js", "js/commun/Jeu.js",
    "js/donnees/couts.js", "js/modele/DemandeConvoi.js", "js/service/ForumAlliance.js", "js/service/ForumConvois.js", "js/service/Chaine.js", "js/service/ConvoisRecus.js", "js/page/CommerceConvois.js", "js/vue/VueChaine.js"]){
    let src = fs.readFileSync(path.join(repo, f), "utf8");
    src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
    vm.runInContext(src, ctx, {filename : f});
}
const {Chaine, CommerceConvois : CC, DemandeConvoi : D, VueChaine} = w;

// terrains de la feuille de l'alliance (jour 1) : base convoi 9 605 480
const terrains = {Gaulinx06 : 31433, Hexogen : 327730, "Bel-O-Kan" : 708575, Yoyosantos : 462757, Dragonox : 898006, Sproozy : 64450, Poupette : 560,
    Walk : 86438, Valouto : 365625, Mocte : 37868, Yadox : 187820, Bloody : 76150, Nikita : 94235, Thalnox : 76324, Messor77 : 54852, Franck67 : 99604,
    Lycaon : 21482, Zorgzebu : 8146};
const membres = Object.fromEntries(Object.entries(terrains).map(([pseudo, t]) => [pseudo, {pseudo, terrain : t}]));

// ---- 1. Calcul ----
const parts = Chaine.parts(membres), part = (p) => parts.membres.find((m) => m.pseudo === p).part;
verifier("part du jour : base de la feuille (9 605 480), Dragonox envoie 33 498 808, Zorgzebu reçoit 9 214 472",
    parts.base === 9605480 && part("Dragonox") === -33498808 && part("Zorgzebu") === 9214472 && part("Bel-O-Kan") === -24406120,
    JSON.stringify({base : parts.base, d : part("Dragonox"), z : part("Zorgzebu")}));
verifier("part du jour : la somme des parts est nulle, triée du plus gros donneur au plus gros receveur",
    Math.abs(parts.membres.reduce((s, m) => s + m.part, 0)) < parts.membres.length && parts.membres[0].pseudo === "Dragonox" && parts.membres.at(-1).pseudo === "Poupette");
verifier("terrain : cellule HTML « 12 345 », nombre de l'API, illisible",
    Chaine.terrain("<span>12 345</span>") === 12345 && Chaine.terrain(898006) === 898006 && Chaine.terrain("") === 0 && Chaine.terrain(undefined) === 0);
const avecInconnu = Chaine.parts({A : {terrain : 100}, B : {terrain : ""}, C : {terrain : 300}});
verifier("membre au terrain inconnu : hors du partage", avecInconnu.membres.length === 2 && avecInconnu.base === 200 * 48, JSON.stringify(avecInconnu));
const frais = Chaine.parts({A : {terrain : 100}, Moi : {terrain : 100}}, {pseudo : "moi", terrain : 300});
verifier("terrain du joueur : celui de l'entête du jeu, plus frais que la liste", frais.membres.find((m) => m.pseudo === "Moi").terrain === 300 && frais.base === 200 * 48);
verifier("sans membre au terrain connu : pas de part, même avec le terrain du joueur", Chaine.parts({}) === null && Chaine.parts({A : {terrain : 0}}) === null && Chaine.parts({}, {pseudo : "Moi", terrain : 1000}) === null);

// ---- 2. Place libre et état du jour ----
const H = 3600e3, T = Chaine.instantParis("2026-12-28", 20, 0), F = w.ForumConvois;
const cv = (donneur, destinataire, bois, arrivee, plus = {}) => ({donneur, destinataire, bois, nourriture : 0, arrivee, jour : Chaine.jour(arrivee), ...plus});
verifier("place estimée : moins la production et les convois arrivés depuis ; fiche de plus de 24 h ou absente : inconnue ; jamais négative",
    Chaine.placeEstimee({libre : 1000000, date : T - 12 * H}, 480000, 100000, T) === 660000 && Chaine.placeEstimee({libre : 5, date : T - 25 * H}, 0, 0, T) === null
    && Chaine.placeEstimee(null, 0, 0, T) === null && Chaine.placeEstimee({libre : 5, date : T - H}, 480000, 0, T) === 0);
const petites = Chaine.parts({Gros : {terrain : 3000}, Un : {terrain : 0.0001}, Deux : {terrain : 100}, Moi : {terrain : 100}}), base = petites.base;
const etatsDe = (convois, plus = {}) => Object.fromEntries(Chaine.etats({parts : petites, convois, moi : "moi", placeLibre : 1e9, ...plus}, T).map((e) => [e.pseudo, e]));
let e = etatsDe([]);
const fiche = (libre, age = 0) => new Map([["deux", {pseudo : "Deux", libre, capacite : 1e7, date : T - age}]]);
const partDeux = e.Deux.part;
verifier("sans l'extension : place inconnue, part connue mais rien à livrer ; donneur : rien", e.Deux.libre === null && !e.Deux.equipe && e.Deux.aLivrer === 0 && partDeux > 0 && e.Gros.part < 0 && e.Gros.aLivrer === 0);
e = etatsDe([cv("Gros", "deux", 1000, T - H), cv("Gros", "Deux", 2000, T + 2 * H), cv("Gros", "Deux", 4000, T + 10 * H), cv("Gros", "Deux", 9000, T - 26 * H)], {fiches : fiche(1e6)});
verifier("reçu : convois arrivés aujourd'hui ; en route : tous, même pour demain ; hier ne compte pas",
    e.Deux.recu === 1000 && e.Deux.route === 6000 && e.Deux.enRoute.length === 2 && e.Deux.aLivrer === partDeux - 7000, JSON.stringify(e.Deux));
verifier("envoyé par le donneur : arrivé aujourd'hui ou en route", e.Gros.envoye === 7000, e.Gros.envoye);
e = etatsDe([cv("Gros", "Deux", partDeux * 2, T - H)], {fiches : fiche(1e6)});
verifier("livré au-dessus de la part : tout est compté, plus rien à livrer", e.Deux.recu === partDeux * 2 && e.Deux.aLivrer === 0);
e = etatsDe([cv("Gros", "Deux", 300, T + H)], {fiches : fiche(1000)});
verifier("place libre plus petite que la part : à livrer limité, une fois déduit ce qui est en route", e.Deux.equipe && e.Deux.libre === 1000 && e.Deux.aLivrer === 700, JSON.stringify(e.Deux));
e = etatsDe([cv("Gros", "Deux", 300, T - H), cv("Gros", "Deux", 50, T - 3 * H)], {fiches : fiche(5000, 2 * H)});
verifier("convoi arrivé depuis la fiche : pris sur la place, pas celui d'avant", e.Deux.libre === Math.floor(5000 - 100 * 48 * 2 / 24 - 300), e.Deux.libre);
e = etatsDe([], {fiches : fiche(1000, 30 * H)});
verifier("fiche trop ancienne : rien à livrer, joueur toujours reconnu équipé", e.Deux.libre === null && e.Deux.equipe && e.Deux.aLivrer === 0);
verifier("page ouverte depuis une heure : ma place diminue de ma production et des convois arrivés", (() => {
    const moi = etatsDe([{donneur : "Bob", destinataire : "Moi", bois : 1000, nourriture : 0, arrivee : T - 60000, jour : Chaine.jour(T)}], {placeLibre : 1e6, releve : T - 3600000}).Moi;
    return moi.libre === Math.floor(1e6 - moi.production / 24 - 1000);
})());
verifier("ma place : celle du navigateur, pas ma fiche", etatsDe([], {placeLibre : 42}).Moi.libre === 42 && etatsDe([], {placeLibre : 42}).Moi.aLivrer === 42);
verifier("sans liste des membres : rien", Chaine.etats({parts : null}).length === 0);

// ---- 3. Bloc « Votre part du jour » ----
const texte = (html) => w.$("<div>").html(html).text().replace(/\s+/g, " ").trim();
const vueDe = (convois = [], fiches = new Map()) => { const v = new CC([], {fiches}, {horsCommerce : true}); v._notes = convois; v._lu = true; return v; };
const bloc = (v) => v.blocChaine(v.etats());
w.Alliance = {membresActuels : () => membres, monTerrain : () => 0};
w.monProfil = {pseudo : "Zorgzebu", niveauConstruction : {[w.CONSTR.ENTREPOT_MATERIAUX] : 11}, niveauRecherche : {}};
// lecture du stock posée plus tard : aucune production à déduire pendant le test
Chaine.RELEVE = Date.now() + 3600000;
const capacite = 500 + 1200 * Math.pow(2, 11);
verifier("capacité et place libre de mon entrepôt", Chaine.capacite() === capacite && Chaine.placeLibre() === capacite - 1000000);
{
    // entrepôt agrandi sans repasser par la page Construction (niveau 11 retenu) : la jauge du jeu donne le vrai niveau
    const avec = (pourcent, stock = 1000000) => {
        w.$("#tableau_boite_info").remove();
        w.$("#nb_materiaux").text(stock);
        w.$("body").append(`<div id="tableau_boite_info"><div class="jauge_nourriture" style="width:100%;"></div><div class="jauge_materiaux" style="width:${pourcent}%;"></div></div>`);
        return Chaine.capacite();
    }, cap = (n) => 500 + 1200 * Math.pow(2, n);
    verifier("jauge du jeu conforme au niveau retenu : capacité inchangée", avec(41) === cap(11) && avec(100, cap(11)) === cap(11));
    verifier("entrepôt agrandi d'un ou deux niveaux : reconnu à la jauge", avec(20) === cap(12) && avec(10) === cap(13) && avec(50, cap(11)) === cap(12));
    verifier("jauge presque vide ou incohérente : niveau retenu gardé", avec(4) === cap(11) && avec(90) === cap(11));
    w.$("#tableau_boite_info").remove();
    w.$("#nb_materiaux").text(1000000);
}
const maintenant = Date.now(), dans = (h) => maintenant + h * H, ligne = (html, pseudo) => w.$("<div>").html(html).find(".o_chaineAlliance tbody tr").filter((i, tr) => w.$(tr).find("td").first().text() === pseudo).find("td").toArray().map((td) => texte(w.$(td).html()));
let html = bloc(vueDe([cv("Dragonox", "Walk", 500000, dans(2))], new Map([["walk", {pseudo : "Walk", libre : 2000000, capacite : 2e7, date : maintenant + 60000}]])));
verifier("receveur : part, place libre, ni « Demander ma part » ni « Clore »", /\+ 9 214 472 bois/.test(texte(html)) && /Place libre dans votre entrepôt : 1 458 100/.test(texte(html)) && !/Demander ma part|Clore/.test(texte(html)), texte(html).slice(0, 400));
verifier("tableau : 18 membres, 6 colonnes", w.$(html).find(".o_chaineAlliance tbody tr").length === 18 && ligne(html, "Walk").length === 6);
const walk = ligne(html, "Walk");
verifier("ligne d'un membre équipé : place libre, convoi en route avec heure et expéditeur, à livrer limité", walk[2] === "2M / 20M" && html.includes('title="2 000 000 libre sur 20 000 000"') && ligne(html, "Zorgzebu")[2] === "1,5M / 2,5M" && walk[3] === "-" && /^500 000 · .*\(Dragonox\)$/.test(walk[4]) && /^1 500 000 ?Livrer 1,5M$/.test(walk[5]) && html.includes('title="Livrer 1 500 000 de bois"') && html.includes('<span class="o_livrerQte"> 1,5M</span>'), JSON.stringify(walk));
verifier("ligne d'un membre sans l'extension : part théorique en vert, place inconnue, aucun montant à livrer", ligne(html, "Lycaon")[1] === "+ " + w.numeral(part("Lycaon")).format("0,0") && ligne(html, "Lycaon")[2] === "inconnue" && ligne(html, "Lycaon")[5] === "-"
    && w.$("<div>").html(html).find(".o_chaineAlliance tbody tr").filter((i, tr) => w.$(tr).find("td").first().text() === "Lycaon").find("td").eq(1).hasClass("o_green"), JSON.stringify(ligne(html, "Lycaon")));
verifier("total à livrer : Walk et ma ligne, sans les places inconnues", texte(w.$("<div>").html(html).find(".o_chaineAlliance tfoot td").last().html()) === "2 958 100", texte(w.$("<div>").html(html).find(".o_chaineAlliance tfoot").html()));
verifier("place trop ancienne : aucun montant, pas de « Livrer » ; part déjà couverte : « complet »",
    (() => { const l = ligne(bloc(vueDe([], new Map([["walk", {pseudo : "Walk", libre : 2000000, capacite : 2e7, date : maintenant - 30 * H}]]))), "Walk"); return l[2] === "ancienne" && l[5] === "-"; })()
    && ligne(bloc(vueDe([cv("Dragonox", "Lycaon", part("Lycaon") + 1, dans(1))])), "Lycaon")[5] === "complet");
verifier("ni ma ligne ni celle d'un donneur : pas de « Livrer »", !/Livrer/.test(ligne(html, "Zorgzebu")[5]) && /envoyé 500 000/.test(ligne(html, "Dragonox")[5]), JSON.stringify(ligne(html, "Dragonox")));
html = bloc(vueDe([cv("Bob", "Zorgzebu", 2000000, dans(1))]));
verifier("trop de bois en route pour ma place : signalé", /2 000 000 en route : 541 900 de trop/.test(texte(html)), texte(html).slice(0, 500));
html = bloc(vueDe([], new Map([["walk", {pseudo : "Walk", libre : 0, capacite : 2e7, date : maintenant}]])));
verifier("entrepôt plein : dit, sans « Livrer »", ligne(html, "Walk")[5] === "entrepôt plein");
{
    const v = vueDe(); v._lu = false;
    verifier("forum lu en partie : signalé, aucun « Livrer »", /qu'en partie/.test(bloc(v)) && !/o_livrerPart/.test(bloc(v)));
}
w.monProfil.niveauConstruction = {};
verifier("niveau de l'entrepôt inconnu : avertissement", /ouvrez la page Construction/.test(bloc(vueDe())) && Chaine.capacite() === null);
w.monProfil.niveauConstruction = {[w.CONSTR.ENTREPOT_MATERIAUX] : 11};
w.monProfil.pseudo = "Dragonox";
html = bloc(vueDe([cv("Dragonox", "Walk", 12896744, dans(1))]));
verifier("donneur : part à envoyer, envoyé et pourcentage", /− 33 498 808 bois à envoyer/.test(texte(html)) && /en route : 12 896 744/.test(texte(html)) && /38 %/.test(texte(html)), texte(html).slice(0, 300));
verifier("résumé : membres à livrer pour un donneur, sans les places inconnues ; convois en route pour un receveur", CC.resume(vueDe().etats()).aLivrer === 0
    && CC.resume(vueDe([], new Map([["walk", {pseudo : "Walk", libre : 2000000, capacite : 2e7, date : maintenant}]])).etats()).aLivrer === 1 && CC.resume(vueDe([cv("Walk", "Dragonox", 1, dans(1))]).etats()).enRoute === 1);
w.monProfil.pseudo = "Zorgzebu";
verifier("receveur : pas de membres à livrer dans le résumé", CC.resume(vueDe().etats()).aLivrer === 0);
w.Alliance.membresActuels = () => ({"<b>X</b>" : {pseudo : "<b>X</b>", terrain : 10}, Zorgzebu : {terrain : 5000}});
html = bloc(vueDe([cv("<i>Y</i>", "<b>X</b>", 5, dans(1))]));
verifier("pseudos échappés", !w.$("<div>").html(html).find(".o_chaineAlliance tbody b, .o_chaineAlliance i").length && html.includes("&lt;b&gt;X"));
w.Alliance.membresActuels = () => ({});
verifier("liste des membres inconnue : invitation à ouvrir la page des membres", texte(bloc(vueDe())).includes("ouvrez la page des membres"));
w.Alliance.membresActuels = () => membres;

// ---- 4. Dates ----
verifier("jour du jeu à l'heure de Paris", Chaine.jour(Date.UTC(2026, 11, 17, 11)) === "2026-12-17" && Chaine.jour(Date.UTC(2026, 11, 17, 23, 30)) === "2026-12-18");
verifier("dates du forum : aujourd'hui, hier, « 07 déc. » de l'année la plus récente", F.jourForum("Bob aujourd'hui à 10h00", T) === "2026-12-28" && F.jourForum("hier à 22h10", T) === "2026-12-27" && F.jourForum("07 déc.", T) === "2026-12-07" && F.jourForum("", T) === null
    && F.jourForum("23 déc. 2025 à 10h00", T) === "2025-12-23" && F.jourAvant("2026-03-29", 1) === "2026-03-28" && F.jourAvant("2026-12-31", -1) === "2027-01-01");
verifier("date du forum avec l'heure : instant de Paris", F.instantForum("23 déc. à 16h33", T) === Date.parse("2026-12-23T16:33:00+01:00"));
verifier("heure d'arrivée : date ajoutée un autre jour", Chaine.heureParis(T + H, T) === "21h00" && Chaine.heureParis(T + 10 * H, T) === "29/12 06h00", Chaine.heureParis(T + 10 * H, T));

// ---- 5. Vues ----
{
    const un = cv("Yoyo", "Alpha", 12088532, T - H), jours = [un, cv("Dragonox", "Alpha", 9160073, T - 15 * H), cv("Alpha", "Beta", 100, T - 2 * H, {nourriture : 7000}), cv("Yoyo", "Alpha", 451847, T + 2 * H), cv("Yoyo", "<b>Z</b>", 30, T + 8 * H), cv("Hex", "Beta", 0, T - 30 * H, {nourriture : 500000})];
    const h = w.$("<div>").html(VueChaine.historiqueDetaille(jours, "Alpha", T)), tables = h.find("table"), txt = (q) => q.text().replace(/\s+/g, " ").trim();
    verifier("historique : un tableau par jour d'arrivée, demain d'abord", tables.toArray().map((t) => txt(w.$(t).find("caption .o_jourBouton"))).join("|") === "Demain, mardi 29 décembre|Aujourd'hui, lundi 28 décembre|Dimanche 27 décembre", tables.toArray().map((t) => txt(w.$(t).find("caption .o_jourBouton"))).join("|"));
    const auj = tables.eq(1), lignes = auj.find("tbody tr").toArray().map((tr) => w.$(tr).find("td").toArray().map((td) => txt(w.$(td))).join(";"));
    verifier("jour : mes convois d'abord, dans l'ordre d'arrivée, total du destinataire", lignes.join("|") === "Alphatotal 21 700 452;Dragonox;9 160 073;-;05h00;Arrivé|Yoyo;12 088 532;-;19h00;Arrivé|Yoyo;451 847;-;22h00;En route|Beta;Alpha;100;7 000;18h00;Arrivé", lignes.join("|"));
    verifier("jour : bois arrivé, en route, et par expéditeur", /Bois arrivé ?21 248 705 ?En route : 451 847/.test(txt(auj.find("tfoot"))) && /Par expéditeur : Yoyo 12 540 379, Dragonox 9 160 073, Alpha 100/.test(txt(auj.find("tfoot"))), txt(auj.find("tfoot")));
    verifier("jour sans bois : pommes affichées, pas de total par expéditeur", /500 000/.test(txt(tables.eq(2))) && !tables.eq(2).find(".o_histoPar").length);
    {
        const replies = () => tables.toArray().map((t) => w.$(t).hasClass("o_histoReplie")).join();
        verifier("historique : jours repliés, sauf ceux qui ont un convoi en route ; replié, le titre résume le jour", replies() === "false,false,true"
            && /^4 convois, 21 700 552 bois$/.test(txt(auj.find(".o_histoResume"))) && tables.eq(2).find(".o_jourBouton").attr("aria-expanded") === "false", replies() + " " + txt(auj.find(".o_histoResume")));
        VueChaine.brancher(h);
        tables.eq(2).find("caption").trigger("click");
        tables.eq(1).find(".o_jourBouton").trigger(w.$.Event("keydown", {key : "Enter"}));
        const apres = replies(), redessin = w.$("<div>").html(VueChaine.historiqueDetaille(jours, "Alpha", T)).find("table").toArray().map((t) => w.$(t).hasClass("o_histoReplie")).join();
        verifier("historique : le titre déplie ou replie le jour (clic ou Entrée), choix gardé au redessin", apres === "false,true,false" && redessin === apres && tables.eq(2).find(".o_jourBouton").attr("aria-expanded") === "true", apres + " / " + redessin);
        VueChaine._choix.clear();
    }
    verifier("historique : pseudos échappés, vide sans convoi", !h.find("tbody b").length && /Aucun convoi/.test(VueChaine.historiqueDetaille([], "Alpha", T)));
    const route = w.$("<div>").html(VueChaine.enCours(jours, "Alpha", T)), passe = w.$("<div>").html(VueChaine.historique(jours, "Alpha", T));
    verifier("Synthèse : convois en route, le prochain d'abord", route.find("tbody tr").length === 2 && /451 847/.test(txt(route.find("tbody tr").first())));
    verifier("Synthèse : résumé par jour, « convois » au pluriel, « convoi » au singulier", passe.find(".o_parJour > tbody > tr.o_jourLigne").length === 2 && !passe.find("details").length
        && w.$(passe.find("tr.o_jourLigne").first()).children("td").toArray().map((td) => txt(w.$(td))).slice(1).join("|") === "3|21 248 705|100|21 248 605", txt(passe));
    {
        const detail = passe.find(".o_parJour > tbody > tr.o_jourDetail"), l1 = passe.find("tr.o_jourLigne").first();
        verifier("Synthèse : détail de chaque jour dans le tableau, sous sa ligne, replié", detail.length === 2 && detail.toArray().every((d) => d.hidden && w.$(d).prev().is(".o_jourLigne"))
            && detail.eq(0).find("tbody tr").length === 3 && detail.eq(1).find("tbody tr").length === 1 && l1.find(".o_jourBouton").attr("aria-expanded") === "false");
        VueChaine.brancher(passe);
        l1.find(".o_jourBouton").trigger("click");
        const ouvert = !detail[0].hidden && detail[1].hidden && l1.find(".o_jourBouton").attr("aria-expanded") === "true";
        const redessine = w.$("<div>").html(VueChaine.historique(jours, "Alpha", T)).find("tr.o_jourDetail");
        l1.trigger("click");
        verifier("Synthèse : la date n'est pas un bouton du navigateur, Entrée la déplie quand même", !passe.find("button.o_jourBouton").length && (() => {
            l1.find(".o_jourBouton").trigger(w.$.Event("keydown", {key : "Enter"}));
            const ok = !detail[0].hidden;
            l1.trigger("click");
            return ok;
        })());
        verifier("Synthèse : un clic déplie le jour, il reste déplié au redessin, un second clic le replie", ouvert && !redessine[0].hidden && redessine[1].hidden && detail[0].hidden && !VueChaine._ouverts.size);
    }
    const mois = VueChaine.historiqueJoueur([{mois : "2026-12", total : 300, nb : 2, par : [{de : "<b>W</b>", bois : 300, nb : 2}], route : 40, partiel : false}, {mois : "2026-11", total : 100, nb : 1, par : [{de : "<b>W</b>", bois : 100, nb : 1}], route : 0, partiel : true}], "Bob"), div = w.$("<div>").html(mois);
    verifier("historique d'un joueur : total, mois, expéditeurs cumulés, pseudos neutralisés", /400 bois reçus en 3 convois/.test(div.text().replace(/\s+/g, " ")) && /partiel/.test(mois) && /40 en route/.test(div.text()) && !div.find("td b").length);
    verifier("historique d'un joueur : rien trouvé", /Aucun convoi/.test(VueChaine.historiqueJoueur([], "Bob")));
}

// ---- 6. Convois reçus : messages du jeu ----
const CR = w.ConvoisRecus, lu = CR.lireMessage("23/12/26 à 18h37 Dragonox vient de vous livrer 0 et 6 695 070 .");
verifier("message du jeu « vient de vous livrer » : expéditeur, pommes, bois, heure de Paris",
    lu && lu.de === "Dragonox" && lu.nourriture === 0 && lu.materiaux === 6695070 && lu.date === Date.parse("2026-12-23T18:37:00+01:00"), JSON.stringify(lu));
const luEte = CR.lireMessage("01/07/26 à 08h05 Hex-O gen vient de vous livrer 200 000 et 0.");
verifier("message du jeu : heure d'été, pseudo à tiret et espace, pommes seules ; autre message ignoré",
    luEte && luEte.de === "Hex-O gen" && luEte.nourriture === 200000 && luEte.date === Date.parse("2026-07-01T08:05:00+02:00")
    && CR.lireMessage("Votre livraison de 0 et 1 000 est arrivée chez Fourmi179486.") === null, JSON.stringify(luEte));

(async () => {
    const attendre = () => new Promise((r) => setTimeout(r, 20));
    // ---- 6 bis. Pages du jeu incomplètes ou vides ----
    {
        const avant = w.RequeteJeu, memoire = {lu : 1, conversations : {5 : "x"}, recus : {}};
        const page = async (html) => { w.localStorage.setItem(CR.CLE, JSON.stringify(memoire)); w.RequeteJeu = {fetch : async () => html}; vm.runInContext("RequeteJeu = globalThis.RequeteJeu", ctx); try{ await CR.lire(0); return "lu"; }catch(e){ return e.message; } };
        const erreur = await page("<html><body>Maintenance</body></html>");
        verifier("messagerie sans sa liste : erreur, conversations lues gardées", /liste des messages absente/.test(erreur) && w.localStorage.getItem(CR.CLE) === JSON.stringify(memoire), erreur);
        const vide = await page('<table id="table_liste_conversations"></table>');
        verifier("messagerie vraiment vide : lue", vide === "lu", vide);
        w.localStorage.removeItem(CR.CLE);
        w.RequeteJeu = avant;
        vm.runInContext("RequeteJeu = globalThis.RequeteJeu", ctx);
        const srcR = fs.readFileSync(path.join(repo, "js/page/Ressource.js"), "utf8"), notes = [];
        vm.runInContext(srcR + "\n;globalThis.PageRessource = PageRessource;", ctx, {filename : "Ressource.js"});
        const pr = Object.create(w.PageRessource.prototype);
        pr._boiteComptePlus = {enregistrer : (type, liste) => notes.push(type + liste.length)};
        pr.plus();
        w.$("body").append("<div id='boite_tdc'></div>");
        pr.plus();
        w.$("#boite_tdc").remove();
        verifier("page Ressources sans chasse : liste vidée ; autre page : rien", notes.join() === "chasse0", notes.join());
    }
    // ---- 7. Onglet Convois de la Synthèse ----
    const src = fs.readFileSync(path.join(repo, "js/page/Fourmiliere.js"), "utf8");
    vm.runInContext(src + "\n;" + [...src.matchAll(/^class (\w+)/gm)].map((m) => "globalThis." + m[1] + " = " + m[1] + ";").join(""), ctx, {filename : "Fourmiliere.js"});
    const P = F.prototype, demandes = [], periodes = [];
    P.convois = async (debut) => { periodes.push(debut); return [cv("Walk", "Exmembre", 5, Date.now() - H), cv("Walk", "Exmembre", 6, Date.now() + H)]; };
    P.historiqueJoueur = async (p) => { demandes.push(p); return [{mois : "2026-12", total : 42, nb : 1, par : [{de : "Walk", bois : 42, nb : 1}], route : 0, partiel : false}]; };
    w.$("body").append("<div id='o_fm_contenuChaine'></div>");
    const page = Object.create(w.PageFourmiliere.prototype);
    page.afficherChaine(7); await attendre();
    verifier("onglet Convois : en cours et historique, sans demandes", periodes[0] === F.jourAvant(Chaine.jour(), 6) && w.$("#o_fm_contenuChaine h3").toArray().map((x) => x.textContent.replace(/^\S+ /, "")).join() === "En cours,Historique,Historique par joueur", w.$("#o_fm_contenuChaine h3").text());
    const choix = w.$("#o_ch_pseudo option").toArray().map((o) => o.value);
    verifier("historique par joueur : liste des joueurs, rien de lu avant le clic", w.$("#o_ch_joueur").length === 1 && choix.includes("Exmembre") && !demandes.length, choix.join());
    w.$("#o_ch_pseudo").val("Exmembre"); w.$("#o_ch_joueurAfficher").click(); await attendre();
    page.afficherChaine(14); await attendre();
    verifier("historique affiché, et gardé quand la période change", demandes.join() === "Exmembre" && w.$("#o_ch_joueur").length === 1 && /42 bois reçus en 1 convoi/.test(w.$("#o_ch_joueurResultat").text()) && w.$("#o_ch_pseudo").val() === "Exmembre", w.$("#o_ch_joueur").text().slice(0, 300));
    w.$("#o_ch_joueurAfficher").click(); await attendre();
    verifier("bouton toujours actif après le rafraîchissement", demandes.length === 2 && !w.$("#o_ch_joueurAfficher").prop("disabled"));

    console.log(`\n${ok} OK, ${ko} KO`);
})().catch((erreur) => { console.log("ERREUR", erreur); console.log(`\n${ok} OK, ${ko + 1} KO`); });

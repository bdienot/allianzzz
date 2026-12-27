// Tests : chaîne de l'alliance, version simple (Chaine) et bloc « Votre part du jour » de la boîte Convois
// (CommerceConvois.blocChaine, « Demander ma part », limite de « Livrer », compteur du jour). Sans données du jeu.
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
verifier("bois à demander : la part, limitée à la place libre ; place inconnue : la part entière ; donneur : rien",
    Chaine.aDemander(9214472, 2486000) === 2486000 && Chaine.aDemander(1000, 5000) === 1000 && Chaine.aDemander(1000, null) === 1000
    && Chaine.aDemander(-5, 100) === 0 && Chaine.aDemander(1000, 0) === 0);

// ---- 2. Compteur du jour ----
const midi = new Date(2026, 11, 22, 12).getTime(), lendemain = new Date(2026, 11, 23, 9).getTime();
Chaine.compter(5000000, midi); Chaine.compter(2000000, midi); Chaine.compter(-1500000, midi);
const leJour = Chaine.envoyeAujourdhui(midi), leLendemain = Chaine.envoyeAujourdhui(lendemain);
Chaine.compter(-99999999, midi);
verifier("compteur : bois envoyé dans la journée, convoi annulé retiré, remis à zéro le lendemain, jamais négatif",
    leJour === 5500000 && leLendemain === 0 && Chaine.envoyeAujourdhui(midi) === 0, JSON.stringify({leJour, leLendemain}));

// ---- 3. Bloc « Votre part du jour » ----
w.Alliance = {membresActuels : () => membres, monTerrain : () => 0};
w.monProfil = {pseudo : "Zorgzebu", niveauConstruction : {[w.CONSTR.ENTREPOT_MATERIAUX] : 11}, niveauRecherche : {}};
const capacite = 500 + 1200 * Math.pow(2, 11);
const vue = new CC([], {}, {horsCommerce : true});
const texte = (html) => w.$("<div>").html(html).text().replace(/\s+/g, " ");
let html = vue.blocChaine();
verifier("receveur : part à recevoir, place libre, bouton « Demander ma part » limité à la place libre",
    /\+ 9\s214\s472 bois/.test(texte(html)) && texte(html).includes("Place libre dans votre entrepôt") && w.$(html).find("#o_demanderPart").attr("data-bois") === String(capacite - 1000000),
    texte(html).slice(0, 300));
verifier("tableau de l'alliance : tous les membres", w.$(html).find(".o_chaineAlliance tbody tr").length === 18);
const niveaux = w.monProfil.niveauConstruction;
w.monProfil.niveauConstruction = {};
const sansNiveau = vue.blocChaine();
w.monProfil.niveauConstruction = niveaux;
verifier("niveau de l'entrepôt inconnu : avertissement, demande sur la part entière",
    texte(sansNiveau).includes("Place libre de votre entrepôt de bois inconnue") && w.$(sansNiveau).find("#o_demanderPart").attr("data-bois") === "9214472", texte(sansNiveau).slice(0, 250));
w.Alliance = {membresActuels : () => ({...membres, "<b>X</b>" : {pseudo : "<b>X</b>", terrain : 1}}), monTerrain : () => 0};
const echappe = vue.blocChaine();
verifier("tableau de l'alliance : pseudo échappé", !w.$(echappe).find(".o_chaineAlliance b").length && echappe.includes("&lt;b&gt;X&lt;/b&gt;"));
w.Alliance = {membresActuels : () => membres, monTerrain : () => 0};
vue._demandes = [new D({sujet : "7", demandeur : "Zorgzebu", materiaux : 2000000, part : true}), new D({sujet : "8", demandeur : "Walk", materiaux : 5456456, part : true})];
html = vue.blocChaine();
const ligneWalk = w.$(html).find(".o_chaineAlliance tbody tr").filter((i, tr) => w.$(tr).find("td").first().text() === "Walk");
verifier("demande déjà ouverte : pas de nouveau bouton, reste affiché ; reste des demandes de chacun dans le tableau",
    !w.$(html).find("#o_demanderPart").length && /il reste 2\s000\s000 bois/.test(texte(html)),
    texte(html).slice(0, 300));
// demande toute en route, pas encore close : ni nouveau bouton, ni « Livrer » direct (sinon la part serait reçue deux fois)
const enRoute = new D({sujet : "10", demandeur : "Zorgzebu", materiaux : 2000000, part : true});
enRoute.convois = [{expediteur : "Dragonox", nourriture : 0, materiaux : 2000000, arrivee : Date.now() + 3600e3}];
const lycaon = new D({sujet : "11", demandeur : "Lycaon", materiaux : 500, part : true});
lycaon.convois = [{expediteur : "Dragonox", nourriture : 0, materiaux : 500, arrivee : Date.now() - 1000}];
vue._demandes = [enRoute, lycaon];
const html2 = vue.blocChaine(), boutons2 = w.$(html2).find(".o_livrerPart").map((i, b) => w.$(b).attr("data-pseudo")).get();
verifier("demande en route ou livrée mais pas close : pas de « Demander ma part », invitation à la clore ; pas de « Livrer » direct pour ce membre",
    !w.$(html2).find("#o_demanderPart").length && texte(html2).includes("clôturez-la une fois reçue") && !boutons2.includes("Lycaon") && boutons2.includes("Poupette"),
    texte(html2).slice(0, 300) + " | " + boutons2.join());
vue._demandes = [new D({sujet : "7", demandeur : "Zorgzebu", materiaux : 2000000, part : true}), new D({sujet : "8", demandeur : "Walk", materiaux : 5456456, part : true})];
verifier("tableau : reste de la demande de Walk", /5\s456\s456/.test(ligneWalk.find("td").eq(2).text()), ligneWalk.text());
{
    // actions du tableau de la chaîne : « Livrer » sert la demande de part d'un autre, « Clore » ferme la mienne
    const h = w.$("<div>").html(vue.blocChaine()), ligne = (p) => h.find("tbody tr").filter((i, tr) => w.$(tr).find("td").first().text() === p);
    verifier("tableau de la chaîne : « Livrer » sur la demande de part de Walk, « Clore » sur la mienne",
        ligne("Walk").find(".o_livrer").attr("data-sujet") === "8" && ligne("Zorgzebu").find(".o_clore").attr("data-sujet") === "7"
        && !ligne("Walk").find(".o_livrerPart").length, h.find("tbody").html().slice(0, 300));
    // colonne « En route » : convois de la demande de part et livraisons directes pas encore arrivés, avec arrivée et expéditeur
    const walk = new D({sujet : "8", demandeur : "Walk", materiaux : 5456456, part : true});
    walk.convois = [{expediteur : "Dragonox", nourriture : 0, materiaux : 1000, arrivee : Date.now() + 3600e3},
        {expediteur : "Bel-O-Kan", nourriture : 0, materiaux : 500, arrivee : Date.now() - 1000}];
    const vueRoute = new CC([], {}, {horsCommerce : true});
    vueRoute._demandes = [walk];
    vueRoute._forum = {servisAujourdhui : new Set(), directsAujourdhui : new Map([["lycaon", 700]]),
        livraisonsAujourdhui : [{donneur : "Dragonox", pseudo : "Lycaon", bois : 700, arrivee : Date.now() + 7200e3}]};
    const hr = w.$("<div>").html(vueRoute.blocChaine()), route = (p) => hr.find("tbody tr").filter((i, tr) => w.$(tr).find("td").first().text() === p).find("td").eq(3).text();
    verifier("colonne « En route » : convoi de la demande et livraison directe pas encore arrivés, heure et expéditeur ; convoi arrivé absent",
        /1\s000 · (\d{2}\/\d{2} )?\d{2}h\d{2}.*Dragonox/.test(route("Walk")) && !/Bel-O-Kan/.test(route("Walk")) && /700 · .*Dragonox/.test(route("Lycaon")) && route("Poupette") === "-",
        route("Walk") + " | " + route("Lycaon"));
    const cellule = (p, i) => hr.find("tbody tr").filter((j, tr) => w.$(tr).find("td").first().text() === p).find("td").eq(i).text().replace(/\s+/g, " ").trim();
    verifier("tableau de la chaîne : 5 colonnes ; « Reçu (total) » : convoi arrivé et part reçue en %, rien pour un convoi en route ; total de l'alliance",
        hr.find("thead th").map((i, th) => w.$(th).text()).get().join("|") === "Membre|Part du jour|Demande de sa part|En route (arrivée)|Reçu (total)"
        && /^500 \(\d+ %\)$/.test(cellule("Walk", 4)) && cellule("Lycaon", 4) === "-" && hr.find("tbody tr").first().find("td").length === 5
        && /1\s700/.test(hr.find("tfoot td").eq(1).text()) && /^500$/.test(hr.find("tfoot td").eq(2).text().replace(/\s+/g, "")),
        cellule("Walk", 4) + " | " + cellule("Lycaon", 4) + " | " + hr.find("tfoot").text());
    verifier("« Livrer » et « Clore » sous l'état de la demande, dans la même colonne",
        hr.find("tbody tr").filter((j, tr) => w.$(tr).find("td").first().text() === "Lycaon").find("td").eq(2).find(".o_livrerPart").length === 1);
    // convoi à recevoir vu dans le jeu, sans annonce sur le forum (expéditeur sans l'extension)
    {
        const arr = Date.now() + 7 * 3600e3, vueE = new CC([], {}, {horsCommerce : true}),
            mienne = new D({sujet : "7", demandeur : "Zorgzebu", materiaux : 9214472, part : true}),
            lire = () => { const x = w.$("<div>").html(vueE.blocChaine()); return x.find("tbody tr.o_mienne td").map((i, td) => w.$(td).text().replace(/\s+/g, " ")).get(); };
        vueE._demandes = [mienne];
        w.localStorage.setItem(CC.CLE_ENTRANTS, JSON.stringify([{de : "Yadox", bois : 9000000, arrivee : arr}, {de : "Walk", bois : 5, arrivee : Date.now() - 1000}]));
        const l1 = lire();
        verifier("convoi entrant non annoncé : « En route » de ma ligne et reste de ma demande diminué ; convoi arrivé ignoré",
            /9 000 000 · .*Yadox/.test(l1[3]) && !/Walk/.test(l1[3]) && /reste 214 472/.test(l1[2]), l1.join(" | "));
        mienne.convois = [{id : "a", expediteur : "yadox", nourriture : 0, materiaux : 9000000, annonce : {n : 0, m : 9000000}, arrivee : arr + 60000}];
        const l2 = lire();
        verifier("convoi entrant déjà annoncé sur le forum : compté une seule fois", (l2[3].match(/9 000 000/g) || []).length === 1 && /reste 214 472/.test(l2[2]), l2.join(" | "));
        const hist = VueChaine.historiqueDetaille({debut : "2026-01-01", demandes : [], convois : [{jour : "2026-12-27", type : "jeu", donneur : "Yadox", destinataire : "Zorgzebu", bois : 5, arrivee : arr}]}, "Zorgzebu");
        verifier("historique : convoi vu dans le jeu, en route dans le tableau d'aujourd'hui", /Aujourd'hui/.test(hist) && />En route</.test(hist) && /sans demande/.test(hist));
        w.localStorage.removeItem(CC.CLE_ENTRANTS);
    }
    // page Commerce : la chaîne de l'alliance est toujours affichée (pas repliable)
    const surCommerce = new CC([], {}, {});
    surCommerce._demandes = vue._demandes;
    const hc = w.$("<div>").html(surCommerce.blocChaine());
    verifier("page Commerce : tableau de la chaîne toujours affiché", !hc.find("details").length && hc.find(".o_chaineAlliance tbody tr").length > 0);
}
vue._demandes = [];
w.monProfil.pseudo = "Dragonox";
Chaine.compter(12896744);
html = vue.blocChaine();
verifier("donneur : part à envoyer, bois envoyé aujourd'hui et pourcentage", /− 33\s498\s808 bois à envoyer/.test(texte(html)) && /12\s896\s744/.test(texte(html)) && texte(html).includes("38 %"), texte(html).slice(0, 300));
verifier("donneur : « Livrer » limité à ce qu'il reste à envoyer de sa part", CC.restePart() === 33498808 - 12896744, String(CC.restePart()));
w.monProfil.pseudo = "Zorgzebu";
verifier("receveur : pas de limite à « Livrer » (pas donneur)", CC.restePart() === null);
w.monProfil.parametre = {chaine : {valeur : false}};
verifier("pas de préférence pour sortir de la chaîne : bloc et limite toujours là (une ancienne valeur enregistrée est sans effet)",
    vue.blocChaine() !== "" && w.$("<div>").html(vue.blocChaine()).find(".o_chaine").length === 1);
delete w.monProfil.parametre;
w.Alliance = {membresActuels : () => ({}), monTerrain : () => 0};
verifier("liste des membres inconnue : invitation à ouvrir la page des membres", texte(vue.blocChaine()).includes("ouvrez la page des membres"));

// ---- 4. « Demander ma part » ----
(async () => {
    w.Alliance = {membresActuels : () => membres, monTerrain : () => 0};
    // les blocs ci-dessus avec une demande ouverte ont retenu la part comme demandée aujourd'hui
    w.localStorage.removeItem(Chaine.CLE_DEMANDE);
    const publiees = [];
    const forum = {creerDemande : async (d) => { publiees.push(d); }, demandes : async () => publiees};
    const vue2 = new CC([], forum, {horsCommerce : true});
    await vue2.charger();
    const bouton = w.$("#o_demanderPart");
    const bois = Number(bouton.attr("data-bois"));
    bouton.trigger("click");
    await new Promise((r) => setTimeout(r, 10));
    const d = publiees[0];
    verifier("« Demander ma part » : demande de bois publiée, du montant affiché, avec son commentaire",
        publiees.length === 1 && d.materiaux === bois && d.nourriture === 0 && d.commentaire === Chaine.COMMENTAIRE, JSON.stringify(publiees));
    const relue = D.depuisSujet({id : "1", messages : [{id : "1", auteur : "Zorgzebu", texte : D.messageDemande(d)}]});
    verifier("demande de la part : marquée p=1 sur le forum et relue comme telle ; une demande ordinaire ne l'est pas",
        /;p=1/.test(D.messageDemande(d)) && relue.part === true && relue.commentaire === Chaine.COMMENTAIRE
        && D.depuisSujet({id : "2", messages : [{id : "1", auteur : "X", texte : D.messageDemande({nourriture : 0, materiaux : 5})}]}).part === false);
    // demande de part publiée par une version sans marque p : reconnue à son commentaire (bois seul, sans échéance)
    const ancienne = (champs) => D.depuisSujet({id : "3", messages : [{id : "1", auteur : "Zorgzebu", texte : D.messageDemande(champs).replace(/;p=1/, "")}]}).part;
    verifier("demande de part d'une ancienne version (sans p=1) : reconnue à son commentaire, pas avec des pommes ou une échéance",
        ancienne({nourriture : 0, materiaux : 9, commentaire : Chaine.COMMENTAIRE}) === true
        && ancienne({nourriture : 3, materiaux : 9, commentaire : Chaine.COMMENTAIRE}) === false
        && ancienne({nourriture : 0, materiaux : 9, echeance : "2026-12-30", commentaire : Chaine.COMMENTAIRE}) === false
        && ancienne({nourriture : 0, materiaux : 9, commentaire : "Pour la construction"}) === false);
    // demande close dans la journée : plus de bouton avant le lendemain
    publiees.length = 0;
    await vue2.charger();
    verifier("part déjà demandée aujourd'hui, demande close : pas de nouveau bouton avant demain",
        Chaine.demandeeAujourdhui() && !w.$("#o_demanderPart").length && texte(w.$("#o_convoisListes").html()).includes("déjà demandé votre part aujourd'hui")
        && !Chaine.demandeeAujourdhui(Chaine.instantParis(w.ForumConvois.jourAvant(Chaine.jour(), -1), 12, 0)), texte(w.$("#o_convoisListes").html()).slice(0, 300));
    // sujets supprimés du forum : la part notée il y a 10 minutes (ou par une version précédente, sans l'instant) est
    // oubliée, le bouton revient ; une part reçue aujourd'hui d'après le forum reste notée
    for(const note of [Chaine.jour() + "|" + (Date.now() - 10 * 60000), Chaine.jour()]){
        w.localStorage.setItem(Chaine.CLE_DEMANDE, note);
        const vueVide = new CC([], {demandes : async () => [], incomplet : false}, {horsCommerce : true});
        await vueVide.charger();
        verifier(`sujets de la demande supprimés du forum (note « ${note.includes("|") ? "jour|instant" : "jour"} ») : « Demander ma part » revient`,
            !Chaine.demandeeAujourdhui() && w.$("#o_demanderPart").length === 1, texte(w.$("#o_convoisListes").html()).slice(0, 300));
    }
    w.localStorage.setItem(Chaine.CLE_DEMANDE, Chaine.jour() + "|" + (Date.now() - 10 * 60000));
    const vueServi = new CC([], {demandes : async function(){ this.servisAujourdhui = new Set(["zorgzebu"]); return []; }, incomplet : false}, {horsCommerce : true});
    await vueServi.charger();
    const vueEnPartie = new CC([], {demandes : async function(){ this.incomplet = true; return []; }}, {horsCommerce : true});
    await vueEnPartie.charger();
    verifier("part reçue aujourd'hui, ou forum lu en partie : la note est gardée", Chaine.demandeeAujourdhui() && !w.$("#o_demanderPart").length);
    w.localStorage.removeItem(Chaine.CLE_DEMANDE);

    // ---- 4 bis. demande ordinaire de bois, et part reçue aujourd'hui (demande close) ----
    w.monProfil.pseudo = "Zorgzebu";
    w.localStorage.removeItem(Chaine.CLE_DEMANDE);
    const vueAutre = new CC([], {demandes : async () => [new D({sujet : "20", demandeur : "Zorgzebu", materiaux : 5000000}), new D({sujet : "21", demandeur : "Lycaon", materiaux : 5000000})]}, {horsCommerce : true});
    await vueAutre.charger();
    const directsAutre = w.$("#o_convoisListes .o_livrerPart").map((i, b) => w.$(b).attr("data-pseudo")).get();
    verifier("demande de bois ordinaire (construction…) : hors de la chaîne, « Demander ma part » et « Livrer » direct restent",
        w.$("#o_demanderPart").length === 1 && directsAutre.includes("Lycaon"), directsAutre.join());
    const forumServi = {demandes : async function(){ this.servisAujourdhui = new Set(["zorgzebu", "lycaon"]); return []; }};
    const vueServie = new CC([], forumServi, {horsCommerce : true});
    await vueServie.charger();
    const directsServis = w.$("#o_convoisListes .o_livrerPart").map((i, b) => w.$(b).attr("data-pseudo")).get();
    verifier("part demandée et close aujourd'hui (lue sur le forum) : pas de nouveau bouton, pas de « Livrer » direct, « reçue aujourd'hui »",
        !w.$("#o_demanderPart").length && !directsServis.includes("Lycaon") && directsServis.includes("Poupette")
        && texte(w.$("#o_convoisListes").html()).includes("reçue aujourd'hui") && Chaine.demandeeAujourdhui(), directsServis.join());
    w.localStorage.removeItem(Chaine.CLE_DEMANDE);
    // livraisons directes du jour : déduites du bouton « Livrer » des autres et de « Demander ma part »
    const forumDirects = {demandes : async function(){ this.directsAujourdhui = new Map([["lycaon", part("Lycaon")], ["poupette", 1000], ["zorgzebu", 214472]]); return []; }};
    await new CC([], forumDirects, {horsCommerce : true}).charger();
    const lignesDirects = w.$("#o_convoisListes .o_livrerPart").map((i, b) => w.$(b).attr("data-pseudo") + "=" + w.$(b).attr("data-bois")).get();
    verifier("livraison directe du jour : plus de « Livrer » pour une part reçue, reste seulement pour une part entamée ; ma part à demander diminue",
        !lignesDirects.some((l) => l.startsWith("Lycaon=")) && lignesDirects.includes("Poupette=" + (part("Poupette") - 1000))
        && texte(w.$("#o_convoisListes").html()).includes("livrée directement") && Number(w.$("#o_demanderPart").attr("data-bois")) <= 9214472 - 214472,
        lignesDirects.join() + " / " + w.$("#o_demanderPart").attr("data-bois"));
    // date du dernier message d'un sujet, et jour à Paris
    const midi = Date.UTC(2026, 11, 17, 11, 0), minuitParis = Date.UTC(2026, 11, 17, 23, 30);
    verifier("jour du jeu à l'heure de Paris, et dernier message du jour reconnu dans la liste des sujets",
        Chaine.jour(midi) === "2026-12-17" && Chaine.jour(minuitParis) === "2026-12-18"
        && w.ForumConvois.estAujourdhui("Fourmilion 17 déc. à 21h47", midi) && !w.ForumConvois.estAujourdhui("Fourmilion 16 déc. à 21h47", midi)
        && !w.ForumConvois.estAujourdhui("", midi), Chaine.jour(minuitParis));
    // demandes de part closes aujourd'hui, relues du forum : faite aujourd'hui (part reçue) ou hier (pas reçue aujourd'hui)
    const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
        enTexte = (iso) => { const [, mm, jj] = iso.split("-").map(Number); return `${String(jj).padStart(2, "0")} ${MOIS[mm - 1]} à 10h00`; },
        auj = enTexte(Chaine.jour()), hier = enTexte(Chaine.jour(Date.now() - 24 * 3600000));
    const sujetHtml = (id, qui, dateDemande) => `<div><h2>T</h2>
        <div class="auteurForum"><a href="Membre.php?Pseudo=${qui}">${qui}</a><br/><span> ${dateDemande}</span></div>
        <div class="messageForum"><div id="editTopic${id}">Demande de convoi<br/>ALZ1;d;m=500;p=1</div></div>
        <div class="auteurForum"><a href="Membre.php?Pseudo=${qui}">${qui}</a><br/><span> ${auj}</span></div>
        <div class="messageForum"><div id="editMessage${id}1">Demande close.<br/>ALZ1;f</div></div></div>`;
    const pages = {31 : sujetHtml(31, "Lycaon", auj), 32 : sujetHtml(32, "Poupette", hier)};
    const contenuReponse = w.ForumAlliance.contenuReponse;
    w.ForumAlliance.contenuReponse = (id) => w.$(pages[id]);
    w.localStorage.removeItem(w.ForumConvois.CLE_CACHE);
    // onglet Chaîne de la Synthèse : historique lu du forum (demandes de part et livraisons directes de la période)
    {
        const FC = w.ForumConvois, jourAuj = Chaine.jour(), [aa, mm, jj] = jourAuj.split("-");
        verifier("dates du forum : aujourd'hui, hier, « 07 déc. » (année la plus récente) ; jour d'un sujet des livraisons",
            FC.jourForum("Bob aujourd'hui à 10h00") === jourAuj && FC.jourForum("hier à 22h10") === FC.jourAvant(jourAuj, 1)
            && FC.jourForum("Bob " + enTexte(jourAuj)) === jourAuj && FC.jourForum("") === null
            && FC.jourLivraisons(`Chaîne : livraisons directes du ${jj}/${mm}/${aa}`) === jourAuj && FC.jourLivraisons("[Ouverte] Bob : 5 bois") === null
            && FC.jourForum("23 déc. 2025 à 10h00") === "2025-12-23" && FC.jourAvant("2026-03-29", 1) === "2026-03-28" && FC.jourAvant("2027-01-01", 1) === "2026-12-31"
            && FC.jourForum("hier à 00h10", Date.UTC(2026, 2, 29, 22, 30)) === "2026-03-29");
        const passe = Math.round((Date.now() - 3600000) / 1000), futur = Math.round((Date.now() + 3600000) / 1000);
        const vieux = enTexte(Chaine.jour(Date.now() - 20 * 86400000));
        const pagesH = {
            41 : `<div><div class="auteurForum"><a href="Membre.php?Pseudo=Zorgzebu">Zorgzebu</a><br/><span> ${auj}</span></div>
                <div class="messageForum"><div id="editTopic41">Demande<br/>ALZ1;d;m=900;p=1</div></div>
                <div class="auteurForum"><a href="Membre.php?Pseudo=Dragonox">Dragonox</a><br/><span> ${auj}</span></div>
                <div class="messageForum"><div id="editMessage411">Convoi<br/>ALZ1;c;i=k1;m=300;a=${passe}</div></div>
                <div class="auteurForum"><a href="Membre.php?Pseudo=Walk">Walk</a><br/><span> ${auj}</span></div>
                <div class="messageForum"><div id="editMessage412">Convoi<br/>ALZ1;c;i=k2;m=200;a=${futur}</div></div></div>`,
            42 : `<div><div class="auteurForum"><a href="Membre.php?Pseudo=Walk">Walk</a><br/><span> ${auj}</span></div>
                <div class="messageForum"><div id="editTopic42">Demande<br/>ALZ1;d;m=50</div></div></div>`,
            43 : `<div><div class="auteurForum"><a href="Membre.php?Pseudo=Dragonox">Dragonox</a><br/><span> ${auj}</span></div>
                <div class="messageForum"><div id="editTopic43">${w.DemandeConvoi.messageLivraison({id : "q", materiaux : 1000, arrivee : Date.now() - 60000}, "Lycaon").replace(/\n/g, "<br/>")}</div></div></div>`};
        const lus = [];
        w.ForumAlliance.contenuReponse = (id) => w.$(pagesH[id]);
        w.localStorage.removeItem(FC.CLE_CACHE);
        const fh = new FC({consulterSujet : async (id) => { lus.push(id); return id; }});
        fh.section = async () => "1";
        fh._liste = async () => [{id : "41", titre : "[Ouverte] Zorgzebu : 900 bois", reponses : 2, dernier : "Walk " + auj},
            {id : "42", titre : "[Ouverte] Walk : 50 bois", reponses : 0, dernier : "Walk " + auj},
            {id : "43", titre : `Chaîne : livraisons directes du ${jj}/${mm}/${aa}`, reponses : 0, dernier : "Dragonox " + auj},
            {id : "44", titre : "[Close] Vieux : 5 bois", reponses : 0, dernier : "Vieux " + vieux}];
        const suivi = await fh.historiqueChaine(7);
        const lusAvant = lus.length;
        await fh.historiqueChaine(7);
        verifier("historique de la chaîne : convois des demandes de part et livraisons directes, demande ordinaire et sujet ancien écartés, sujets gardés",
            suivi.convois.length === 3 && suivi.convois.filter((c) => c.type === "demande").length === 2
            && suivi.convois.some((c) => c.type === "direct" && c.donneur === "Dragonox" && c.destinataire === "Lycaon" && c.bois === 1000)
            && suivi.demandes.length === 1 && suivi.demandes[0].demandeur === "Zorgzebu" && suivi.demandes[0].livre === 300 && suivi.demandes[0].route === 200
            && suivi.demandes[0].reste === 400 && !lus.includes("44") && lusAvant === 3 && lus.length === 3, JSON.stringify({suivi, lus}));
        const V = w.VueChaine, html = (x) => w.$("<div>").html(x);
        const enCours = html(V.enCours(suivi, "Zorgzebu")), hist = html(V.historique(suivi, "Zorgzebu")), ouv = html(V.demandesOuvertes(suivi, "Zorgzebu"));
        verifier("onglet Chaîne : en cours (convoi en route), demandes de part ouvertes, historique du jour avec envoyé et reçu par le joueur",
            enCours.find("tbody tr").length === 1 && /Walk/.test(enCours.text()) && ouv.find("tbody tr.o_mienne").length === 1
            && /1[  ,.]?300/.test(hist.find("tbody tr").first().text()) && hist.find("details").length === 1,
            enCours.text() + " | " + hist.find("tbody tr").first().text());
        // deux sujets du même jour lus ensemble (doublon compté une fois, annulation écrite dans l'autre sujet), demande de
        // part ouverte ancienne gardée, demande de pommes pas lue
        w.localStorage.removeItem(FC.CLE_CACHE);
        const L2 = (id, auteur, texte) => `<div class="auteurForum"><a href="Membre.php?Pseudo=${auteur}">${auteur}</a><br/><span> ${auj}</span></div>
            <div class="messageForum"><div id="editMessage${id}">${texte.replace(/\n/g, "<br/>")}</div></div>`;
        pagesH[45] = `<div>${L2("451", "Dragonox", w.DemandeConvoi.messageLivraison({id : "q", materiaux : 1000, arrivee : Date.now() - 60000}, "Lycaon"))}
            ${L2("452", "Dragonox", w.DemandeConvoi.messageAnnulation("q"))}</div>`;
        pagesH[47] = `<div><div class="auteurForum"><a href="Membre.php?Pseudo=Vieux">Vieux</a><br/><span> ${vieux}</span></div>
            <div class="messageForum"><div id="editTopic47">Demande<br/>ALZ1;d;m=9;p=1</div></div></div>`;
        lus.length = 0;
        fh._liste = async () => [{id : "43", titre : `Chaîne : livraisons directes du ${jj}/${mm}/${aa}`, reponses : 0, dernier : auj},
            {id : "45", titre : `Chaîne : livraisons directes du ${jj}/${mm}/${aa}`, reponses : 1, dernier : auj},
            {id : "47", titre : "[Ouverte] Vieux : 9 bois", reponses : 0, dernier : vieux},
            {id : "48", titre : "[Ouverte] Walk : 5 pommes", reponses : 0, dernier : auj}];
        const suivi2 = await fh.historiqueChaine(7);
        verifier("historique : sujets d'un même jour lus ensemble (annulation écrite dans l'autre), demande ouverte ancienne gardée, pommes pas lues",
            suivi2.convois.filter((c) => c.type === "direct").length === 0 && suivi2.demandes.length === 1 && suivi2.demandes[0].demandeur === "Vieux"
            && !lus.includes("48") && html(V.historique(suivi2, "Zorgzebu")).find("details").length === 0, JSON.stringify({suivi2, lus}));
        // demande ouverte illisible (sujet lu sans message) : lecture marquée incomplète, rien n'est gardé
        pagesH[49] = "<div></div>";
        w.localStorage.removeItem(FC.CLE_CACHE);
        const fi = new FC({consulterSujet : async (id) => id});
        fi.section = async () => "1";
        fi._liste = async () => [{id : "49", titre : "[Ouverte] Lycaon : 9 bois", reponses : 0, dernier : auj}];
        const lues = await fi.demandes();
        verifier("demande ouverte illisible : lecture incomplète signalée (boutons de la chaîne masqués)", fi.incomplet === true && lues.length === 0);
        w.localStorage.removeItem(FC.CLE_CACHE);
        w.localStorage.removeItem(FC.CLE_CACHE);
    }
    w.ForumAlliance.contenuReponse = (id) => w.$(pages[id]);
    const fc = new w.ForumConvois({consulterSujet : async (id) => id});
    fc.section = async () => "1";
    fc._liste = async () => [{id : "31", titre : "[Close] Lycaon : 500 bois", reponses : 1, dernier : "Lycaon " + auj},
        {id : "32", titre : "[Close] Poupette : 500 bois", reponses : 1, dernier : "Poupette " + auj}];
    const ouvertes = await fc.demandes();
    w.ForumAlliance.contenuReponse = contenuReponse;
    w.localStorage.removeItem(w.ForumConvois.CLE_CACHE);
    verifier("demande de part faite aujourd'hui et close : reçue aujourd'hui ; faite hier, close aujourd'hui : pas reçue aujourd'hui",
        ouvertes.length === 0 && fc.servisAujourdhui.has("lycaon") && !fc.servisAujourdhui.has("poupette"), JSON.stringify([...fc.servisAujourdhui]));
    // joueur absent de la liste enregistrée (arrivée récente) : il a quand même sa part
    const avecMoi = Chaine.parts({A : {terrain : 100}}, {pseudo : "Nouveau", terrain : 300});
    verifier("joueur pas encore dans la liste des membres : il entre dans le partage avec son terrain",
        avecMoi && avecMoi.membres.length === 2 && Chaine.maPart(avecMoi, "nouveau").part === -4800, JSON.stringify(avecMoi));

    // ---- 5. « Livrer » direct depuis le tableau ----
    w.monProfil.pseudo = "Dragonox";
    const vue3 = new CC([], {demandes : async () => [new D({sujet : "9", demandeur : "Walk", materiaux : 1000, part : true})]}, {horsCommerce : true});
    await vue3.charger();
    const boutons = w.$("#o_convoisListes .o_livrerPart").map((i, b) => w.$(b).attr("data-pseudo")).get();
    verifier("tableau : « Livrer » pour les receveurs sans demande ouverte, pas pour un donneur ni pour un membre qui a une demande",
        boutons.includes("Zorgzebu") && boutons.includes("Lycaon") && !boutons.includes("Walk") && !boutons.includes("Dragonox") && !boutons.includes("Bel-O-Kan"), boutons.join());
    let navigue = null;
    w.Jeu.naviguer = (url) => { navigue = url; };
    w.$("#o_convoisListes .o_livrerPart[data-pseudo='Lycaon']").trigger("click");
    const memo = JSON.parse(w.sessionStorage.getItem(CC.CLE_LIVRER) || "null");
    verifier("hors de la page Commerce : « Livrer » ouvre la page Commerce avec le membre et sa part", navigue === "commerce.php" && memo && memo.pseudo === "Lycaon" && memo.bois === part("Lycaon"), JSON.stringify(memo));
    // sur la page Commerce : formulaire du jeu rempli, limité au reste de la part du donneur
    w.$("body").append(`<form><input id="pseudo_convoi"/><input id="input_nbNourriture"/><input id="input_nbMateriaux"/><input name="convoi" type="submit"/></form>`);
    w.PageCommerce = {ouvrieresDisponibles : () => null, variableScript : () => 1e12};
    w.localStorage.removeItem(Chaine.CLE_JOUR);
    Chaine.compter(30000000);
    const surPage = new CC([], {}, {});
    surPage.livrerPart("Lycaon", part("Lycaon"));
    const prevu = JSON.parse(w.sessionStorage.getItem(CC.CLE_PREVU) || "null");
    verifier("sur la page Commerce : formulaire rempli avec le reste de la part du donneur (plus petit que la part du receveur)",
        w.$("#pseudo_convoi").val() === "Lycaon" && w.$("#input_nbMateriaux").val() === String(33498808 - 30000000) && w.$("#input_nbNourriture").val() === "0"
        && prevu && prevu.sujet === null && prevu.demandeur === "Lycaon", JSON.stringify({m : w.$("#input_nbMateriaux").val(), prevu}));
    // convoi accepté par le jeu : noté dans le sujet des livraisons du jour et compté ; annulé : annulation notée, retiré
    const fin = w.moment().add(2, "hours");
    w.sessionStorage.setItem(CC.CLE_PREVU, JSON.stringify({...prevu, soumis : true, n : 0, m : 3498808}));
    const ecrits = [];
    const notees = [];
    const apres = new CC([{envoi : true, joueur : "Lycaon", nourriture : 0, materiaux : 3498808, fin, secondes : 7200}],
        {livraisonDirecte : async (convoi, pseudo) => { notees.push({convoi, pseudo}); return "77"; }}, {});
    await apres.rattacher();
    const compte = Chaine.envoyeAujourdhui();
    const annule = new CC([{envoi : true, joueur : "Autre", nourriture : 1, materiaux : 1, fin : w.moment().add(3, "hours"), secondes : 1}], {ajouter : async (...x) => ecrits.push(x)}, {});
    await annule.annulations();
    verifier("convoi direct accepté : noté dans les livraisons du jour (compté d'après le forum, pas dans le compteur de l'appareil) ; annulé : annulation notée",
        compte === 30000000 && notees.length === 1 && notees[0].pseudo === "Lycaon" && notees[0].convoi.materiaux === 3498808
        && ecrits.length === 1 && ecrits[0][0].sujet === "77" && /ALZ1;x;i=/.test(ecrits[0][1]) && Chaine.envoyeAujourdhui() === 30000000,
        JSON.stringify({compte, notees : notees.length, ecrits, apres : Chaine.envoyeAujourdhui()}));
    // forum injoignable : la livraison prévue est gardée pour un nouvel essai, rien n'est compté
    w.localStorage.removeItem(Chaine.CLE_JOUR);
    w.sessionStorage.setItem(CC.CLE_PREVU, JSON.stringify({...prevu, soumis : true, n : 0, m : 3498808}));
    await new CC([{envoi : true, joueur : "Lycaon", nourriture : 0, materiaux : 3498808, fin, secondes : 7200}],
        {livraisonDirecte : async () => { throw Object.assign(new Error("réseau"), {status : 0}); }}, {}).rattacher();
    verifier("livraison directe non notée (forum injoignable) : gardée pour un nouvel essai, pas comptée",
        JSON.parse(w.sessionStorage.getItem(CC.CLE_PREVU) || "null")?.convoi && Chaine.envoyeAujourdhui() === 0);
    w.sessionStorage.removeItem(CC.CLE_PREVU);
    // livraison directe comptée par une ancienne version (sans sujet) : notée au chargement si le convoi est en cours
    w.localStorage.setItem(CC.CLE_ENVOYES, JSON.stringify([
        {id : "vieux", sujet : null, joueur : "Lycaon", n : 0, m : 1000, fin : fin.valueOf()},
        {id : "fini", sujet : null, joueur : "Poupette", n : 0, m : 500, fin : fin.valueOf() + 3600000}]));
    w.localStorage.removeItem(Chaine.CLE_JOUR);
    Chaine.compter(1500);
    const rattrapees = [];
    await new CC([{envoi : true, joueur : "Lycaon", nourriture : 0, materiaux : 1000, fin, secondes : 7200}],
        {livraisonDirecte : async (convoi, pseudo) => { rattrapees.push({convoi, pseudo}); return "88"; }}, {}).rattraperDirects();
    const apresRattrapage = JSON.parse(w.localStorage.getItem(CC.CLE_ENVOYES) || "[]");
    verifier("livraison directe d'une ancienne version : notée sur le forum si le convoi est en cours, l'autre laissée",
        rattrapees.length === 1 && rattrapees[0].pseudo === "Lycaon" && rattrapees[0].convoi.materiaux === 1000
        && apresRattrapage[0].sujet === "88" && apresRattrapage[0].direct === true && apresRattrapage[0].jour === undefined
        && apresRattrapage[1].sujet === null && Chaine.envoyeAujourdhui() === 500, JSON.stringify({rattrapees, apresRattrapage, compteur : Chaine.envoyeAujourdhui()}));
    w.localStorage.removeItem(Chaine.CLE_JOUR);
    w.localStorage.removeItem(CC.CLE_ENVOYES);
    // convoi déjà compté (autre onglet) : jamais repris pour une autre livraison préparée
    {
        const finA = w.moment().add(2, "hours"), convoisA = [{envoi : true, joueur : "Bob", nourriture : 0, materiaux : 700, fin : finA, secondes : 7200}];
        const repris = CC.nouveauConvoi({demandeur : "Bob", avant : [], n : 0, m : 700}, convoisA, [{joueur : "Bob", n : 0, m : 700, fin : finA.valueOf()}]);
        verifier("convoi déjà compté par un autre onglet : pas repris pour une seconde livraison", repris === null && CC.nouveauConvoi({demandeur : "Bob", avant : [], n : 0, m : 700}, convoisA) !== null);
        // onglet dupliqué : convoi déjà noté, la livraison préparée est oubliée sans rien poster ni compter
        w.localStorage.setItem(CC.CLE_ENVOYES, JSON.stringify([{id : "dup", sujet : "5", joueur : "Bob", n : 0, m : 700, fin : finA.valueOf()}]));
        w.sessionStorage.setItem(CC.CLE_PREVU, JSON.stringify({sujet : "5", demandeur : "Bob", date : Date.now(), soumis : true, convoi : {id : "dup", nourriture : 0, materiaux : 700, fin : finA.valueOf(), arrivee : Date.now()}}));
        const postes = [];
        await new CC(convoisA, {ajouter : async (...x) => postes.push(x)}, {}).rattacher();
        verifier("onglet dupliqué : convoi déjà noté, rien de posté ni de compté une seconde fois", !postes.length && !w.sessionStorage.getItem(CC.CLE_PREVU));
        // convoi trouvé mais pas noté (forum injoignable) : gardé au-delà de 30 minutes, jusqu'au retour des ouvrières
        w.localStorage.removeItem(CC.CLE_ENVOYES);
        w.sessionStorage.setItem(CC.CLE_PREVU, JSON.stringify({sujet : "5", demandeur : "Bob", date : Date.now() - 3 * 3600000, soumis : true, convoi : {id : "tard", nourriture : 0, materiaux : 700, fin : finA.valueOf(), arrivee : Date.now()}}));
        await new CC(convoisA, {ajouter : async (...x) => postes.push(x)}, {}).rattacher();
        verifier("convoi trouvé mais pas encore noté : gardé au-delà de 30 minutes, noté au chargement suivant", postes.length === 1 && postes[0][0].sujet === "5");
        w.sessionStorage.removeItem(CC.CLE_PREVU);
        w.localStorage.removeItem(CC.CLE_ENVOYES);
        w.localStorage.removeItem(Chaine.CLE_JOUR);
    }
    // donneur qui a tout envoyé : « Livrer » ne prépare plus rien
    {
        const avantPseudo = w.monProfil.pseudo;
        w.monProfil.pseudo = "Dragonox";
        w.localStorage.removeItem(Chaine.CLE_JOUR);
        Chaine.compter(33498808);
        w.$("#input_nbMateriaux").val("");
        new CC([], {}, {}).livrerPart("Lycaon", part("Lycaon"));
        verifier("donneur qui a envoyé toute sa part : « Livrer » ne prépare rien", CC.restePart() === 0 && w.$("#input_nbMateriaux").val() === "");
        w.localStorage.removeItem(Chaine.CLE_JOUR);
        // part livrable directement : recalculée d'après le forum (livrée entre-temps, lecture incomplète)
        const vueP = new CC([], {}, {});
        vueP._demandes = [];
        vueP._forum = {servisAujourdhui : new Set(), directsAujourdhui : new Map([["lycaon", part("Lycaon")]])};
        const livree = vueP.partDirecte("Lycaon"), poupette = vueP.partDirecte("Poupette");
        vueP._forum.incomplet = true;
        verifier("part livrable directement : 0 si déjà livrée ou forum lu en partie, sinon la part", livree === 0 && poupette === part("Poupette") && vueP.partDirecte("Poupette") === 0, JSON.stringify({livree, poupette}));
        w.monProfil.pseudo = avantPseudo;
    }
    // écriture : sujet du jour créé s'il n'existe pas, sinon message ajouté au plus ancien de ce titre
    const titreJour = w.ForumConvois.titreLivraisons(), crees = [], ajoutes = [];
    let listeJour = [{id : "5", titre : "[Ouverte] X : 1 bois"}];
    const fcJour = new w.ForumConvois({creerSujet : async (t, m, id) => { crees.push({t, m, id}); listeJour = [...listeJour, {id : "90", titre : t}]; }});
    fcJour.section = async () => "1";
    fcJour._liste = async () => listeJour;
    fcJour.ajouter = async (sujet, message) => { ajoutes.push({sujet, message}); };
    const convoiJour = {id : "z1", materiaux : 1234, arrivee : Date.now()};
    const premierSujet = await fcJour.livraisonDirecte(convoiJour, "Lycaon");
    listeJour = [...listeJour, {id : "95", titre : titreJour}];
    const secondSujet = await fcJour.livraisonDirecte({...convoiJour, id : "z2"}, "Poupette");
    verifier("livraison directe : sujet du jour créé la première fois, puis messages ajoutés au plus ancien sujet de ce titre",
        crees.length === 1 && crees[0].t === titreJour && /;j=4c7963616f6e;/.test(crees[0].m) && premierSujet === "90"
        && secondSujet === "90" && ajoutes.length === 1 && ajoutes[0].sujet.sujet === "90" && /^Chaîne : livraisons directes du \d{2}\/\d{2}\/\d{4}$/.test(titreJour),
        JSON.stringify({crees, premierSujet, secondSujet, ajoutes : ajoutes.length, titreJour}));
    // sujet des livraisons du jour relu : bois livré par membre, annulations et doublons écartés
    const L = (auteur, id, texte) => ({id, auteur, date : "", texte});
    const directs = w.ForumConvois.lireLivraisons([{messages : [
        L("Dragonox", "1", D.messageLivraison({id : "a", materiaux : 1000, arrivee : Date.now()}, "Lycaon")),
        L("Dragonox", "2", D.messageLivraison({id : "a", materiaux : 1000, arrivee : Date.now()}, "Lycaon")),
        L("Bel-O-Kan", "3", D.messageLivraison({id : "b", materiaux : 500, arrivee : Date.now()}, "Lycaon")),
        L("Bel-O-Kan", "4", D.messageLivraison({id : "c", materiaux : 700, arrivee : Date.now()}, "Poupé-tte")),
        L("Dragonox", "5", D.messageAnnulation("c")),
        L("Bel-O-Kan", "6", D.messageAnnulation("b"))]}]);
    verifier("livraisons du jour relues : doublon compté une fois, annulation de son auteur seulement, pseudo accentué",
        directs.get("lycaon") === 1000 && directs.get("poupé-tte") === 700 && directs.size === 2, JSON.stringify([...directs]));
    const liste = w.ForumConvois.livraisons([{messages : [
        L("Dragonox", "1", D.messageLivraison({id : "a", materiaux : 1000, arrivee : Date.now() + 3600000}, "Lycaon")),
        L("Zorgzebu", "2", "Livraison directe de la part du jour : 2000 bois pour Walk, arrivée le 01/01 à 10h05.\nALZ1;l;i=q;j=57616c6b;m=2000")]}]);
    verifier("livraisons du jour détaillées : expéditeur, destinataire, bois, arrivée (champ a, ou texte des anciennes lignes)",
        liste.length === 2 && liste[0].donneur === "Dragonox" && liste[0].pseudo === "Lycaon" && liste[0].bois === 1000 && liste[0].arrivee > Date.now()
        && liste[1].pseudo === "Walk" && w.moment(liste[1].arrivee).format("DD/MM HH:mm") === "01/01 10:05", JSON.stringify(liste));
    w.localStorage.removeItem(Chaine.CLE_JOUR);
    const vueLiv = new CC([], {demandes : async function(){ this.livraisonsAujourdhui = liste; this.directsAujourdhui = w.ForumConvois.lireLivraisons([]); return []; }}, {horsCommerce : true});
    w.monProfil.pseudo = "Zorgzebu";
    await vueLiv.charger();
    verifier("bois livré directement par le joueur (forum) compté dans « Envoyé aujourd'hui » et le reste de sa part",
        vueLiv.envoyeDirect() === 2000 && w.CommerceConvois.restePart(Date.now(), 2000) === null);
    // convoi envoyé hier et annulé aujourd'hui : le compteur d'aujourd'hui n'est pas touché
    w.localStorage.removeItem(Chaine.CLE_JOUR);
    Chaine.compter(1000);
    CC.decompter({m : 1000, jour : "2000-01-01"});
    const apresHier = Chaine.envoyeAujourdhui();
    CC.decompter({m : 400, jour : Chaine.jour()});
    verifier("convoi annulé : retiré du compteur seulement s'il a été envoyé aujourd'hui", apresHier === 1000 && Chaine.envoyeAujourdhui() === 600, String(apresHier));
    // livraison préparée puis formulaire envoyé 40 minutes plus tard : le délai repart de l'envoi
    w.$("#pseudo_convoi").val("Lycaon");
    w.sessionStorage.setItem(CC.CLE_PREVU, JSON.stringify({sujet : null, demandeur : "Lycaon", date : Date.now() - 40 * 60000, soumis : false}));
    new CC([], {}, {})._surveillerEnvoi();
    w.$("input[name='convoi']").closest("form").trigger("submit");
    const soumis = JSON.parse(w.sessionStorage.getItem(CC.CLE_PREVU) || "null");
    verifier("formulaire envoyé longtemps après « Livrer » : la livraison prévue n'expire pas", soumis && soumis.soumis && Date.now() - soumis.date < 5000, JSON.stringify(soumis));
    w.sessionStorage.removeItem(CC.CLE_PREVU);
    // page quittée pendant les annulations : celle déjà postée n'est pas retirée deux fois du compteur
    w.localStorage.removeItem(Chaine.CLE_JOUR);
    Chaine.compter(1000);
    const finA = Date.now() + 3 * 3600000;
    w.localStorage.setItem(CC.CLE_ENVOYES, JSON.stringify([
        {id : "a", sujet : "1", joueur : "Bob", n : 0, m : 300, fin : finA, jour : Chaine.jour()},
        {id : "b", sujet : "2", joueur : "Bob", n : 0, m : 200, fin : finA, jour : Chaine.jour()}]));
    let appels = 0;
    const bloque = new CC([{envoi : true, joueur : "Autre", nourriture : 1, materiaux : 1, fin : w.moment().add(3, "hours"), secondes : 1}],
        {ajouter : () => (++appels === 1 ? Promise.resolve() : new Promise(() => {}))}, {});
    bloque.annulations();
    await new Promise((r) => setTimeout(r, 20));
    const restes = JSON.parse(w.localStorage.getItem(CC.CLE_ENVOYES) || "[]").map((e) => e.id);
    verifier("annulation postée puis page quittée : enregistrée aussitôt, retirée une seule fois du compteur",
        restes.join() === "b" && Chaine.envoyeAujourdhui() === 700, JSON.stringify({restes, compteur : Chaine.envoyeAujourdhui()}));
    w.localStorage.removeItem(CC.CLE_ENVOYES);

    // ---- Convois reçus (messages du jeu) et clôture automatique ----
    const CR = w.ConvoisRecus;
    const lu = CR.lireMessage("23/12/26 à 18h37 Dragonox vient de vous livrer 0 et 6 695 070 .");
    verifier("message du jeu « vient de vous livrer » : expéditeur, pommes, bois, heure de Paris",
        lu && lu.de === "Dragonox" && lu.nourriture === 0 && lu.materiaux === 6695070 && lu.date === Date.parse("2026-12-23T18:37:00+01:00"), JSON.stringify(lu));
    const luEte = CR.lireMessage("01/07/26 à 08h05 Hex-O gen vient de vous livrer 200 000 et 0.");
    verifier("message du jeu : heure d'été, pseudo à tiret et espace, pommes seules ; autre message ignoré",
        luEte && luEte.de === "Hex-O gen" && luEte.nourriture === 200000 && luEte.date === Date.parse("2026-07-01T08:05:00+02:00")
        && CR.lireMessage("Votre livraison de 0 et 1 000 est arrivée chez Fourmi179486.") === null, JSON.stringify(luEte));
    verifier("date du forum avec l'heure : instant de Paris", w.ForumConvois.instantForum("23 déc. à 16h33", Date.parse("2026-12-23T20:00:00+01:00")) === Date.parse("2026-12-23T16:33:00+01:00"));
    const sujetRecu = (messages) => ({id : "50", titre : "[Ouverte] Zorgzebu : 3M bois", ferme : false, messages : messages.map((m, i) => ({id : String(i + 1), date : "", ...m}))});
    const ligneDemande = {auteur : "Zorgzebu", texte : "Demande\n" + D.ligne("d", {n : 0, m : 3000000, p : 1})};
    // aujourd'hui 00h05 (heure de Paris) : la demande est relue avec la date du forum « aujourd'hui à 00h05 »
    const t0 = Chaine.instantParis(Chaine.jour(), 0, 5);
    const avecRecus = D.depuisSujet(sujetRecu([ligneDemande,
        {auteur : "Dragonox", texte : D.messageConvoi({id : "c1", nourriture : 0, materiaux : 2000000, arrivee : t0 + 3600000})},
        {auteur : "Walk", texte : D.messageConvoi({id : "faux", nourriture : 0, materiaux : 3000000, arrivee : t0})},
        {auteur : "Zorgzebu", texte : D.messageRecu({id : "900", de : "Dragonox", nourriture : 0, materiaux : 2000000, date : t0 + 3600000, convoi : "c1"})},
        {auteur : "Zorgzebu", texte : D.messageRecu({id : "901", de : "Mocte", nourriture : 0, materiaux : 1000000, date : t0 + 7200000})},
        {auteur : "Walk", texte : D.messageRecu({id : "902", de : "Walk", nourriture : 0, materiaux : 5000000, date : t0})}]), t0 + 8000000);
    const parId = (id) => avecRecus.convois.find((c) => c.id === id);
    verifier("ligne « reçu » : seule celle du demandeur compte ; le convoi annoncé est confirmé, celui d'un membre sans l'extension ajouté",
        avecRecus.recus.length === 2 && avecRecus.recu.m === 3000000 && parId("c1") && parId("c1").recu && parId("r901") && parId("r901").expediteur === "Mocte",
        JSON.stringify(avecRecus.convois));
    verifier("convois reçus prioritaires : une annonce écrite à la main ne masque pas un vrai convoi ; demande reçue",
        parId("faux").materiaux === 0 && avecRecus.estRecue() && avecRecus.bilan(t0 + 8000000).reste.m === 0, JSON.stringify(avecRecus.convois));
    const sansRecu = D.depuisSujet(sujetRecu([ligneDemande, {auteur : "Walk", texte : D.messageConvoi({id : "faux", nourriture : 0, materiaux : 3000000, arrivee : t0})}]), t0 + 8000000);
    verifier("convoi annoncé seulement sur le forum : la demande semble livrée mais n'est pas reçue (pas de clôture automatique)",
        sansRecu.estComplete(t0 + 8000000) && !sansRecu.estRecue());
    // répartition des convois reçus
    const dA = D.depuisSujet(sujetRecu([ligneDemande, {auteur : "Dragonox", texte : D.messageConvoi({id : "c1", nourriture : 0, materiaux : 2000000, arrivee : t0 + 3600000 + 20000})}]), t0 + 8000000);
    dA.creation = t0;
    const recusJeu = [
        {id : "1", de : "Avant", nourriture : 0, materiaux : 500, date : t0 - 60000},
        {id : "2", de : "dragonox", nourriture : 0, materiaux : 2000000, date : t0 + 3600000},
        {id : "3", de : "Lycaon", nourriture : 0, materiaux : 1000, date : t0 + 3700000},
        {id : "4", de : "Mocte", nourriture : 300, materiaux : 0, date : t0 + 3800000},
        {id : "5", de : "Mocte", nourriture : 0, materiaux : 1500000, date : t0 + 3900000}];
    const reparti = CR.repartir([dA], recusJeu, [{donneur : "Lycaon", bois : 1000, arrivee : t0 + 3700000}]);
    const ids = reparti.length ? reparti[0].recus.map((r) => r.id + (r.convoi ? ":" + r.convoi : "")) : [];
    verifier("répartition : reçu avant la demande, livraison directe et pommes non demandées écartés ; annonce rapprochée",
        ids.join() === "2:c1,5", JSON.stringify(ids));
    const deja = D.depuisSujet(sujetRecu([ligneDemande, {auteur : "Zorgzebu", texte : D.messageRecu({id : "2", de : "Dragonox", nourriture : 0, materiaux : 2000000, date : t0 + 3600000})}]), t0 + 8000000);
    deja.creation = t0;
    verifier("répartition : un convoi déjà noté ne l'est pas deux fois", CR.repartir([deja], recusJeu.slice(1, 2)).length === 0);
    // confirmerRecus : notés puis demande close, sans clic
    w.localStorage.setItem(CR.CLE, JSON.stringify({lu : Date.now(), conversations : {}, recus : {
        "2" : {de : "Dragonox", nourriture : 0, materiaux : 2000000, date : t0 + 3600000},
        "5" : {de : "Mocte", nourriture : 0, materiaux : 1000000, date : t0 + 3900000}}}));
    const postes = [];
    const dB = D.depuisSujet(sujetRecu([ligneDemande, {auteur : "Dragonox", texte : D.messageConvoi({id : "c1", nourriture : 0, materiaux : 2000000, arrivee : t0 + 3600000})}]), t0 + 8000000);
    dB.date = "aujourd'hui à 00h05";
    w.toasts = [];
    const vueRecus = new CC([], {ajouter : async (d, m) => postes.push(m), renommerClose : async () => {}, livraisonsAujourdhui : []}, {});
    const reposte = await vueRecus.confirmerRecus([dB]);
    const lignes = postes.map((m) => D.lireLigne(m)).map((l) => l.type + (l.champs.c ? ":" + l.champs.c : ""));
    verifier("convois reçus notés dans le sujet, puis demande close automatiquement",
        reposte && lignes.join() === "r:c1,r,f" && postes[2].includes("automatiquement") && w.toasts.some((t) => /close automatiquement/.test(t)), JSON.stringify({lignes, toasts : w.toasts}));
    postes.length = 0;
    const dC = D.depuisSujet(sujetRecu([ligneDemande]), t0 + 8000000);
    dC.date = "aujourd'hui à 00h05";
    w.localStorage.setItem(CR.CLE, JSON.stringify({lu : Date.now(), conversations : {}, recus : {"5" : {de : "Mocte", nourriture : 0, materiaux : 1000000, date : t0 + 3900000}}}));
    await vueRecus.confirmerRecus([dC]);
    verifier("reçu en partie : noté (le reste baisse pour les donneurs), demande laissée ouverte", postes.length === 1 && D.lireLigne(postes[0]).type === "r", JSON.stringify(postes));
    w.localStorage.removeItem(CR.CLE);
    // convoi en route vers le joueur, annoncé par lui quand l'expéditeur n'a pas l'extension
    {
        const m = Date.now(), arr = m + 7 * 3600e3, postesE = [], forumE = {ajouter : async (d, t) => postesE.push(t)},
            convoi = (joueur, materiaux) => ({envoi : false, joueur, nourriture : 0, materiaux, fin : w.moment(arr), secondes : 7 * 3600}),
            sujetE = (...suite) => D.depuisSujet({id : "50", titre : "", ferme : false, messages : [ligneDemande, ...suite].map((x, i) => ({id : String(i + 1), date : "", ...x}))}, m),
            vueE = (convois, lisibles = true) => { const v = new CC(convois, forumE, {}); v._entrantsLisibles = lisibles;
                w.localStorage.setItem(CC.CLE_ENTRANTS, JSON.stringify(convois.map((c) => ({de : c.joueur, bois : c.materiaux, arrivee : arr})))); return v; };
        const poste1 = await vueE([convoi("Walk", 12088532)]).annoncerEntrants([sujetE()]);
        verifier("convoi en route non annoncé : noté dans la demande", poste1 && postesE.length === 1 && D.lireLigne(postesE[0]).type === "e" && /Convoi en route de Walk/.test(postesE[0]), postesE.join());
        const relue = sujetE({auteur : "Zorgzebu", texte : postesE[0]}), c0 = relue.convois[0];
        verifier("relu : en route au nom de l'expéditeur, plus rien à livrer, chargement entier affiché",
            relue.convois.length === 1 && c0.expediteur === "Walk" && relue.bilan(m).reste.m === 0 && relue.bilan(m).route.m === 3000000 && D.reel(c0).m === 12088532 && relue.bilanReel(m).route.m === 12088532, JSON.stringify(relue.convois));
        verifier("même ligne écrite par un autre membre : ignorée", sujetE({auteur : "Bob", texte : postesE[0]}).convois.length === 0);
        await vueE([convoi("Walk", 12088532)]).annoncerEntrants([relue]);
        await vueE([convoi("Walk", 12088532)]).annoncerEntrants([sujetE()]);
        verifier("déjà annoncé sur le forum, ou par un autre onglet de cet appareil : rien n'est posté", postesE.length === 1);
        const parWalk = {auteur : "Walk", texte : D.messageConvoi({id : "w1", nourriture : 0, materiaux : 12088532, arrivee : arr + 60000})};
        await vueE([convoi("Walk", 12088532)]).annoncerEntrants([sujetE(parWalk)]);
        const deux = [sujetE({auteur : "Zorgzebu", texte : postesE[0]}, parWalk), sujetE(parWalk, {auteur : "Zorgzebu", texte : postesE[0]})];
        verifier("annoncé par l'expéditeur : rien n'est posté ; annoncé des deux côtés : compté une fois", postesE.length === 1 && deux.every((d) => d.convois.length === 1 && d.convois[0].id === "w1"));
        const recuE = sujetE({auteur : "Zorgzebu", texte : postesE[0]}, {auteur : "Zorgzebu", texte : D.messageRecu({id : "77", de : "Walk", nourriture : 0, materiaux : 12088532, date : arr + 60000})});
        verifier("reçu ensuite : l'annonce est confirmée, sans doublon", recuE.convois.length === 1 && recuE.convois[0].recu && recuE.estRecue());
        await vueE([], false).annoncerEntrants([sujetE({auteur : "Zorgzebu", texte : postesE[0]})]);
        verifier("page Commerce mal lue : aucune annonce retirée", postesE.length === 1);
        await vueE([]).annoncerEntrants([sujetE({auteur : "Zorgzebu", texte : postesE[0]})]);
        verifier("convoi annulé dans le jeu : annonce retirée", postesE.length === 2 && D.lireLigne(postesE[1]).type === "x"
            && sujetE({auteur : "Zorgzebu", texte : postesE[0]}, {auteur : "Zorgzebu", texte : postesE[1]}).convois.length === 0);
        // deux convois en route, le premier couvre déjà toute la demande
        w.localStorage.removeItem(CC.CLE_ANNONCES);
        postesE.length = 0;
        const paire = [convoi("Walk", 12088532), convoi("Mocte", 9160073)];
        await vueE(paire).annoncerEntrants([sujetE()]);
        const couverte = sujetE(...postesE.map((texte) => ({auteur : "Zorgzebu", texte})));
        verifier("deux convois en route, demande couverte par le premier : les deux sont notés", postesE.length === 2
            && couverte.convois.map((c) => c.expediteur + D.reel(c).m).join() === "Walk12088532,Mocte9160073" && couverte.bilanReel(m).route.m === 21248605, postesE.join());
        w.localStorage.removeItem(CC.CLE_ANNONCES);
        await vueE(paire).annoncerEntrants([couverte]);
        verifier("les deux relus sur le forum : rien n'est reposté ni retiré", postesE.length === 2, postesE.join());
        // demande d'aujourd'hui déjà close : le second convoi y est noté quand même
        w.localStorage.removeItem(CC.CLE_ANNONCES);
        postesE.length = 0;
        const closeE = sujetE({auteur : "Zorgzebu", texte : D.messageCloture(0, 3000000, true)}), vueClose = vueE([convoi("Mocte", 9160073)]);
        vueClose._forum = {...forumE, closesAujourdhui : [closeE]};
        await vueClose.annoncerEntrants([]);
        verifier("demande du jour déjà close : le convoi encore en route y est noté", postesE.length === 1 && D.lireLigne(postesE[0]).type === "e", postesE.join());
        verifier("une fois noté dans la demande close : plus compté comme non annoncé", vueClose.entrantsNonAnnonces().length === 0);
        postesE.length = 2;
        const boite = vueE([convoi("Mocte", 5)]);
        boite._horsCommerce = true;
        verifier("boîte Convois ou aucune demande ouverte : rien n'est posté", !(await boite.annoncerEntrants([sujetE()])) && !(await vueE([convoi("Mocte", 5)]).annoncerEntrants([])) && postesE.length === 2);
        w.localStorage.removeItem(CC.CLE_ENTRANTS);
        w.localStorage.removeItem(CC.CLE_ANNONCES);
    }
    // verrou du navigateur (non réentrant, absent de jsdom) : la messagerie est lue sous le verrou sans le redemander
    {
        const files = {}, tick = () => new Promise((r) => setTimeout(r, 0));
        Object.defineProperty(w.navigator, "locks", {configurable : true, value : {request : (nom, action) => {
            const tour = (files[nom] || Promise.resolve()).then(() => action());
            files[nom] = tour.catch(() => {});
            return tour;
        }}});
        const requeteAvant = w.RequeteJeu;
        w.RequeteJeu = {fetch : async () => { await tick(); return "<table></table>"; }};
        vm.runInContext("RequeteJeu = globalThis.RequeteJeu", ctx);
        const dV = D.depuisSujet(sujetRecu([ligneDemande]), t0 + 8000000);
        dV.date = "aujourd'hui à 00h05";
        const fini = await Promise.race([vueRecus.confirmerRecus([dV]).then(() => true), new Promise((r) => setTimeout(() => r(false), 1500))]);
        verifier("convois reçus relevés sous le verrou du navigateur : pas d'interblocage", fini && JSON.parse(w.localStorage.getItem(CR.CLE)).lu > 0);
        delete w.navigator.locks;
        w.RequeteJeu = requeteAvant;
        w.localStorage.removeItem(CR.CLE);
    }
    // cache commun des sujets : la lecture des demandes n'efface pas l'historique ; sujet clos et dates relatives
    {
        const FC = w.ForumConvois, m = Date.now(), hier = m - 86400000,
            clos = {id : "71", titre : "[Close] Walk : 5 bois", reponses : 1, dernier : "20 déc. à 10h00"},
            entree = (date, lu) => ({signature : "1|20 déc. à 10h00", lu, sujet : {titre : clos.titre, messages : [{date}]}});
        verifier("sujet clos gardé d'un jour à l'autre, sauf avec des dates relatives",
            FC.estFrais(entree("20 déc. à 10h00", hier), clos, m) && !FC.estFrais(entree("aujourd'hui à 10h00", hier), clos, m)
            && !FC.estFrais(entree("20 déc. à 10h00", hier), {...clos, titre : "[Ouverte] Walk : 5 bois"}, m));
        const recent = {...clos, dernier : "hier à 10h00"};
        FC.garderSujets({"72" : {lu : m}}, {"71" : {lu : hier}, "73" : {lu : hier}}, [recent, {id : "72", titre : "x", dernier : ""}], m);
        verifier("cache commun : sujets de l'autre lecture gardés, sujet disparu de la section oublié",
            Object.keys(JSON.parse(w.localStorage.getItem(FC.CLE_CACHE))).sort().join() === "71,72");
        w.localStorage.removeItem(FC.CLE_CACHE);
    }
    // ---- Révision : répartition des convois reçus, relecture du forum, état servi ----
    {
        const t1 = Chaine.instantParis(Chaine.jour(), 0, 10), plus = t1 + 9e6;
        const sujetX = (id, lignes) => ({id, titre : "", ferme : false, messages : lignes.map((m, i) => ({id : String(i + 1), date : "", ...m}))});
        const dem = (id, m, part, extra = []) => D.depuisSujet(sujetX(id, [{auteur : "Zorgzebu", texte : "D\n" + D.ligne("d", {m, p : part ? 1 : ""})}, ...extra]), plus);
        const vieille = dem("60", 10000000, false);
        vieille.creation = t1;
        const partD = dem("61", 5000000, true, [{auteur : "Bob", texte : D.messageConvoi({id : "b1", nourriture : 0, materiaux : 5000000, arrivee : t1 + 3600e3})}]);
        partD.creation = t1 + 60000;
        const r1 = CR.repartir([vieille, partD], [{id : "70", de : "Bob", nourriture : 0, materiaux : 5000000, date : t1 + 3600e3}]);
        verifier("répartition : convoi reçu donné à la demande où il a été annoncé, même la plus récente",
            r1.length === 1 && r1[0].demande === partD && r1[0].recus[0].convoi === "b1", JSON.stringify(r1.map((e) => [e.demande.sujet, e.recus])));
        const plaf = dem("62", 10000000, true, [{auteur : "Al", texte : D.messageConvoi({id : "a1", nourriture : 0, materiaux : 8000000, arrivee : t1 + 3600e3})},
            {auteur : "Bob", texte : D.messageConvoi({id : "b2", nourriture : 0, materiaux : 4000000, arrivee : t1 + 3600e3})}]);
        plaf.creation = t1;
        const r2 = CR.repartir([plaf], [{id : "71", de : "Bob", nourriture : 0, materiaux : 4000000, date : t1 + 3600e3}]);
        verifier("rapprochement sur les quantités annoncées, pas sur celles plafonnées au reste", r2.length === 1 && r2[0].recus[0].convoi === "b2", JSON.stringify(r2.map((e) => e.recus)));
        const tard = dem("63", 2000000, true, [{auteur : "Zorgzebu", texte : D.messageRecu({id : "72", de : "Bob", nourriture : 0, materiaux : 1000000, date : t1 + 3600e3})},
            {auteur : "Bob", texte : D.messageConvoi({id : "b3", nourriture : 0, materiaux : 1000000, arrivee : t1 + 3600e3 + 60000})}]);
        const bt = tard.bilan(plus);
        verifier("convoi reçu noté avant son annonce : compté une seule fois", bt.livre.m === 1000000 && bt.reste.m === 1000000 && tard.convois.length === 1, JSON.stringify(tard.convois));
        verifier("répartition : convoi déjà noté ailleurs (sujet clos, autre onglet) ou d'un joueur hors de l'alliance écarté",
            CR.repartir([vieille], [{id : "73", de : "Bob", nourriture : 0, materiaux : 5, date : t1 + 60000}], [], {notes : new Set(["73"])}).length === 0
            && CR.repartir([vieille], [{id : "74", de : "Inconnu", nourriture : 0, materiaux : 5, date : t1 + 60000}], [], {membres : new Set(["bob"])}).length === 0
            && CR.repartir([vieille], [{id : "75", de : "Bob", nourriture : 0, materiaux : 5, date : t1 + 60000}], [], {membres : new Set(["bob"])}).length === 1);
        // confirmerRecus : livraison directe de la veille arrivée aujourd'hui, convoi déjà posté et demande déjà close par un autre onglet
        const postesF = [], forumF = {ajouter : async (d, m) => postesF.push(m), renommerClose : async () => {}, livraisonsAujourdhui : [],
            livraisonsHier : [{donneur : "Bob", pseudo : "Zorgzebu", bois : 3000, arrivee : t0 + 3600000}], recusNotes : new Set()};
        w.localStorage.setItem(CR.CLE, JSON.stringify({lu : Date.now(), conversations : {}, recus : {
            "80" : {de : "Bob", nourriture : 0, materiaux : 3000, date : t0 + 3600000},
            "81" : {de : "Mocte", nourriture : 0, materiaux : 1000, date : t0 + 3700000}}}));
        CR.noter({poste : "81", sujet : "50"});
        const dH = D.depuisSujet(sujetRecu([ligneDemande]), plus);
        dH.date = "aujourd'hui à 00h05";
        await new CC([], forumF, {}).confirmerRecus([dH]);
        verifier("livraison directe de la veille arrivée aujourd'hui, convoi déjà posté par un autre onglet : rien n'est noté", postesF.length === 0, JSON.stringify(postesF));
        const dClose = D.depuisSujet(sujetRecu([ligneDemande, {auteur : "Zorgzebu", texte : D.messageRecu({id : "82", de : "Mocte", nourriture : 0, materiaux : 3000000, date : t0 + 3600000})}]), plus);
        dClose.date = "aujourd'hui à 00h05";
        CR.noter({close : "50"});
        await new CC([], forumF, {}).confirmerRecus([dClose]);
        verifier("demande déjà close automatiquement par un autre onglet : pas de seconde clôture", postesF.length === 0 && dClose.estRecue(), JSON.stringify(postesF));
        w.localStorage.removeItem(CR.CLE);
        // lecture du forum : demande close aujourd'hui (bois reçu, envoi du jour), sujet clos illisible, lecture interrompue
        const FC = w.ForumConvois, A = (id, qui, date, texte) => `<div class="auteurForum"><a href="Membre.php?Pseudo=${qui}">${qui}</a><br/><span> ${date}</span></div>
            <div class="messageForum"><div id="${id}">${texte.replace(/\n/g, "<br/>")}</div></div>`, auj = "aujourd'hui à 01h00";
        const pagesR = {
            91 : `<div>${A("editTopic91", "Lycaon", auj, "D\n" + D.ligne("d", {m : 700, p : 1}))}${A("editMessage911", "Zorgzebu", auj, D.messageConvoi({id : "z1", nourriture : 0, materiaux : 700, arrivee : Date.now() - 60000}))}${A("editMessage912", "Lycaon", auj, D.messageCloture(0, 700))}</div>`,
            92 : "<div></div>"};
        const contenuAvant = w.ForumAlliance.contenuReponse, pauseAvant = FC.PAUSE;
        w.ForumAlliance.contenuReponse = (id) => w.$(pagesR[id]);
        FC.PAUSE = 0;
        w.localStorage.removeItem(FC.CLE_CACHE);
        const fd = new FC({consulterSujet : async (id) => { if(id === "93") throw new Error("réseau"); return id; }});
        fd.section = async () => "1";
        fd._liste = async () => [{id : "91", titre : "[Close] Lycaon : 700 bois", reponses : 2, dernier : "Lycaon " + auj}];
        await fd.demandes();
        verifier("demande de part close aujourd'hui : bois reçu retenu pour la colonne « Reçu », envoi du jour compté pour le donneur",
            fd.servisAujourdhui.get("lycaon") === 700 && fd.envoisAujourdhui.get("zorgzebu") === 700 && fd.incomplet === false,
            JSON.stringify({s : [...fd.servisAujourdhui], e : [...fd.envoisAujourdhui]}));
        fd._liste = async () => [{id : "91", titre : "[Close] Lycaon : 700 bois", reponses : 2, dernier : "Lycaon " + auj}, {id : "92", titre : "[Close] Walk : 5 bois", reponses : 0, dernier : "Walk " + auj}];
        await fd.demandes();
        const incompletClos = fd.incomplet;
        fd._liste = async () => [{id : "93", titre : "[Ouverte] Walk : 5 bois", reponses : 0, dernier : "Walk " + auj}];
        let leve = false;
        try{ await fd.demandes(); }catch(e){ leve = true; }
        verifier("sujet clos aujourd'hui illisible : lecture incomplète ; lecture interrompue : l'état précédent est gardé",
            incompletClos === true && leve && fd.incomplet === true && fd.servisAujourdhui.get("lycaon") === 700);
        w.ForumAlliance.contenuReponse = contenuAvant;
        FC.PAUSE = pauseAvant;
        w.localStorage.removeItem(FC.CLE_CACHE);
        // colonne « Reçu » d'un membre servi par une demande close ; heures de Paris ; compteur du donneur d'après le forum
        const vueS = new CC([], {}, {horsCommerce : true});
        vueS._demandes = [];
        vueS._forum = {servisAujourdhui : new Map([["lycaon", 700]]), directsAujourdhui : new Map(), livraisonsAujourdhui : []};
        const hS = w.$("<div>").html(vueS.blocChaine()), recuL = hS.find("tbody tr").filter((i, tr) => w.$(tr).find("td").first().text() === "Lycaon").find("td").eq(4).text();
        verifier("membre servi par une demande close aujourd'hui : « Reçu » garde le bois reçu", /^700/.test(recuL.trim()), recuL);
        verifier("heures d'arrivée à l'heure de Paris, date ajoutée un autre jour",
            Chaine.heureParis(Date.parse("2026-07-01T06:05:00Z"), Date.parse("2026-07-01T10:00:00Z")) === "08h05"
            && Chaine.heureParis(Date.parse("2026-12-24T23:30:00Z"), Date.parse("2026-12-24T12:00:00Z")) === "25/12 00h30");
        w.localStorage.setItem(Chaine.CLE_JOUR, JSON.stringify({jour : Chaine.jour(), bois : 100}));
        verifier("compteur du donneur : le plus grand du compteur de l'appareil et des envois notés sur le forum (autre appareil)",
            CC.envoyePourDemandes(Date.now(), 700) === 700 && CC.envoyePourDemandes(Date.now(), 50) === 100);
        w.localStorage.removeItem(Chaine.CLE_JOUR);
        // charger : lecture ratée retenue ; relecture ratée après une clôture : rien d'affiché
        if(!w.$("#o_convoisEtat").length) w.$("body").append('<div id="o_convoisEtat"></div>');
        const vueKo = new CC([], {demandes : async () => { throw new Error("réseau"); }}, {horsCommerce : true});
        await vueKo.charger();
        let appel = 0;
        const vueRe = new CC([], {demandes : async () => { if(++appel > 1) throw new Error("réseau"); return [new D({sujet : "7", demandeur : "Zorgzebu", materiaux : 9, part : true})]; }}, {horsCommerce : true});
        vueRe.confirmerRecus = async () => true;
        w.$("#o_convoisListes").html("<p>ancien</p>");
        await vueRe.charger();
        verifier("forum illisible : « Livrer » de la boîte non préparé ; relecture ratée après une clôture : pas d'état périmé affiché",
            vueKo._lu === false && vueRe._lu === false && w.$("#o_convoisListes").html() === "" && /relues/.test(w.$("#o_convoisEtat").text()));
        verifier("commentaire : une ligne pour l'extension ne se reforme pas après nettoyage", !/ALZ1?;/i.test(D.nettoyer("ALALZ1;Z1;f ALZALZ1;1;x")));
        // vérification d'un message posté : la ligne exacte, pas une ligne plus longue postée avant
        const pageA = `<div>${A("editTopic5", "Zorgzebu", auj, "Convoi annulé.\nALZ1;x;i=123")}</div>`, contenuA = w.ForumAlliance.contenuReponse;
        w.ForumAlliance.contenuReponse = () => w.$(pageA);
        const fa = new FC({envoyerMessage : async () => {}, consulterSujet : async () => "5"});
        let refuse = false;
        try{ await fa.ajouter({sujet : "5"}, D.messageAnnulation("12")); }catch(e){ refuse = true; }
        let accepte = true;
        try{ await fa.ajouter({sujet : "5"}, D.messageAnnulation("123")); }catch(e){ accepte = false; }
        verifier("message posté vérifié sur sa ligne exacte (« i=12 » ne passe pas pour « i=123 »)", refuse && accepte);
        w.ForumAlliance.contenuReponse = contenuA;
    }
    // ---- Fin de journée : demande de part de la veille incomplète close à minuit, reste abandonné ----
    {
        const partHier = (demandeur, date = "hier à 22h00") => {
            const d = new D({sujet : "88", demandeur, materiaux : 3000000, part : true});
            d.date = date;
            return d;
        };
        verifier("demande de part d'un jour passé : expirée ; du jour, ordinaire ou à la date illisible : non",
            partHier("Walk").estExpiree() && !partHier("Walk", "aujourd'hui à 00h01").estExpiree()
            && !new D({demandeur : "Walk", materiaux : 5, part : false, date : "hier à 22h00"}).estExpiree() && !partHier("Walk", "").estExpiree());
        // le demandeur : sa demande d'hier est close (« journée terminée »), sans convoi reçu à relever
        w.localStorage.setItem(CR.CLE, JSON.stringify({lu : Date.now(), conversations : {}, recus : {}}));
        const postesFin = [], forumFin = {ajouter : async (d, m) => postesFin.push(m), renommerClose : async () => {}, livraisonsAujourdhui : [], livraisonsHier : [], recusNotes : new Set()};
        w.toasts = [];
        const mienneHier = partHier("Zorgzebu");
        const reposte = await new CC([], forumFin, {}).confirmerRecus([mienneHier]);
        verifier("demande de part d'hier incomplète : close par son demandeur au premier passage (journée terminée)",
            reposte && postesFin.length === 1 && /journée terminée/.test(postesFin[0]) && D.lireLigne(postesFin[0]).type === "f" && w.toasts.some((t) => /part du jour/.test(t)),
            JSON.stringify({postesFin, toasts : w.toasts}));
        const encore = [];
        await new CC([], {...forumFin, ajouter : async (d, m) => encore.push(m)}, {}).confirmerRecus([partHier("Zorgzebu")]);
        verifier("clôture de fin de journée retenue : un second onglet ne la poste pas", encore.length === 0, JSON.stringify(encore));
        w.localStorage.removeItem(CR.CLE);
        // les autres : la demande d'hier de Walk n'est plus servie, sa part du jour peut être livrée directement
        const vueFin = new CC([], {}, {horsCommerce : true});
        vueFin._demandes = [partHier("Walk")];
        vueFin._forum = {servisAujourdhui : new Map(), directsAujourdhui : new Map(), livraisonsAujourdhui : [], incomplet : false};
        const hF = w.$("<div>").html(vueFin.blocChaine()), ligneW = hF.find("tbody tr").filter((i, tr) => w.$(tr).find("td").first().text() === "Walk");
        verifier("demande de part d'hier d'un autre membre : plus de « Livrer » sur elle, « Livrer » direct de sa part du jour ; pas comptée dans le rappel",
            !ligneW.find(".o_livrer").length && ligneW.find(".o_livrerPart").length === 1 && vueFin.partDirecte("Walk") > 0
            && CC.resume([partHier("Walk")]).autres === 0, ligneW.text().replace(/\s+/g, " "));
    }
    // historique sur 30 jours : cache assez long, et livraisons des jours passés non relues
    {
        const FC = w.ForumConvois, m = Date.parse("2026-12-27T12:00:00+01:00"), h = 3600000, titre = (j) => "Chaîne : livraisons directes du " + j,
            sujet = (id, j, dernier) => ({id, titre : titre(j), reponses : 1, dernier}),
            entree = (s, date, lu) => ({signature : s.reponses + "|" + s.dernier, lu, sujet : {titre : s.titre, messages : [{date}]}}),
            vieux = sujet("v1", "05/12/2026", "05 déc. à 10h00"), hier = sujet("v2", "26/12/2026", "26 déc. à 10h00"), avant = w.localStorage.getItem(FC.CLE_CACHE);
        verifier("30 jours : livraisons d'un jour passé non relues, sauf dates relatives ; celles d'hier relues après le délai",
            FC.estFrais(entree(vieux, "05 déc. à 10h00", m - 48 * h), vieux, m) && !FC.estFrais(entree(vieux, "aujourd'hui à 10h00", m - 48 * h), vieux, m)
            && !FC.estFrais(entree(hier, "26 déc. à 10h00", m - 3 * h), hier, m));
        const trop = sujet("v3", "20/11/2026", "20 nov. à 10h00");
        FC.garderSujets({}, {v1 : entree(vieux, "05 déc. à 10h00", m), v3 : entree(trop, "20 nov. à 10h00", m)}, [vieux, trop], m);
        const garde = JSON.parse(w.localStorage.getItem(FC.CLE_CACHE));
        verifier("30 jours : un sujet de 22 jours reste en cache, un de 37 jours non", !!garde.v1 && !garde.v3, Object.keys(garde).join());
        if(avant === null) w.localStorage.removeItem(FC.CLE_CACHE); else w.localStorage.setItem(FC.CLE_CACHE, avant);
    }
    // onglet Chaîne de la Synthèse : bloc « Historique par joueur »
    {
        for(const f of ["js/page/Fourmiliere.js"]){
            const src = fs.readFileSync(path.join(repo, f), "utf8");
            vm.runInContext(src + "\n;" + [...src.matchAll(/^class (\w+)/gm)].map((m) => "globalThis." + m[1] + " = " + m[1] + ";").join(""), ctx, {filename : f});
        }
        const P = w.ForumConvois.prototype, avant = [P.historiqueChaine, P.historiqueJoueur], demandes = [];
        P.historiqueChaine = async () => ({debut : "2026-12-01", demandes : [], convois : [{jour : "2026-12-20", type : "demande", donneur : "Walk", destinataire : "Exmembre", bois : 5, arrivee : 1}]});
        P.historiqueJoueur = async (p) => { demandes.push(p); return [{mois : "2026-12", total : 42, nb : 1, par : [{de : "Walk", bois : 42, nb : 1}], bilan : true, partiel : false}]; };
        w.$("body").append("<div id='o_fm_contenuChaine'></div>");
        const page = Object.create(w.PageFourmiliere.prototype), attendre = () => new Promise((r) => setTimeout(r, 20));
        page.afficherChaine(7); await attendre();
        const choix = w.$("#o_ch_pseudo option").toArray().map((o) => o.value);
        verifier("historique par joueur : liste des joueurs, rien de lu avant le clic", w.$("#o_ch_joueur").length === 1 && choix.includes("Exmembre") && !demandes.length, choix.join());
        w.$("#o_ch_pseudo").val("Exmembre"); w.$("#o_ch_joueurAfficher").click(); await attendre();
        page.afficherChaine(14); await attendre();
        verifier("historique affiché, et gardé quand la période change", demandes.join() === "Exmembre" && w.$("#o_ch_joueur").length === 1 && /42 bois reçus en 1 convoi/.test(w.$("#o_ch_joueurResultat").text()) && w.$("#o_ch_pseudo").val() === "Exmembre", w.$("#o_ch_joueur").text().slice(0, 300));
        w.$("#o_ch_joueurAfficher").click(); await attendre();
        verifier("bouton toujours actif après le rafraîchissement", demandes.length === 2 && !w.$("#o_ch_joueurAfficher").prop("disabled"));
        [P.historiqueChaine, P.historiqueJoueur] = avant;
        w.$("#o_fm_contenuChaine").remove();
    }
    // VueChaine.historiqueJoueur : par mois et par expéditeur
    {
        const div = w.$("<div>").html(VueChaine.historiqueJoueur([{mois : "2027-01", total : 100, nb : 1, par : [{de : "<b>Walk", bois : 100, nb : 1}], route : 77, bilan : false, partiel : false},
            {mois : "2026-12", total : 300, nb : 2, par : [{de : "Mocte", bois : 200, nb : 1}, {de : "<b>Walk", bois : 100, nb : 1}], bilan : true, partiel : false}], "Zorgzebu"));
        verifier("historiqueJoueur : total, mois, expéditeurs cumulés, pseudos neutralisés", /400 bois reçus en 3 convois/.test(div.text()) && div.find("table").first().find("tbody tr").length === 2 && /terminé/.test(div.text()) && /en cours, 77 en route/.test(div.text())
            && div.find("table").eq(1).find("tbody tr").length === 2 && div.find("details").length === 2 && !div.find("td b").length, div.html().slice(0, 600));
        verifier("historiqueJoueur : rien trouvé", /Aucun convoi/.test(VueChaine.historiqueJoueur([], "Bob")));
    }
    // VueChaine.historiqueDetaille : un tableau par jour
    {
        const m = Date.parse("2026-12-27T12:00:00+01:00"), h = 3600000,
            suivi = {debut : "2026-12-21", convois : [
                {jour : "2026-12-27", type : "demande", donneur : "Yoyo", destinataire : "Beta", bois : 12088532, arrivee : m + 5 * h},
                {jour : "2026-12-26", type : "demande", donneur : "Alpha", destinataire : "Gamma", bois : 75000, arrivee : m + h},
                {jour : "2026-12-27", type : "direct", donneur : "Gamma", destinataire : "Alpha", bois : 50000, arrivee : m - h},
                {jour : "2026-12-26", type : "demande", donneur : "Alpha", destinataire : "Beta", bois : 100000, arrivee : m - 20 * h},
                {jour : "2026-12-26", type : "demande", donneur : "Yoyo", destinataire : "Beta", bois : 1000, arrivee : m - 19 * h}],
            demandes : [
                {jour : "2026-12-27", demandeur : "Beta", demande : 7924632, livre : 0, route : 12088532, reste : 0, close : false},
                {jour : "2026-12-27", demandeur : "Delta", demande : 80000, livre : 0, route : 0, reste : 80000, close : false},
                {jour : "2026-12-26", demandeur : "Beta", demande : 90000, livre : 101000, route : 0, reste : 0, close : true}]},
            div = w.$("<div>").html(VueChaine.historiqueDetaille(suivi, "Alpha", m)), tables = div.find("table"),
            txt = (e) => e.text().replace(/\s+/g, " ").trim(), jour1 = tables.eq(0), jour2 = tables.eq(1);
        verifier("historique : un tableau par jour, aujourd'hui en premier", tables.length === 2 && /^Aujourd'hui, dimanche 27 décembre$/.test(txt(jour1.find("caption"))) && /^Samedi 26 décembre$/.test(txt(jour2.find("caption"))), txt(div.find("caption")));
        verifier("historique : convois en route tous dans le tableau d'aujourd'hui, avec les convois arrivés et les demandes",
            jour1.find(".o_histoRoute").length === 2 && jour1.find(".o_histoArrive").length === 1 && !jour2.find(".o_histoRoute").length && /Delta.*80 000.*reste 80 000.*Aucun convoi/.test(txt(jour1)), txt(jour1));
        verifier("historique : chargement réel affiché à côté de la part demandée", /Beta ?7 924 632 ?en route ?Yoyo ?12 088 532/.test(txt(jour1)), txt(jour1));
        verifier("historique : convois d'une même demande regroupés sous leur destinataire", jour2.find("tbody tr").length === 2 && jour2.find(".o_histoQui").length === 1 && jour2.find(".o_histoQui").attr("rowspan") === "2");
        verifier("historique : mes lignes d'abord, mon nom en gras, totaux du jour", jour1.find(".o_histoQui.o_histoMoi").length === 1 && txt(jour1.find(".o_histoQui").first()) === "Alpha" && jour1.find("tr.o_mienne").length === 2
            && /50 000/.test(txt(jour1.find("tfoot"))) && /En route : 12 163 532/.test(txt(jour1.find("tfoot"))) && /101 000/.test(txt(jour2.find("tfoot"))), txt(jour1.find("tfoot")));
        verifier("historiqueDetaille : vide sans convois", VueChaine.historiqueDetaille({debut : "2026-12-20", convois : [], demandes : []}, "Alpha").includes("Aucun convoi"));
        const c1 = (jour) => ({jour, type : "part", donneur : "Alpha", destinataire : "Beta", bois : 5, arrivee : 1000}),
            resumes = w.$("<div>").html(VueChaine.historique({debut : "2026-12-01", demandes : [], convois : [c1("2026-12-20"), c1("2026-12-21"), c1("2026-12-21")]}, "Alpha", 2000)).find("summary").toArray().map((e) => e.textContent);
        verifier("historique : « 1 convoi » au singulier, « 2 convois » au pluriel", resumes.length === 2 && / 2 convois$/.test(resumes[0]) && / 1 convoi$/.test(resumes[1]), JSON.stringify(resumes));
        if(process.env.APERCU) fs.writeFileSync(process.env.APERCU, `<meta charset="utf-8"><link rel="stylesheet" href="file:///${repo.replace(/\\/g, "/")}/css/allianzzz.css"><body style="background:#e8d9a8;width:720px;font:13px Verdana;margin:20px">${div.html()}</body>`);
    }
    console.log(`\n${ok} OK, ${ko} KO`);
    process.exit(ko ? 1 : 0);
})();

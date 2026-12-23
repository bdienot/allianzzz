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
for(const f of ["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Jeu.js",
    "js/donnees/couts.js", "js/modele/DemandeConvoi.js", "js/service/ForumAlliance.js", "js/service/ForumConvois.js", "js/service/Chaine.js", "js/page/CommerceConvois.js"]){
    let src = fs.readFileSync(path.join(repo, f), "utf8");
    src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
    vm.runInContext(src, ctx, {filename : f});
}
const {Chaine, CommerceConvois : CC, DemandeConvoi : D} = w;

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
verifier("sans membre au terrain connu : pas de part", Chaine.parts({}) === null && Chaine.parts({A : {terrain : 0}}) === null);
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
verifier("tableau de l'alliance : tous les membres", w.$(html).find("details tbody tr").length === 18);
const niveaux = w.monProfil.niveauConstruction;
w.monProfil.niveauConstruction = {};
const sansNiveau = vue.blocChaine();
w.monProfil.niveauConstruction = niveaux;
verifier("niveau de l'entrepôt inconnu : avertissement, demande sur la part entière",
    texte(sansNiveau).includes("Place libre de votre entrepôt de bois inconnue") && w.$(sansNiveau).find("#o_demanderPart").attr("data-bois") === "9214472", texte(sansNiveau).slice(0, 250));
w.Alliance = {membresActuels : () => ({...membres, "<b>X</b>" : {pseudo : "<b>X</b>", terrain : 1}}), monTerrain : () => 0};
const echappe = vue.blocChaine();
verifier("tableau de l'alliance : pseudo échappé", !w.$(echappe).find("details b").length && echappe.includes("&lt;b&gt;X&lt;/b&gt;"));
w.Alliance = {membresActuels : () => membres, monTerrain : () => 0};
vue._demandes = [new D({sujet : "7", demandeur : "Zorgzebu", materiaux : 2000000, part : true}), new D({sujet : "8", demandeur : "Walk", materiaux : 5456456, part : true})];
html = vue.blocChaine();
const ligneWalk = w.$(html).find("details tbody tr").filter((i, tr) => w.$(tr).find("td").first().text() === "Walk");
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
    !w.$(html2).find("#o_demanderPart").length && texte(html2).includes("closez-la une fois reçue") && !boutons2.includes("Lycaon") && boutons2.includes("Poupette"),
    texte(html2).slice(0, 300) + " | " + boutons2.join());
vue._demandes = [new D({sujet : "7", demandeur : "Zorgzebu", materiaux : 2000000, part : true}), new D({sujet : "8", demandeur : "Walk", materiaux : 5456456, part : true})];
verifier("tableau : reste de la demande de Walk", /5\s456\s456/.test(ligneWalk.find("td").eq(2).text()), ligneWalk.text());
vue._demandes = [];
w.monProfil.pseudo = "Dragonox";
Chaine.compter(12896744);
html = vue.blocChaine();
verifier("donneur : part à envoyer, bois envoyé aujourd'hui et pourcentage", /− 33\s498\s808 bois à envoyer/.test(texte(html)) && /12\s896\s744/.test(texte(html)) && texte(html).includes("38 %"), texte(html).slice(0, 300));
verifier("donneur : « Livrer » limité à ce qu'il reste à envoyer de sa part", CC.restePart() === 33498808 - 12896744, String(CC.restePart()));
w.monProfil.pseudo = "Zorgzebu";
verifier("receveur : pas de limite à « Livrer »", CC.restePart() === 0);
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
    // demande close dans la journée : plus de bouton avant le lendemain
    publiees.length = 0;
    await vue2.charger();
    verifier("part déjà demandée aujourd'hui, demande close : pas de nouveau bouton avant demain",
        Chaine.demandeeAujourdhui() && !w.$("#o_demanderPart").length && texte(w.$("#o_convoisListes").html()).includes("déjà demandé votre part aujourd'hui")
        && !Chaine.demandeeAujourdhui(Date.now() + 24 * 3600 * 1000), texte(w.$("#o_convoisListes").html()).slice(0, 300));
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
    const contenuReponse = w.ForumAlliance.contenuReponse, pause = w.ForumConvois.PAUSE;
    w.ForumAlliance.contenuReponse = (id) => w.$(pages[id]);
    w.ForumConvois.PAUSE = 0;
    w.localStorage.removeItem(w.ForumConvois.CLE_SUJETS);
    const fc = new w.ForumConvois({consulterSujet : async (id) => id});
    fc.section = async () => "1";
    fc._liste = async () => [{id : "31", titre : "[Close] Lycaon : 500 bois", reponses : 1, dernier : "Lycaon " + auj},
        {id : "32", titre : "[Close] Poupette : 500 bois", reponses : 1, dernier : "Poupette " + auj}];
    const ouvertes = await fc.demandes();
    w.ForumAlliance.contenuReponse = contenuReponse;
    w.ForumConvois.PAUSE = pause;
    w.localStorage.removeItem(w.ForumConvois.CLE_SUJETS);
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
    verifier("convoi direct accepté : noté dans les livraisons du jour et compté ; annulé dans le jeu : annulation notée, retiré du compteur",
        compte === 33498808 && notees.length === 1 && notees[0].pseudo === "Lycaon" && notees[0].convoi.materiaux === 3498808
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
    w.localStorage.removeItem(CC.CLE_ENVOYES);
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
    console.log(`\n${ok} OK, ${ko} KO`);
    process.exit(ko ? 1 : 0);
})();

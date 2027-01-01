// Tests : convois de l'alliance sur la vraie page commerce.php enregistrée (CommerceConvois) : affichage, « Livrer », convois
// envoyés, reçus et annulés notés sur un forum simulé, fiche d'entrepôt, rappel.
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || require("path").join(__dirname, ".."));
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };

const PAGE_COMMERCE = path.join(__dirname, "donnees", "jeu", "commerce.php.html");
if(!require("fs").existsSync(PAGE_COMMERCE)){ console.log("SAUTÉ : données réelles absentes (" + PAGE_COMMERCE + ")"); process.exit(0); }
let page = fs.readFileSync(PAGE_COMMERCE, "utf8");
// un convoi en cours vers Bob, avant la page
page = page.replace(`<div id="centre"><br/>`, `<div id="centre"><br/><strong>- Vous allez livrer 12 000 <img> et 0 <img> à <a href="Membre.php?Pseudo=Bob">Bob</a> dans 2H</strong> - <a href="#">Annuler</a><br/>`);
const dom = new JSDOM(page, {runScripts : "outside-only", url : "https://s4.fourmizzz.fr/commerce.php"});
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
for(const f of ["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Progression.js", "js/commun/Jeu.js", "js/donnees/couts.js", "js/service/ForumAlliance.js", "js/modele/DemandeConvoi.js", "js/service/ForumConvois.js", "js/service/Chaine.js", "js/service/ConvoisRecus.js", "js/vue/VueChaine.js", "js/page/CommerceConvois.js", "js/page/Commerce.js"]){
    let src = fs.readFileSync(path.join(repo, f), "utf8");
    src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
    vm.runInContext(src, ctx, {filename : f});
}
w.monProfil = {pseudo : "Fourmilion", niveauConstruction : {}, niveauRecherche : {}};
const {CommerceConvois : CC, PageCommerce : P, DemandeConvoi : D} = w;
const {Chaine : C, ForumConvois : F, ConvoisRecus : CR} = w, H = 3600e3;

// ---- 1. Fonctions pures ----
const convois = P.lireConvois(), c = (joueur, n, m, secondes, envoi = true) => ({envoi, joueur, nourriture : n, materiaux : m, secondes, fin : w.moment().add(secondes, "s")});
verifier("variables du formulaire du jeu", P.variableScript("max_nourriture") === 2576980378100 && P.variableScript("max_materiaux") === 189627929298 && P.ouvrieresDisponibles().disponibles === 559750600 - 23198045);
verifier("convoi en cours lu", convois.length === 1 && convois[0].joueur === "Bob" && convois[0].nourriture === 12000);
const avant = [{joueur : "Bob", n : 12000, m : 0, fin : convois[0].fin.valueOf()}];
verifier("nouveau convoi : pas en cours avant, même avec le même chargement ; aucun si le jeu l'a refusé",
    CC.nouveaux(avant, [convois[0], c("Bob", 5000, 0, 3600)]).map((x) => x.nourriture).join() === "5000" && CC.nouveaux(avant, [convois[0], c("Bob", 12000, 0, 9000)])[0].secondes === 9000 && !CC.nouveaux(avant, [convois[0]]).length);
const envoye = {id : "e1", sujet : "701", joueur : "Bob", n : 400000, m : 10000, fin : Date.now() + 3 * H}, ligneBob = c("Bob", 400000, 10000, 3 * 3600), autre = c("Alice", 5, 0, 600);
verifier("annulé : absent alors que d'autres envois sont lus ; pas s'il est présent, ni si rien n'est lu sans clic sur Annuler, ni à 2 minutes du retour",
    CC.annules([envoye], [autre]).length === 1 && !CC.annules([envoye], [ligneBob, autre]).length && !CC.annules([envoye], []).length && CC.annules([{...envoye, annule : true}], []).length === 1 && !CC.annules([{...envoye, fin : Date.now() + 60e3}], [autre]).length);
verifier("seul convoi en cours annulé d'un autre appareil : reconnu quand la page est lue à coup sûr", CC.annules([envoye], [], Date.now(), true).length === 1);
verifier("lecture sûre : autant de lignes lues que de convois affichés, pour les envois et pour les arrivées", CC.lisibles(convois, true) && !CC.lisibles([], true) && CC.lisibles([], false));
verifier("deux convois identiques, un seul encore en cours : l'autre est annulé", CC.annules([envoye, {...envoye, id : "jumeau"}], [ligneBob, autre]).map((x) => x.id).join() === "jumeau");
const dom3 = new JSDOM(`<div id="centre"><strong>- Vous allez livrer 1 000 <img> et 2 000 <img> à <a href="Membre.php?Pseudo=Le-dans-eur">Le-dans-eur</a> dans 3H 10m</strong> - <a href="#">Annuler</a><br/></div>`);
w.$("#centre").prepend(dom3.window.document.getElementById("centre").innerHTML);
const danseur = P.lireConvois().find((x) => x.joueur === "Le-dans-eur");
verifier("pseudo contenant « dans » : quantités et durée lues correctement", danseur && danseur.nourriture === 1000 && danseur.materiaux === 2000 && danseur.secondes === 3 * 3600 + 600);

(async () => {
    // ---- 2. Forum simulé ----
    const forum = require("./outils/faux_forum")(w), ids = () => JSON.parse(w.localStorage.getItem(CC.CLE_ENVOYES) || "[]"), postes = () => forum.ecritures.filter((x) => !/ALZ1;s;/.test(x) && !x.startsWith("titre:") && !/Entrepôt/.test(x));
    let messages = [];
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
    CR.lire = async () => ({recus : messages, incomplet : false});
    w.Alliance = {membresActuels : () => Object.fromEntries([["Gros", 9000], ["Bob", 100], ["Alice", 100], ["Fourmilion", 5000]].map(([p, terrain]) => [p, {terrain}])), monTerrain : () => 0};
    w.monProfil.niveauConstruction = {[w.CONSTR.ENTREPOT_MATERIAUX] : 20};
    Object.defineProperty(w.Jeu, "materiaux", {configurable : true, get : () => 1000});
    F.PAUSE_FICHE = 0;
    // une page chargée par un joueur : son navigateur (localStorage) est le sien
    const navigateurs = {}, page = async (pseudo, lignes, options = {}) => {
        const cles = [CC.CLE_ENVOYES, CC.CLE_ENTRANTS, CC.CLE_ANNONCES, F.CLE_FICHE], mien = navigateurs[pseudo] = navigateurs[pseudo] || {};
        for(const k of cles) if(mien[k]) w.localStorage.setItem(k, mien[k]); else w.localStorage.removeItem(k);
        w.monProfil.pseudo = pseudo;
        w.$("#o_convois").remove();
        w.Chaine.RELEVE = Date.now();
        // nouvelle page : la liste des sujets gardée par la précédente n'existe plus
        F._listePartagee = null;
        const vue = new CC(lignes, new F(forum.client), options);
        if(options.horsCommerce) await vue.charger(); else await vue.executer();
        await vue.enregistrement;
        for(const k of cles) mien[k] = w.localStorage.getItem(k);
        return vue;
    };
    const etat = (vue, pseudo) => vue.etats().find((e) => e.pseudo === pseudo);
    forum.ouvrir();

    // ---- 3. Affichage et fiche ----
    let vue = await page("Fourmilion", []);
    verifier("page Commerce : tableau et historique, sans « Demander ma part » ni « Clore »", w.$("#o_convois .o_chaineAlliance tbody tr").length === 4 && w.$("#o_convoisHistorique").length === 1 && !/Demander ma part|Clore/.test(w.$("#o_convois").text()));
    verifier("mon stockage publié de lui-même", forum.sujets.length === 1 && forum.sujets[0].titre === "*** STOCKAGE ***" && /^ \{ wood\} : \[b\]\[color=#000099\][\d ]+\[\/color\]\[\/b\] \[\[b\]\[color=#09750c\][\d ]+\[\/color\]\[\/b\] libre\]/.test(forum.sujets[0].messages[1].texte) && forum.sujets[0].messages[0].texte === w.DemandeConvoi.presentationStockage(), forum.sujets.map((x) => x.titre).join());
    vue = await page("Bob", []);
    verifier("vue par un autre membre : ma place libre est connue", etat(vue, "Fourmilion").libre > 0 && etat(vue, "Alice").libre === null);
    w.$("#o_convoisListes").remove();
    w.$("body").append('<div id="o_convoisEtat"></div><div id="o_convoisListes"></div>');
    await page("Fourmilion", [], {horsCommerce : true});
    verifier("boîte Convois : le même tableau, sans l'historique", w.$("#o_convoisListes .o_chaineAlliance").length === 1 && !w.$("#o_convoisHistorique").length);
    w.$("body > #o_convoisEtat, body > #o_convoisListes").remove();

    // ---- 3 bis. Affichage immédiat : derniers chiffres connus, corrigés une fois le forum lu ----
    w.monProfil.pseudo = "Alice";
    await new F(forum.client).noter(Date.now() + H, D.messageLivraison({id : "vol1", materiaux : 111, arrivee : Date.now() + H}, "Bob"));
    await page("Gros", convois, {horsCommerce : true});
    w.$("body").append('<div id="o_convoisEtat"></div><div id="o_convoisListes"></div>');
    await page("Gros", convois, {horsCommerce : true});
    w.monProfil.pseudo = "Alice";
    await new F(forum.client).noter(Date.now() + H, D.messageLivraison({id : "vol2", materiaux : 222, arrivee : Date.now() + H}, "Bob"));
    w.monProfil.pseudo = "Gros";
    {
        const lire = F.prototype._sujets;
        let ouvrir;
        const porte = new Promise((r) => { ouvrir = r; }), route = () => w.$("#o_convoisListes tr").filter((i, tr) => w.$(tr).find("td").first().text() === "Bob").text();
        F.prototype._sujets = async function(){ await porte; return lire.call(this); };
        w.$("#o_convoisListes").empty();
        const resume = w.localStorage.getItem(CC.CLE_RESUME), boite = new CC([], new F(forum.client), {horsCommerce : true}), fini = boite.charger();
        verifier("ouverture : tableau affiché avant toute réponse du forum, convois connus compris", w.$("#o_convoisListes .o_chaineAlliance tbody tr").length === 4 && /111 ·/.test(route()) && /mise à jour en cours/.test(w.$(".o_chaineApercu").text()), route());
        verifier("ouverture : « Livrer » attend la lecture du forum, résumé inchangé", w.$("#o_convoisListes .o_livrerPart").length > 0 && !w.$("#o_convoisListes .o_livrerPart:not(:disabled)").length && w.localStorage.getItem(CC.CLE_RESUME) === resume);
        ouvrir(); await fini; await boite.enregistrement;
        verifier("forum lu : chiffres corrigés sur place, « Livrer » actif", /222 ·/.test(route()) && !w.$(".o_chaineApercu").length && w.$("#o_convoisListes .o_livrerPart:not(:disabled)").length > 0, route());
        F.prototype._sujets = () => Promise.reject(new Error("réseau"));
        const alerte = console.warn; console.warn = () => {};
        await new CC([], new F(forum.client), {horsCommerce : true}).charger();
        console.warn = alerte;
        F.prototype._sujets = lire;
        verifier("forum injoignable : derniers chiffres gardés, dits non actualisés, « Livrer » inactif", /222 ·/.test(route()) && /n'ont pas pu être actualisés/.test(w.$(".o_chaineApercu").text()) && /n'ont pas pu être lus/.test(w.$("#o_convoisEtat").text()) && !w.$("#o_convoisListes .o_livrerPart:not(:disabled)").length);
        for(const s of forum.sujets) s.messages = s.messages.filter((m) => !/i=vol[12]/.test(m.texte));
        forum.sujets = forum.sujets.filter((s) => s.messages.length);
        w.localStorage.removeItem(F.CLE_CACHE);
    }
    w.$("body > #o_convoisEtat, body > #o_convoisListes").remove();

    // ---- 4. Livrer ----
    vue = await page("Gros", convois);
    const du = etat(vue, "Bob").aLivrer;
    await vue.livrer("Bob");
    verifier("Livrer : formulaire du jeu rempli avec ce qui manque à la part", du > 0 && w.$("#pseudo_convoi").val() === "Bob" && w.$("#input_nbNourriture").val() === "0" && w.$("#input_nbMateriaux").val() === String(du), w.$("#input_nbMateriaux").val() + " / " + du);
    // un autre membre livre entre-temps
    w.monProfil.pseudo = "Alice";
    await new F(forum.client).noter(Date.now() + H, D.messageLivraison({id : "a1", materiaux : du - 10, arrivee : Date.now() + H}, "Bob"));
    w.monProfil.pseudo = "Gros";
    await vue.livrer("Bob");
    verifier("Livrer : forum relu au clic, le convoi d'un autre livreur est déduit", w.$("#input_nbMateriaux").val() === "10", w.$("#input_nbMateriaux").val());
    w.monProfil.pseudo = "Alice";
    await new F(forum.client).noter(Date.now() + H, D.messageLivraison({id : "a2", materiaux : 10, arrivee : Date.now() + H}, "Bob"));
    w.monProfil.pseudo = "Gros"; w.$("#input_nbMateriaux").val("7");
    await vue.livrer("Bob");
    verifier("Livrer : part déjà couverte, rien n'est préparé", w.$("#input_nbMateriaux").val() === "7" && /n'a plus besoin/.test(w.toasts.at(-1)), w.toasts.at(-1));
    // hors de la page Commerce
    let ouverte = "";
    const naviguer = w.Jeu.naviguer; w.Jeu.naviguer = (u) => { ouverte = u; };
    await new CC([], new F(forum.client), {horsCommerce : true}).livrer("Alice");
    w.Jeu.naviguer = naviguer;
    verifier("Livrer hors de la page Commerce : l'ouvre, membre retenu", ouverte === "commerce.php" && JSON.parse(w.sessionStorage.getItem(CC.CLE_LIVRER)).pseudo === "Alice");
    // Alice n'a pas publié sa place libre
    const retenue = w.sessionStorage.getItem(CC.CLE_LIVRER);
    w.$("#pseudo_convoi").val("");
    await page("Gros", convois);
    verifier("place libre inconnue : rien n'est préparé, et c'est dit", w.$("#pseudo_convoi").val() === "" && /n'est pas connue/.test(w.toasts.at(-1)) && w.sessionStorage.getItem(CC.CLE_LIVRER) === null, w.toasts.at(-1));
    w.sessionStorage.setItem(CC.CLE_LIVRER, retenue);
    const lireConvois = F.prototype.convois;
    F.prototype.convois = async function(...p){ const r = await lireConvois.apply(this, p); this.fiches.set("alice", {pseudo : "Alice", libre : 1e6, capacite : 2e6, date : Date.now()}); return r; };
    vue = await page("Gros", convois);
    F.prototype.convois = lireConvois;
    verifier("à l'arrivée sur la page Commerce : formulaire rempli, une seule fois", w.$("#pseudo_convoi").val() === "Alice" && w.sessionStorage.getItem(CC.CLE_LIVRER) === null);

    // ---- 5. Convoi envoyé, avec ou sans « Livrer » ----
    const formulaire = () => { w.$("input[name='convoi']").closest("form").off("submit").on("submit", (x) => x.preventDefault()); };
    formulaire(); vue._surveillerEnvoi(); w.$("input[name='convoi']").closest("form").trigger("submit");
    forum.ecritures.length = 0;
    const vers = c("Alice", 200, 3000, 2 * 3600), horsAlliance = c("Inconnu", 0, 5, 2 * 3600);
    vue = await page("Gros", [...convois, vers, horsAlliance]);
    verifier("convoi envoyé : noté dans le journal de la semaine d'arrivée, pas celui vers un joueur hors de l'alliance", postes().length === 1 && /Gros > Alice/.test(forum.sujets.flatMap((x) => x.messages).at(-1).texte + postes()[0]) && ids().length === 1 && ids()[0].sujet, forum.ecritures.join(" | "));
    const ligneA = D.lireLigne(forum.sujets.flatMap((x) => x.messages).find((m) => /> Alice/.test(m.texte)).texte).champs;
    verifier("arrivée notée : la durée affichée par le jeu, bois et pommes", Math.abs(Number(ligneA.a) - Date.now() - 2 * H) < 60e3 && ligneA.v === "2" && ligneA.m === "3000" && ligneA.n === "200", JSON.stringify(ligneA));
    verifier("affiché en route", etat(vue, "Alice").route === 3000);
    forum.ecritures.length = 0;
    await page("Gros", [...convois, vers, horsAlliance]);
    verifier("page rechargée : pas noté deux fois", !postes().length, postes().join());
    // le destinataire le voit arriver sur sa page Commerce
    await page("Alice", [c("Gros", 200, 3000, 2 * 3600, false)]);
    verifier("vu aussi par son destinataire : pas noté deux fois", !postes().length, postes().join());
    messages = [{id : "m1", date : Number(ligneA.a) , de : "Gros", nourriture : 200, materiaux : 3000}];
    vue = await page("Alice", []);
    verifier("reçu ensuite : toujours compté une seule fois", !postes().length && vue.convois().filter((x) => x.destinataire === "Alice").length === 1, postes().join());
    messages = [];
    // annulation par l'expéditeur
    await page("Gros", [...convois, horsAlliance]);
    verifier("convoi annulé dans le jeu : retiré du forum", postes().length === 1 && /ALZ1;x/.test(postes()[0]) && !ids().length, postes().join(" | "));
    vue = await page("Bob", []);
    verifier("annulation vue par les autres", etat(vue, "Alice").route === 0);
    // annulation publiée, mais page quittée (ou relecture ratée) avant que l'extension oublie le convoi : publiée une seule fois
    const quittee = c("Alice", 0, 4321, 5 * 3600), idQuittee = "quit1";
    w.monProfil.pseudo = "Gros";
    const sujetQuittee = await new F(forum.client).noter(Date.now() + 5 * H, D.messageLivraison({id : idQuittee, materiaux : 4321, arrivee : Date.now() + 5 * H}, "Alice")),
        suivi = {id : idQuittee, sujet : sujetQuittee, joueur : "Alice", n : 0, m : 4321, fin : quittee.fin.valueOf()};
    navigateurs.Gros[CC.CLE_ENVOYES] = JSON.stringify([suivi]);
    forum.ecritures.length = 0;
    const lireSujet = F.prototype._lire, alerteAvant = console.warn;
    let ratees = 0;
    console.warn = () => {};
    F.prototype._lire = function(id){ return postes().length && !ratees++ ? Promise.reject(new Error("page quittée")) : lireSujet.call(this, id); };
    await page("Gros", [...convois, horsAlliance]);
    F.prototype._lire = lireSujet;
    console.warn = alerteAvant;
    verifier("annulation publiée, suite interrompue : convoi encore suivi ici", ratees === 1 && postes().length === 1 && ids().length === 1, postes().join(" | ") + ids().length);
    for(let i = 0; i < 3; i++) await page("Gros", [...convois, horsAlliance]);
    verifier("aux chargements suivants : annulation pas republiée, convoi oublié", postes().length === 1 && !ids().length, postes().join(" | "));
    // convoi noté, page quittée avant de retenir son sujet, puis annulé : retiré quand même
    await new F(forum.client).noter(Date.now() + 5 * H, D.messageLivraison({id : "quit2", materiaux : 4322, arrivee : Date.now() + 5 * H}, "Alice"));
    navigateurs.Gros[CC.CLE_ENVOYES] = JSON.stringify([{...suivi, id : "quit2", sujet : null, m : 4322}]);
    forum.ecritures.length = 0;
    vue = await page("Gros", [...convois, horsAlliance]);
    verifier("convoi noté mais sujet pas encore retenu, puis annulé : retiré du forum", postes().length === 1 && /ALZ1;x;i=quit2/.test(postes()[0]) && etat(vue, "Alice").route === 0, postes().join(" | "));

    // ---- 6. Expéditeur sans l'extension : relevé par le destinataire ----
    forum.ecritures.length = 0;
    const deGros = c("Gros", 0, 5000, 3600, false), arriveeGros = deGros.fin.valueOf();
    vue = await page("Fourmilion", [deGros, c("Pirate", 0, 6, 3600, false)]);
    verifier("convoi à recevoir d'un membre : noté au nom de son expéditeur ; joueur hors de l'alliance écarté", postes().length === 1 && etat(vue, "Fourmilion").route === 5000 && vue.convois().some((x) => x.donneur === "Gros" && x.auteur === "Fourmilion"), postes().join(" | "));
    forum.ecritures.length = 0;
    await page("Fourmilion", [], {horsCommerce : true});
    await page("Fourmilion", []);
    verifier("page sans convoi lisible : rien n'est retiré à tort par la boîte", postes().every((x) => /ALZ1;x/.test(x)) );
    forum.ecritures.length = 0;
    vue = await page("Fourmilion", [deGros]);
    const nbAvant = vue.convois().filter((x) => x.donneur === "Gros" && x.bois === 5000).length;
    verifier("convoi de nouveau visible : compté une fois", nbAvant === 1, nbAvant);
    // reçu
    messages = [{id : "m2", date : arriveeGros, de : "gros", nourriture : 0, materiaux : 5000}, {id : "m3", date : Date.now() - 1000, de : "Bob", nourriture : 0, materiaux : 40}, {id : "m4", date : Date.now() - 1000, de : "Pirate", nourriture : 0, materiaux : 41}];
    forum.ecritures.length = 0;
    vue = await page("Fourmilion", []);
    verifier("messages du jeu : convoi jamais vu noté comme reçu, celui déjà noté non", postes().length === 1 && /Bob > Fourmilion.*arrivé le/.test(postes()[0]) && vue.convois().filter((x) => x.destinataire === "Fourmilion").length === 2, postes().join(" | "));
    // quantité reçue différente de celle notée par l'expéditeur
    const quand = Date.now() - 5000;
    w.monProfil.pseudo = "Alice";
    await new F(forum.client).noter(quand, D.messageLivraison({id : "a9", materiaux : 800, arrivee : quand}, "Fourmilion"));
    messages = [...messages, {id : "m5", date : quand, de : "Alice", nourriture : 0, materiaux : 700}];
    forum.ecritures.length = 0;
    vue = await page("Fourmilion", []);
    const dAlice = vue.convois().filter((x) => x.donneur === "Alice" && x.destinataire === "Fourmilion");
    verifier("quantité reçue différente : elle remplace celle notée par l'expéditeur", dAlice.length === 1 && dAlice[0].bois === 700 && postes().length === 2, JSON.stringify(dAlice) + postes().join(" | "));
    forum.ecritures.length = 0;
    vue = await page("Fourmilion", []);
    verifier("rechargement : rien de nouveau à noter", !postes().length, postes().join(" | "));
    // deux onglets : le second a lu le forum avant l'écriture du premier
    messages = [...messages, {id : "m6", date : Date.now(), de : "Bob", nourriture : 0, materiaux : 99}];
    w.monProfil.pseudo = "Fourmilion";
    const o1 = new CC([], new F(forum.client), {horsCommerce : true}), o2 = new CC([], new F(forum.client), {horsCommerce : true});
    await o1._lire(); await o2._lire();
    forum.ecritures.length = 0;
    await o1._enregistrer(); await o2._enregistrer();
    verifier("deux onglets : noté une seule fois", postes().length === 1, postes().join(" | "));

    // ---- 6 bis. Annulé puis renvoyé à l'identique ----
    {
        const envoyer = async (de, joueur, m, dans) => {
            w.sessionStorage.setItem(CC.CLE_PREVU, JSON.stringify({date : Date.now(), avant : []}));
            const c = {elt : w.document.createElement("strong"), envoi : true, joueur, nourriture : 0, materiaux : m, secondes : dans / 1000, fin : w.moment(Date.now() + dans)};
            return [c, await page(de, [c])];
        }, lisibles = CC.lisibles, route = (v, p, m) => etat(v, p).enRoute.filter((c) => c.bois === m).length;
        CC.lisibles = () => true;
        await envoyer("Gros", "Alice", 4321, 2 * H);
        await page("Gros", []);
        forum.ecritures.length = 0;
        const [, apres] = await envoyer("Gros", "Alice", 4321, 2 * H + 3 * 60e3);
        verifier("annulé puis renvoyé à l'identique : le nouveau convoi est noté", postes().filter((t) => /ALZ1;l/.test(t) && /m=4321/.test(t)).length === 1 && route(apres, "Alice", 4321) === 1, postes().join(" | "));
        const entrant = (dans) => ({elt : w.document.createElement("strong"), envoi : false, joueur : "Alice", nourriture : 0, materiaux : 8765, secondes : dans / 1000, fin : w.moment(Date.now() + dans)});
        await page("Fourmilion", [entrant(2 * H)]);
        await page("Fourmilion", []);
        forum.ecritures.length = 0;
        const recu = await page("Fourmilion", [entrant(2 * H + 3 * 60e3)]);
        verifier("même chose pour un convoi relevé par son destinataire", postes().filter((t) => /ALZ1;l/.test(t) && /m=8765/.test(t)).length === 1 && route(recu, "Fourmilion", 8765) === 1, postes().join(" | "));
        w.localStorage.removeItem(CC.CLE_ENTRANTS);
        // noté par le destinataire avant que l'expéditeur ne revienne sur la page Commerce
        await page("Fourmilion", [{...entrant(3 * H), joueur : "Bob", materiaux : 7531}]);
        await envoyer("Bob", "Fourmilion", 7531, 3 * H);
        forum.ecritures.length = 0;
        const annule = await page("Bob", []);
        verifier("noté par le destinataire, annulé par l'expéditeur : retiré une fois", postes().filter((t) => /ALZ1;x/.test(t)).length === 1 && route(annule, "Fourmilion", 7531) === 0, postes().join(" | "));
        w.localStorage.removeItem(CC.CLE_ENVOYES); w.localStorage.removeItem(CC.CLE_ENTRANTS);
        CC.lisibles = lisibles;
    }

    // ---- 6 ter. Page quittée juste après l'envoi, rouverte après l'arrivée ----
    {
        const arrive = (id, m, plus = {}) => ({id, sujet : null, joueur : "Alice", n : 0, m, fin : Date.now() - H, ...plus}), notes = (m) => postes().filter((t) => new RegExp("ALZ1;l;.*m=" + m + ";").test(t)).length;
        navigateurs.Gros[CC.CLE_ENVOYES] = JSON.stringify([arrive("tard1", 6101), arrive("tard2", 6102, {annule : true}), arrive("tard3", 6103, {fin : Date.now() - 3 * 24 * H})]);
        forum.ecritures.length = 0;
        await page("Gros", []);
        verifier("convoi arrivé sans avoir été noté : noté ; pas un convoi annulé, ni un trop ancien", notes(6101) === 1 && !notes(6102) && !notes(6103), postes().join(" | "));
        forum.ecritures.length = 0;
        await page("Gros", []); await page("Gros", []);
        verifier("puis plus jamais, et oublié", !postes().length && !ids().some((e) => /^tard/.test(e.id)), postes().join(" | ") + JSON.stringify(ids()));
    }

    // ---- 7. Pannes ----
    messages = [...messages, {id : "m7", date : Date.now(), de : "Bob", nourriture : 0, materiaux : 123}];
    forum.panneEcriture = true; forum.ecritures.length = 0;
    const alerte = console.warn; console.warn = () => {};
    vue = await page("Fourmilion", []);
    verifier("écriture refusée : convoi affiché quand même, prévenu", etat(vue, "Fourmilion").recu >= 123 && /Nouvel essai/.test(w.toasts.at(-1)), w.toasts.at(-1));
    forum.panneEcriture = false;
    await page("Fourmilion", []);
    verifier("chargement suivant : noté", postes().length === 1 && /123\[/.test(postes()[0]), postes().join(" | "));
    w.localStorage.removeItem(F.CLE_CACHE); forum.panneSujet = forum.sujets.find((x) => /^Livraisons/.test(x.titre)).id;
    messages = [...messages, {id : "m8", date : Date.now(), de : "Bob", nourriture : 0, materiaux : 321}];
    forum.ecritures.length = 0;
    vue = await page("Fourmilion", []);
    await vue.livrer("Bob");
    verifier("forum lu en partie : rien d'écrit, « Livrer » ne prépare rien", !forum.ecritures.length && !w.$(".o_livrerPart").length && /rien n'est préparé/.test(w.toasts.at(-1)), forum.ecritures.join());
    forum.panneSujet = null;
    const section = forum.client.consulterSection;
    forum.client.consulterSection = () => Promise.reject(new Error("réseau"));
    await page("Fourmilion", []);
    verifier("forum injoignable : message", /n'ont pas pu être lus/.test(w.$("#o_convoisEtat").text()));
    forum.client.consulterSection = section;
    console.warn = alerte;

    // ---- 8. Clic sur « Annuler », rappel ----
    const dom2 = new JSDOM(`<div id="centre"><strong>- Vous allez livrer 400 000 <img> et 10 000 <img> à <a href="Membre.php?Pseudo=Bob">Bob</a> dans 3H</strong> - <a href="#">Annuler</a><br/></div>`);
    w.$("#centre").prepend(dom2.window.document.getElementById("centre").innerHTML);
    const lus = P.lireConvois();
    w.localStorage.setItem(CC.CLE_ENVOYES, JSON.stringify([{...envoye, fin : lus.find((x) => x.nourriture === 400000).fin.valueOf()}]));
    new CC(lus, new F(forum.client))._surveillerAnnulation();
    w.$("#centre > a").filter((i, a) => w.$(a).text() === "Annuler").first().on("click", (x) => x.preventDefault()).click();
    verifier("clic sur Annuler : convoi marqué annulé", ids()[0].annule === true);
    await new CC(lus, new F(forum.client)).annulations();
    verifier("clic sur Annuler sans suite, convoi toujours en cours : suivi à nouveau", ids().length === 1 && !ids()[0].annule, JSON.stringify(ids()));
    const zone = w.$("<div></div>").appendTo("body"), resume = (r) => w.localStorage.setItem(CC.CLE_RESUME, JSON.stringify(r));
    resume({date : Date.now(), aLivrer : 2, enRoute : 1});
    await CC.afficherRappel(zone);
    verifier("rappel : membres à livrer et convois en route, lien vers le commerce", zone.text().trim() === "Convois : 2 à livrer, 1 en route vers vous" && zone.find("[data-o-href='commerce.php']").length === 1, zone.text());
    resume({date : Date.now(), aLivrer : 0, enRoute : 0});
    await CC.afficherRappel(zone);
    verifier("rappel : rien à signaler, rien d'affiché", zone.html() === "");
    dom.reconfigure({url : "https://s4.fourmizzz.fr/Reine.php"});
    let lectures = 0;
    F.prototype.convois = async function(){ lectures++; this.fiches = new Map([["bob", {pseudo : "Bob", libre : 1e6, capacite : 2e6, date : Date.now()}]]); this.incomplet = false; return []; };
    w.monProfil.pseudo = "Gros"; w.localStorage.removeItem(CC.CLE_ENVOYES); w.localStorage.removeItem(CC.CLE_ENTRANTS);
    resume({date : Date.now() - 2 * CC.DUREE_RESUME, aLivrer : 9, enRoute : 0}); forum.ecritures.length = 0;
    await CC.afficherRappel(zone); await CC.afficherRappel(zone);
    verifier("résumé périmé : forum relu une fois, rien d'écrit, place inconnue (Alice) pas comptée", lectures === 1 && !forum.ecritures.length && /^Convois : 1 à livrer$/.test(zone.text().trim()), zone.text());
    F.prototype.convois = async () => null; resume({date : 0, aLivrer : 5});
    await CC.afficherRappel(zone);
    verifier("section absente : pas de rappel", zone.html() === "" && JSON.parse(w.localStorage.getItem(CC.CLE_RESUME)).absente === true);

    console.log(`\n${ok} OK, ${ko} KO`);
})().catch((e) => { console.log("ERREUR", e); console.log(`\n${ok} OK, ${ko + 1} KO`); });

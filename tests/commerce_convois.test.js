// Tests : demandes de convois sur la page commerce.php (CommerceConvois) : quantités, « Livrer », rattachement du convoi
// envoyé à sa demande, affichage, publication et clôture, sur la vraie page commerce enregistrée (scratchpad/jeu).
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
for(const f of ["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Jeu.js", "js/donnees/couts.js", "js/service/ForumAlliance.js", "js/modele/DemandeConvoi.js", "js/service/ForumConvois.js", "js/service/Chaine.js", "js/page/CommerceConvois.js", "js/page/Commerce.js"]){
    let src = fs.readFileSync(path.join(repo, f), "utf8");
    src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
    vm.runInContext(src, ctx, {filename : f});
}
w.monProfil = {pseudo : "Fourmilion", niveauConstruction : {}, niveauRecherche : {}};
const {CommerceConvois : CC, PageCommerce : P, DemandeConvoi : D} = w;
const attendre = () => new Promise((r) => setTimeout(r, 0));

// ---- 1. Fonctions pures ----
verifier("séparateurs de milliers : « 400.000 », « 1,500,000 », « 1.500 » ; décimales avec suffixe gardées",
    CC.lireQuantite("400.000") === 400000 && CC.lireQuantite("1,500,000") === 1500000 && CC.lireQuantite("1.500") === 1500 && CC.lireQuantite("1.5k") === 1500 && CC.lireQuantite("1,5M") === 1500000 && isNaN(CC.lireQuantite("1.500.00")));
// ancien membre de l'alliance : sa demande n'est plus proposée à la livraison (liste des membres inconnue : tout le monde l'est)
w.Alliance = {membresActuels : () => ({Bob : {}, Moi : {}})};
const demandeParti = new D({sujet : "1", demandeur : "Parti", nourriture : 1000}), demandeBob = new D({sujet : "2", demandeur : "bob", nourriture : 1000});
verifier("ancien membre : ni « Livrer » ni rappel ; membre actuel (casse ignorée) : oui", !CC.estMembre("Parti") && CC.estMembre("bob")
    && CC.resume([demandeParti, demandeBob]).autres === 1);
w.Alliance = {membresActuels : () => ({})};
verifier("liste des membres inconnue : toutes les demandes restent livrables", CC.estMembre("Parti"));
delete w.Alliance;
verifier("quantités saisies", CC.lireQuantite("400 000") === 400000 && CC.lireQuantite("400k") === 400000 && CC.lireQuantite("2M") === 2000000 && CC.lireQuantite("1,5M") === 1500000 && CC.lireQuantite("") === 0 && isNaN(CC.lireQuantite("beaucoup")));
verifier("à livrer : le reste si tout est disponible", JSON.stringify(CC.aLivrer({n : 1000, m : 500}, {nourriture : 1e9, materiaux : 1e9, transport : 1e9})) === '{"n":1000,"m":500}');
verifier("à livrer : borné par le transport, pommes d'abord", JSON.stringify(CC.aLivrer({n : 1000, m : 500}, {nourriture : 1e9, materiaux : 1e9, transport : 1200})) === '{"n":1000,"m":200}');
verifier("à livrer : borné par les stocks", JSON.stringify(CC.aLivrer({n : 1000, m : 500}, {nourriture : 300, materiaux : null, transport : Infinity})) === '{"n":300,"m":500}');
verifier("variables du formulaire du jeu", P.variableScript("max_nourriture") === 2576980378100 && P.variableScript("max_materiaux") === 189627929298 && P.ouvrieresDisponibles().disponibles === 559750600 - 23198045);
const convois = P.lireConvois(), m0 = w.moment();
verifier("convoi en cours lu", convois.length === 1 && convois[0].joueur === "Bob" && convois[0].nourriture === 12000);
const avant = [{n : 12000, m : 0, fin : convois[0].fin.valueOf()}];
const c = (joueur, n, m, secondes) => ({envoi : true, joueur, nourriture : n, materiaux : m, secondes, fin : w.moment().add(secondes, "s")});
verifier("nouveau convoi : celui qui n'était pas en cours", CC.nouveauConvoi({demandeur : "bob", avant, n : 5000, m : 0}, [convois[0], c("Bob", 5000, 0, 3600)])?.nourriture === 5000);
verifier("nouveau convoi : même chargement qu'un convoi en cours, mais nouveau", CC.nouveauConvoi({demandeur : "Bob", avant, n : 12000, m : 0}, [convois[0], c("Bob", 12000, 0, 9000)])?.secondes === 9000);
verifier("nouveau convoi : aucun (refusé par le jeu)", CC.nouveauConvoi({demandeur : "Bob", avant, n : 5000, m : 0}, [convois[0], c("Alice", 5000, 0, 60)]) === null);
verifier("arrivée à mi-chemin du retour", CC.arrivee({secondes : 7200}, 1000) === 1000 + 3600e3);

// ---- 2. Page : affichage, Livrer, envoi, rattachement, publication, clôture ----
const demande = (sujet, demandeur, n, m, convoisD = []) => {
    const d = new D({sujet, demandeur, nourriture : n, materiaux : m, echeance : "2020-01-01", texte : D.messageDemande({nourriture : n, materiaux : m})});
    d.convois = convoisD;
    return d;
};
const appels = [];
const forum = {
    liste : [demande("701", "Bob", 400000, 10000), demande("702", "Fourmilion", 0, 2000000, [{id : "q", expediteur : "Bob", nourriture : 0, materiaux : 500000, arrivee : Date.now() + 3600e3}])],
    demandes(){ appels.push("lire"); return Promise.resolve(this.liste); },
    ajouter(d, msg){ appels.push("msg:" + d.sujet + ":" + msg); return Promise.resolve(); },
    creerDemande(d){ appels.push("creer:" + d.nourriture + "/" + d.materiaux + "/" + d.echeance + "/" + d.commentaire); return Promise.resolve(); },
    renommerClose(d){ appels.push("close:" + d.sujet + ":" + d.texte.split("\n")[0]); return Promise.reject(new Error("droit refusé")); }
};
(async () => {
    const vue = new CC(convois, forum);
    await vue.executer();
    const lignes = w.$("#o_convois tbody tr");
    verifier("demande d'un autre : bouton Livrer, échéance passée en rouge", w.$("#o_convois .o_livrer").length === 1 && w.$("#o_convois .o_livrer").attr("data-sujet") === "701" && lignes.first().find(".o_red").length === 1, lignes.first().html());
    verifier("ma demande : convoi en route et bouton Clore", w.$("#o_convois .o_clore").attr("data-sujet") === "702" && /Bob : 500 000 bois, arrivée le/.test(w.$("#o_convois").text()));

    // Livrer
    w.$("#o_convois .o_livrer").click();
    let prevu = JSON.parse(w.sessionStorage.getItem(CC.CLE_PREVU));
    verifier("Livrer : formulaire du jeu pré-rempli", w.$("#pseudo_convoi").val() === "Bob" && w.$("#input_nbNourriture").val() === "400000" && w.$("#input_nbMateriaux").val() === "10000");
    verifier("Livrer : livraison prévue retenue avec les convois déjà en cours", prevu && prevu.sujet === "701" && !prevu.soumis && prevu.avant.length === 1);

    // envoi du formulaire (destinataire changé : oubliée)
    w.$("#pseudo_convoi").val("Alice");
    w.$("input[name='convoi']").closest("form").on("submit", (e) => e.preventDefault()).trigger("submit");
    verifier("envoi vers un autre joueur : livraison oubliée", w.sessionStorage.getItem(CC.CLE_PREVU) === null);
    w.sessionStorage.setItem(CC.CLE_PREVU, JSON.stringify(prevu));
    w.$("#pseudo_convoi").val("Bob"); w.$("#nbNourriture").val("400000"); w.$("#nbMateriaux").val("10000");
    w.$("input[name='convoi']").closest("form").trigger("submit");
    prevu = JSON.parse(w.sessionStorage.getItem(CC.CLE_PREVU));
    verifier("envoi vers le demandeur : livraison soumise avec son chargement", prevu.soumis === true && prevu.n === 400000 && prevu.m === 10000);

    // rechargement : convoi refusé par le jeu
    appels.length = 0;
    await new CC(convois, forum).rattacher();
    verifier("convoi absent après l'envoi : rien de posté, livraison oubliée", !appels.length && w.sessionStorage.getItem(CC.CLE_PREVU) === null && /pas été compté/.test(w.toasts.at(-1)));

    // rechargement : convoi accepté, erreur réseau puis nouvel essai
    w.sessionStorage.setItem(CC.CLE_PREVU, JSON.stringify(prevu));
    const accepte = [...convois, c("Bob", 400000, 10000, 7200)];
    const ajouter = forum.ajouter;
    forum.ajouter = () => Promise.reject({status : 0});
    await new CC(accepte, forum).rattacher();
    const garde = JSON.parse(w.sessionStorage.getItem(CC.CLE_PREVU));
    verifier("erreur réseau : convoi gardé pour un nouvel essai", garde && garde.convoi && garde.convoi.nourriture === 400000);
    // refus du forum (session expirée, message non retrouvé) : convoi gardé, raison affichée
    forum.ajouter = () => Promise.reject(new Error("Le forum a refusé l'envoi : <b>trop vite</b>."));
    await new CC([], forum).rattacher();
    verifier("refus du forum : convoi gardé, raison affichée (échappée)", JSON.parse(w.sessionStorage.getItem(CC.CLE_PREVU)).convoi.id === garde.convoi.id && /refusé l&#39;envoi : &lt;b&gt;trop vite/.test(w.toasts.at(-1)) && /Nouvel essai/.test(w.toasts.at(-1)), w.toasts.at(-1));
    forum.ajouter = ajouter;
    appels.length = 0;
    await new CC([], forum).rattacher();
    const ligne = D.lireLigne(appels[0] || "");
    verifier("nouvel essai : convoi posté dans le sujet de la demande", appels.length === 1 && appels[0].startsWith("msg:701:Convoi envoyé : 400 000 pommes et 10 000 bois") && ligne.type === "c" && ligne.champs.i === garde.convoi.id && ligne.champs.n === "400000", appels[0]);
    verifier("convoi posté : livraison oubliée, convoi retenu pour les annulations", w.sessionStorage.getItem(CC.CLE_PREVU) === null && JSON.parse(w.localStorage.getItem(CC.CLE_ENVOYES)).some((e) => e.id === garde.convoi.id && e.sujet === "701"));
    verifier("arrivée postée : à mi-chemin", Math.abs(Number(ligne.champs.a) * 1000 - (Date.now() + 3600e3)) < 60e3);

    // livraison prévue trop ancienne
    w.sessionStorage.setItem(CC.CLE_PREVU, JSON.stringify({...prevu, date : Date.now() - 2 * CC.DUREE_PREVU}));
    appels.length = 0;
    await new CC(accepte, forum).rattacher();
    verifier("livraison prévue trop ancienne : oubliée", !appels.length && w.sessionStorage.getItem(CC.CLE_PREVU) === null);

    // préremplissage d'une nouvelle demande : capacité des entrepôts (niveau 20 : 500 + 1200 × 2^20) moins le stock
    {
        const capacite = 500 + 1200 * Math.pow(2, 20);
        // stocks de la page capturée gardés, puis remis
        const stocks = ["#nb_nourriture", "#nb_materiaux"].map((id) => [id, w.$(id).length ? w.$(id).text() : null]);
        for(const [id] of stocks) if(!w.$(id).length) w.$("body").append(`<span id="${id.slice(1)}"></span>`);
        w.$("#nb_nourriture").text("1000000"); w.$("#nb_materiaux").text("200");
        const niveaux = w.monProfil.niveauConstruction, parametre = w.monProfil.parametre;
        w.monProfil.niveauConstruction = Object.assign([], {[w.CONSTR.ENTREPOT_NOURRITURE] : 20, [w.CONSTR.ENTREPOT_MATERIAUX] : 20});
        const avec = (valeur) => { w.monProfil.parametre = {preremplirConvoi : {valeur}}; return CC.quantitesPreremplies(); };
        const restante = avec(1), totale = avec(0), rien = avec(2);
        w.monProfil.parametre = undefined;
        const defaut = CC.quantitesPreremplies();
        w.monProfil.niveauConstruction = [];
        w.monProfil.parametre = {preremplirConvoi : {valeur : 1}};
        const inconnu = CC.quantitesPreremplies();
        w.monProfil.niveauConstruction = Object.assign([], {[w.CONSTR.ENTREPOT_NOURRITURE] : 20, [w.CONSTR.ENTREPOT_MATERIAUX] : 20});
        w.$("#nb_nourriture").text("illisible");
        const stockIllisible = CC.quantitesPreremplies();
        w.$("#nb_nourriture").text("1000000");
        verifier("préremplissage : stock illisible, place restante inconnue : champ vide (et non la capacité entière)",
            stockIllisible.n === 0 && stockIllisible.m === capacite - 200, JSON.stringify(stockIllisible));
        verifier("préremplissage : place restante (par défaut), capacité totale, rien ; niveau inconnu : champ vide",
            restante.n === capacite - 1000000 && restante.m === capacite - 200 && totale.n === capacite && totale.m === capacite && rien === null
            && defaut.n === restante.n && inconnu.n === 0 && inconnu.m === 0, JSON.stringify({restante, totale, rien, defaut, inconnu}));
        w.monProfil.niveauConstruction = Object.assign([], {[w.CONSTR.ENTREPOT_NOURRITURE] : 20, [w.CONSTR.ENTREPOT_MATERIAUX] : 20});
        w.$("#o_demandeN, #o_demandeM").val("");
        w.$("#o_nouvelleDemande").click();
        const n = CC.lireQuantite(w.$("#o_demandeN").val()), m = CC.lireQuantite(w.$("#o_demandeM").val());
        w.$("#o_nouvelleDemande").click();
        w.$("#o_demandeN").val("5k");
        w.$("#o_nouvelleDemande").click();
        verifier("formulaire : champs préremplis à l'ouverture (relus tels quels à la publication), saisie en cours gardée",
            n === capacite - 1000000 && m === capacite - 200 && w.$("#o_demandeN").val() === "5k", JSON.stringify([w.$("#o_demandeN").val(), n, m]));
        w.$("#o_nouvelleDemande").click();
        w.$("#o_demandeN, #o_demandeM").val("");
        w.monProfil.niveauConstruction = niveaux;
        w.monProfil.parametre = parametre;
        for(const [id, texte] of stocks) texte === null ? w.$(id).remove() : w.$(id).text(texte);
    }

    // publication
    w.$("#o_nouvelleDemande").click();
    w.$("#o_demandeN").val("abc");
    w.$("#o_formDemande").trigger("submit"); await attendre();
    verifier("quantité illisible : rien de publié", !appels.some((a) => a.startsWith("creer")));
    w.$("#o_demandeN").val("400k"); w.$("#o_demandeM").val(""); w.$("#o_demandeE").val("2026-12-25"); w.$("#o_demandeC").val("ponte");
    appels.length = 0;
    w.$("#o_formDemande").trigger("submit"); await attendre(); await attendre();
    verifier("publication : demande créée puis liste relue", appels[0] === "creer:400000/0/2026-12-25/ponte" && appels[1] === "lire", appels.join());
    // envoi parti mais forum non relu : pas de second clic possible avant relecture, liste relue
    const creer = forum.creerDemande, avecErreur = (code) => Object.assign(new Error("erreur " + code), {code});
    forum.creerDemande = (d, o = {}) => { appels.push("creer" + (o.doublon ? "+doublon" : "")); return Promise.reject(avecErreur("incertain")); };
    w.$("#o_nouvelleDemande").click(); w.$("#o_demandeN").val("400k");
    appels.length = 0;
    const boutonAvant = w.$("#o_publierDemande")[0];
    w.$("#o_formDemande").trigger("submit"); await attendre(); await attendre();
    verifier("envoi non vérifié : bouton pas réactivé, liste relue", appels.join() === "creer,lire" && (boutonAvant.disabled || !w.document.contains(boutonAvant)), appels.join());
    // demande identique déjà ouverte : confirmation avant d'en publier une autre
    let doublonAccepte = false;
    forum.creerDemande = (d, o = {}) => { appels.push("creer" + (o.doublon ? "+doublon" : "")); return o.doublon ? Promise.resolve() : Promise.reject(avecErreur("doublon")); };
    w.confirm = () => doublonAccepte;
    w.$("#o_nouvelleDemande").click(); w.$("#o_demandeN").val("400k");
    appels.length = 0;
    w.$("#o_formDemande").trigger("submit"); await attendre(); await attendre();
    verifier("demande identique, confirmation refusée : rien de republié", appels.join() === "creer" && !w.$("#o_publierDemande").prop("disabled"), appels.join());
    doublonAccepte = true; appels.length = 0;
    w.$("#o_formDemande").trigger("submit"); await attendre(); await attendre();
    verifier("demande identique, confirmation acceptée : publiée", appels.join() === "creer,creer+doublon,lire", appels.join());
    forum.creerDemande = creer;

    // clôture : message posté, titre refusé sans bloquer
    appels.length = 0;
    w.$("#o_convois .o_clore").click(); await attendre(); await attendre(); await attendre();
    verifier("clôture : message avec ce qui est livré, puis titre [Close] avec le premier message", appels[0] === "msg:702:Demande close. Reçu : rien. Merci !\nALZ1;f" && appels[1] === "close:702:Demande de convoi : 2 000 000 bois." && appels[2] === "lire", JSON.stringify(appels));
    verifier("clôture : titre refusé sans erreur affichée", w.toasts.at(-1) === "Demande close.");

    // section absente
    forum.demandes = () => Promise.resolve(null);
    await vue.charger();
    verifier("section absente : message", /n'existe pas encore/.test(w.$("#o_convoisEtat").text()) && !w.$("#o_convoisListes").html());

    // ---- 3. Étape 4 : clôture automatique, annulations, rappel ----
    // demande du joueur entièrement livrée d'après le forum : signalée, jamais close sans lui
    const livree = demande("703", "Fourmilion", 1000, 0, [{id : "l", expediteur : "Bob", nourriture : 1000, materiaux : 0, arrivee : Date.now() - 1000}]);
    const ouverte = demande("704", "Fourmilion", 1000, 0);
    forum.demandes = () => Promise.resolve([livree, ouverte, demande("701", "Bob", 5, 0)]);
    forum.renommerClose = (d) => { appels.push("close:" + d.sujet); return Promise.resolve(); };
    appels.length = 0;
    await vue.charger();
    const ligneLivree = w.$("#o_convois .o_clore[data-sujet='703']").closest("td");
    verifier("demande entièrement livrée : rien n'est écrit sur le forum", !appels.some((a) => a.startsWith("msg") || a.startsWith("close")), JSON.stringify(appels));
    verifier("demande entièrement livrée : signalée avec son bouton Clore, l'autre sans", /Tout semble livré/.test(ligneLivree.text()) && ligneLivree.find(".o_highlight_success").length === 1 && !/Tout semble livré/.test(w.$("#o_convois .o_clore[data-sujet='704']").closest("td").text()));
    const resume = JSON.parse(w.localStorage.getItem(CC.CLE_RESUME));
    verifier("résumé du rappel retenu : 1 à livrer, 2 à moi", resume.autres === 1 && resume.miennes === 2, JSON.stringify(resume));
    // clôture par le demandeur : la confirmation liste les convois annoncés et leurs expéditeurs
    let question = "";
    w.confirm = (texte) => { question = texte; return false; };
    appels.length = 0;
    w.$("#o_convois .o_clore[data-sujet='703']").click(); await attendre();
    verifier("clôture : confirmation avec les convois annoncés par expéditeur, refusée = rien d'écrit", /Convois annoncés sur le forum :\n- Bob : 1 000 pommes/.test(question) && /bien reçus dans le jeu/.test(question) && !appels.length, JSON.stringify(question));
    w.confirm = () => true;

    // convois annulés
    const fin = Date.now() + 3 * 3600e3, envoye = {id : "e1", sujet : "701", joueur : "Bob", n : 400000, m : 10000, fin};
    const ligneBob = c("Bob", 400000, 10000, 3 * 3600), autre = c("Alice", 5, 0, 600);
    verifier("convoi compté toujours en cours", CC.estEnCours(envoye, [ligneBob]) && !CC.estEnCours(envoye, [autre]));
    verifier("annulé : absent alors que d'autres envois sont lus", CC.annules([envoye], [autre]).length === 1);
    verifier("pas annulé : présent", CC.annules([envoye], [ligneBob, autre]).length === 0);
    const jumeau = {...envoye, id : "jumeau", sujet : "702"}, annulesJumeaux = CC.annules([envoye, jumeau], [ligneBob, autre]);
    verifier("deux convois identiques comptés, un seul encore en cours : l'autre est annulé", annulesJumeaux.length === 1 && annulesJumeaux[0].id === "jumeau",
        JSON.stringify(annulesJumeaux));
    verifier("pas annulé : aucun envoi lu sans clic sur Annuler (lecture douteuse)", CC.annules([envoye], []).length === 0 && CC.annules([{...envoye, annule : true}], []).length === 1);
    verifier("pas annulé : retour dans moins de 2 minutes", CC.annules([{...envoye, fin : Date.now() + 60e3}], [autre]).length === 0);
    w.localStorage.setItem(CC.CLE_ENVOYES, JSON.stringify([envoye, {...envoye, id : "e2", n : 7}, {...envoye, id : "vieux", fin : Date.now() - 1000}]));
    appels.length = 0;
    await new CC([ligneBob, autre], forum).annulations();
    const restants = JSON.parse(w.localStorage.getItem(CC.CLE_ENVOYES));
    verifier("annulation postée pour le convoi disparu, convoi revenu oublié", appels.length === 1 && appels[0] === "msg:701:Convoi annulé.\nALZ1;x;i=e2" && restants.map((e) => e.id).join() === "e1", JSON.stringify([appels, restants]));
    forum.ajouter = () => Promise.reject({status : 0});
    await new CC([autre], forum).annulations();
    verifier("annulation en échec réseau : gardée pour un nouvel essai", JSON.parse(w.localStorage.getItem(CC.CLE_ENVOYES)).map((e) => e.id).join() === "e1");
    // plusieurs annulations : arrêt au premier refus, toutes gardées
    w.localStorage.setItem(CC.CLE_ENVOYES, JSON.stringify([envoye, {...envoye, id : "e3", n : 8}, {...envoye, id : "e4", n : 9}]));
    let essais = 0;
    forum.ajouter = () => { essais++; return Promise.reject(new Error("refus")); };
    await new CC([autre], forum).annulations();
    verifier("annulations : arrêt au premier refus, toutes gardées", essais === 1 && JSON.parse(w.localStorage.getItem(CC.CLE_ENVOYES)).map((e) => e.id).sort().join() === "e1,e3,e4", essais);
    w.localStorage.setItem(CC.CLE_ENVOYES, JSON.stringify([envoye]));
    forum.ajouter = ajouter;
    // clic sur « Annuler » d'un convoi compté
    const dom2 = new JSDOM(`<div id="centre"><strong>- Vous allez livrer 400 000 <img> et 10 000 <img> à <a href="Membre.php?Pseudo=Bob">Bob</a> dans 3H</strong> - <a href="#">Annuler</a><br/></div>`);
    w.$("#centre").prepend(dom2.window.document.getElementById("centre").innerHTML);
    const lus = P.lireConvois();
    w.localStorage.setItem(CC.CLE_ENVOYES, JSON.stringify([{...envoye, fin : lus.find((l) => l.nourriture === 400000).fin.valueOf()}]));
    new CC(lus, forum)._surveillerAnnulation();
    w.$("#centre > a").filter((i, a) => w.$(a).text() === "Annuler").first().on("click", (e) => e.preventDefault()).click();
    verifier("clic sur Annuler : convoi marqué annulé", JSON.parse(w.localStorage.getItem(CC.CLE_ENVOYES))[0].annule === true);
    // pseudo qui contient « dans » : la durée est lue après le pseudo
    const dom3 = new JSDOM(`<div id="centre"><strong>- Vous allez livrer 1 000 <img> et 2 000 <img> à <a href="Membre.php?Pseudo=Le-dans-eur">Le-dans-eur</a> dans 3H 10m 0s</strong> - <a href="#">Annuler</a><br/></div>`);
    w.$("#centre").prepend(dom3.window.document.getElementById("centre").innerHTML);
    const danseur = P.lireConvois().find((l) => l.joueur === "Le-dans-eur");
    verifier("pseudo contenant « dans » : quantités et durée lues correctement",
        danseur && danseur.nourriture === 1000 && danseur.materiaux === 2000 && danseur.secondes === 3 * 3600 + 600 && danseur.envoi, JSON.stringify(danseur && {n : danseur.nourriture, m : danseur.materiaux, s : danseur.secondes}));

    // rappel dans la colonne de gauche
    const zone = w.$("<div></div>").appendTo("body");
    w.localStorage.setItem(CC.CLE_RESUME, JSON.stringify({date : Date.now(), autres : 2, miennes : 1}));
    await CC.afficherRappel(zone);
    verifier("rappel : nombre de demandes, lien vers le commerce", zone.text().trim() === "Convois : 2 demande(s) à livrer, 1 à vous" && zone.find("[data-o-href='commerce.php']").length === 1, zone.text());
    w.localStorage.setItem(CC.CLE_RESUME, JSON.stringify({date : Date.now(), autres : 0, miennes : 0}));
    await CC.afficherRappel(zone);
    verifier("rappel : rien sans demande", zone.html() === "");
    // résumé périmé, hors de la page commerce : relecture du forum
    dom.reconfigure({url : "https://s4.fourmizzz.fr/Reine.php"});
    let lectures = 0;
    w.ForumConvois.prototype.demandes = () => { lectures++; return Promise.resolve([demande("801", "Bob", 10, 0), livree]); };
    w.ForumConvois.prototype.ajouter = (d, msg) => { appels.push("msg:" + d.sujet); return Promise.resolve(); };
    w.ForumConvois.prototype.renommerClose = () => Promise.resolve();
    livree.close = false;
    w.localStorage.setItem(CC.CLE_RESUME, JSON.stringify({date : Date.now() - 2 * CC.DUREE_RESUME, autres : 5, miennes : 0}));
    appels.length = 0;
    await CC.afficherRappel(zone);
    verifier("résumé périmé : forum relu, demande livrée non close (rien d'écrit), rappel à jour", lectures === 1 && !appels.length && zone.text().trim() === "Convois : 1 demande(s) à livrer, 1 à vous", zone.text() + JSON.stringify(appels));
    await CC.afficherRappel(zone);
    verifier("résumé frais : pas de nouvelle lecture", lectures === 1);
    w.ForumConvois.prototype.demandes = () => Promise.resolve(null);
    w.localStorage.setItem(CC.CLE_RESUME, JSON.stringify({date : 0, autres : 5, miennes : 0}));
    await CC.afficherRappel(zone);
    verifier("section absente : pas de rappel", zone.html() === "" && JSON.parse(w.localStorage.getItem(CC.CLE_RESUME)).absente === true);
    dom.reconfigure({url : "https://s4.fourmizzz.fr/commerce.php"});
    w.localStorage.setItem(CC.CLE_RESUME, JSON.stringify({date : 0, autres : 3, miennes : 0}));
    lectures = 0;
    w.ForumConvois.prototype.demandes = () => { lectures++; return Promise.resolve([]); };
    await CC.afficherRappel(zone);
    verifier("page commerce : le rappel ne relit pas le forum (la page le fait)", lectures === 0 && /3 demande/.test(zone.text()));

    console.log(`\n${ok} OK, ${ko} KO`);
})().catch((e) => { console.log("ERREUR", e); console.log(`\n${ok} OK, ${ko + 1} KO`); });

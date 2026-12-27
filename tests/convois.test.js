// Tests : demandes de convois (DemandeConvoi, ForumConvois) sur les vraies réponses du forum d'alliance
// gardées dans scratchpad/forum, et sur des sujets simulés (rendu du forum : <br />, &#039;, crayon « Modifier »).
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || require("path").join(__dirname, "..")), FORUM = path.join(__dirname, "donnees", "forum");
if(!require("fs").existsSync(FORUM)){ console.log("SAUTÉ : données réelles absentes (" + FORUM + ")"); process.exit(0); }
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };

const dom = new JSDOM("<!DOCTYPE html><body><div id='alliance'></div></body>", {runScripts : "outside-only", url : "https://s4.fourmizzz.fr/alliance.php?forum_menu"});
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
for(const f of ["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Jeu.js", "js/service/RequeteJeu.js", "js/service/ForumAlliance.js", "js/modele/DemandeConvoi.js", "js/service/ForumConvois.js"]){
    let src = fs.readFileSync(path.join(repo, f), "utf8");
    src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
    vm.runInContext(src, ctx, {filename : f});
}
w.monProfil = {pseudo : "Fourmilion"};
const {DemandeConvoi : D, ForumConvois : F, ForumAlliance : FA, Dom : U} = w;
const xml = (html, cible = "alliance") => `<?xml version="1.0" encoding="utf-8" ?><xjx><cmd n="as" t="xiti" p="innerHTML"><![CDATA[]]></cmd><cmd n="as" t="${cible}" p="innerHTML"><![CDATA[${html}]]></cmd></xjx>`;
const docXml = (texte) => new w.DOMParser().parseFromString(texte, "text/xml");

// ---- 1. Vraies réponses du forum ----
const dump = JSON.parse(fs.readFileSync(path.join(FORUM, "forum_allianzzz.json"), "utf8"));
const sections = F.lireSections(U.parseHtml(dump.page));
verifier("page du forum : 23 sections lues, dont Convois (673)", sections.length === 23 && sections.some((s) => s.id === "673" && s.nom === "Convois"), JSON.stringify(sections.slice(0, 3)));
verifier("pas encore de section « Convois Allianzzz »", F.idSection(sections) === null);
verifier("deux sections du même nom : la plus ancienne", F.idSection([{id : "900", nom : "Convois Allianzzz"}, {id : "12", nom : "Convois Allianzzz"}, {id : "5", nom : "Convois"}]) === "12");
// forum de s4 (déc. 2026) : section d'une version précédente (« Alianzzz ») avec les demandes, et section vide créée ensuite
verifier("ancien nom « Convois Alianzzz » reconnu : la plus ancienne section, celle des demandes", F.idSection([{id : "52473", nom : "Général"}, {id : "52474", nom : "Convois Alianzzz"}, {id : "52477", nom : "Convois Allianzzz"}]) === "52474");
verifier("ancien nom seul : reconnu", F.idSection([{id : "52474", nom : "Convois Alianzzz"}]) === "52474" && F.estSection("Convois Alianzzz") && !F.estSection("Convois"));
const brut673 = dump.sections.find((s) => s.id === "673").brut;
const liste = F.lireListe(FA.contenuReponse(docXml(brut673)));
verifier("section Convois : 7 sujets", liste.length === 7, liste.length);
verifier("sujet lu : id, titre, auteur, réponses, date du dernier message (sans le pseudo de son auteur)", liste[0].id === "9927" && liste[0].titre === "Demande de nouriture" && liste[0].auteur === "Myrmidon42" && liste[0].reponses === 42 && /^17 d.c\. . 21h06$/.test(liste[0].dernier), JSON.stringify(liste[0]));
verifier("sections aussi lues dans une réponse de section", F.lireSections(FA.contenuReponse(docXml(brut673))).length === 23);
const s9927 = F.lireSujet(FA.contenuReponse(docXml(fs.readFileSync(path.join(FORUM, "sujet_9927.html"), "utf8"))), "9927");
verifier("sujet de 42 réponses : 43 messages en une réponse", s9927.messages.length === 43 && s9927.titre === "Demande de nouriture" && !s9927.ferme, s9927.messages.length);
verifier("premier message : id du sujet et auteur", s9927.messages[0].id === "9927" && s9927.messages[0].auteur === "Myrmidon42");
const moi = s9927.messages.find((m) => m.id === "178642");
verifier("message du joueur : crayon « Modifier » retiré", moi && moi.texte === "38 900 si possible... Merci :-)", moi && JSON.stringify(moi.texte));
verifier("retours à la ligne gardés", s9927.messages.find((m) => m.id === "178663").texte.includes("\nRetour le 18 déc. à 04h39"));
verifier("sujet manuel : pas une demande d'Allianzzz", D.depuisSujet(s9927) === null);
const s712 = F.lireSujet(FA.contenuReponse(docXml(dump.sujets[0].brut)), "712");
verifier("sujet fermé reconnu", s712.ferme === true && s712.messages.length === 4);

// refus d'accès : seul le texte du jeu compte, pas un titre de sujet ou un message écrit par un joueur
const REFUS = "Vous n'avez pas accès à ce forum.";
const piege = brut673.replace(/(<a [^>]*class=["']?topic_forum[^>]*>)([^<]*)/, `$1${REFUS}`);
verifier("titre de sujet contenant la phrase de refus : section lue quand même", piege !== brut673 && !FA.accesRefuse(FA.contenuReponse(docXml(piege))) && F.lireListe(FA.contenuReponse(docXml(piege))).some((s) => s.titre === REFUS));
verifier("vraie réponse de refus reconnue", FA.accesRefuse(U.parseHtml(`<div class="simulateur">${REFUS}</div>`)) && FA.accesRefuse(`<p>${REFUS}</p>`));
verifier("message de joueur contenant la phrase : pas un refus", !FA.accesRefuse(U.parseHtml(`<div class="messageForum"><div id="editMessage5">${REFUS}</div></div>`)));
verifier("écriture : réponse avec un message contenant la phrase acceptée", (() => { try { FA.verifierEcriture(docXml(xml(`<div class="auteurForum">x</div><div class="messageForum"><div id="editMessage9">${REFUS}</div></div>`))); return true; } catch(e){ return false; } })());

// ---- 2. Messages, titre, lignes pour l'extension ----
verifier("titre", D.titre("Fourmilion", 400000, 2000000) === "[Ouverte] Fourmilion : 400k pommes, 2M bois" && D.titre("Fourmilion", 0, 1500, true) === "[Close] Fourmilion : 1,5k bois", D.titre("Fourmilion", 0, 1500, true));
const mDem = D.messageDemande({nourriture : 400000, materiaux : 0, echeance : "2026-12-20", commentaire : "Pour la ponte ALZ1;f"});
verifier("message de demande lisible", mDem.startsWith("Demande de convoi : 400 000 pommes, pour le 20/12/2026.\nPour la ponte f\n"), JSON.stringify(mDem));
verifier("ligne de la demande", JSON.stringify(D.lireLigne(mDem)) === JSON.stringify({type : "d", champs : {n : "400000", m : "0", e : "2026-12-20"}}), JSON.stringify(D.lireLigne(mDem)));
verifier("sans ligne : null", D.lireLigne("Merci !") === null);

// ---- 3. Relecture d'un sujet simulé (rendu du forum) ----
let idMsg = 1000;
const rendre = (auteur, texte, premier = false) => {
    const id = premier ? "editTopic500" : "editMessage" + (++idMsg);
    const crayon = auteur === "Fourmilion" ? `<span style="float:right"><a href="#" onclick="xajax_editMessage(${idMsg}); return false;"> <img src="images/crayon.gif" alt="Modifier"></a></span> ` : "";
    return `<div class="auteurForum"><a href="Membre.php?Pseudo=${auteur}">${auteur}</a><br/><span> 17 déc. à 21h06</span></div><div class="messageForum contenuJoueur"><div id="${id}" >${crayon}${texte.replace(/'/g, "&#039;").replace(/\n/g, "<br />\n")}</div></div><hr/>`;
};
const maintenant = Date.UTC(2026, 11, 18, 12, 0, 0);
const arrive = maintenant - 3600e3, enRoute = maintenant + 7200e3;
const html = `<h2>${D.titre("Fourmilion", 400000, 100000)}</h2>`
    + rendre("Fourmilion", D.messageDemande({nourriture : 400000, materiaux : 100000, echeance : "2026-12-20", commentaire : "C'est pour la ponte"}), true)
    + rendre("brindille", D.messageConvoi({id : "a1", nourriture : 150000, materiaux : 0, arrivee : arrive}))
    + rendre("brindille", D.messageConvoi({id : "a1", nourriture : 150000, materiaux : 0, arrivee : arrive}))          // doublon ignoré
    + rendre("pucerone", D.messageConvoi({id : "b2", nourriture : 100000, materiaux : 50000, arrivee : enRoute}))
    + rendre("Fourmilion", D.messageConvoi({id : "z9", nourriture : 999, materiaux : 0, arrivee : arrive}))         // le demandeur ne se livre pas
    + rendre("pucerone", D.messageConvoi({id : "c3", nourriture : 5000, materiaux : 0, arrivee : enRoute}))
    + rendre("pucerone", D.messageAnnulation("c3"))
    + rendre("brindille", D.messageAnnulation("b2"))                                                                  // pas son convoi : ignoré
    + rendre("brindille", "Demande modifiée.\nALZ1;m;n=1;m=1")                                                       // modification : n'existe plus, ignorée
    + rendre("Myrmidon42", "Bien reçu ? ;-)");
const sujet = F.lireSujet(U.parseHtml(html), "500"), dem = D.depuisSujet(sujet);
verifier("demande relue : demandeur, quantités, échéance, commentaire", dem && dem.demandeur === "Fourmilion" && dem.nourriture === 400000 && dem.materiaux === 100000 && dem.echeance === "2026-12-20" && dem.commentaire === "C'est pour la ponte" && dem.sujet === "500", JSON.stringify(dem));
verifier("convois : doublon, auto-livraison et annulation écartés", dem.convois.map((c) => c.id + ":" + c.expediteur).join() === "a1:brindille,b2:pucerone", dem.convois.map((c) => c.id).join());
const b = dem.bilan(maintenant);
verifier("bilan : livré, en route, reste", JSON.stringify(b) === JSON.stringify({livre : {n : 150000, m : 0}, route : {n : 100000, m : 50000}, reste : {n : 150000, m : 50000}}), JSON.stringify(b));
verifier("arrivée relue à la seconde", dem.convois[1].arrivee === enRoute);
verifier("pas complète, pas en retard avant l'échéance", !dem.estComplete(maintenant) && !dem.estEnRetard(maintenant));
verifier("en retard après l'échéance", dem.estEnRetard(Date.UTC(2026, 11, 21, 12)));
// modification d'une demande : retirée (aucun écran ne l'écrivait), une ligne « m » est ignorée
const html2 = html + rendre("Fourmilion", "Demande modifiée.\nALZ1;m;n=250000;m=50000");
const dem2 = D.depuisSujet(F.lireSujet(U.parseHtml(html2), "500"));
verifier("modification : n'existe plus, ligne ignorée", D.messageModification === undefined && dem2.nourriture === 400000 && dem2.materiaux === 100000 && dem2.echeance === "2026-12-20");
verifier("pas complète tant que tout n'est pas envoyé", !dem2.estComplete(maintenant) && !dem2.estComplete(enRoute + 1));
const dem3 = D.depuisSujet(F.lireSujet(U.parseHtml(html2 + rendre("Fourmilion", D.messageCloture(250000, 50000))), "500"));
verifier("clôture du demandeur", dem3.close === true);
verifier("clôture d'un autre : ignorée", D.depuisSujet(F.lireSujet(U.parseHtml(html2 + rendre("brindille", D.messageCloture(1, 1))), "500")).close === false);
verifier("sujet fermé : demande close", D.depuisSujet({...sujet, ferme : true}).close === true);
// faux convois écrits à la main par un autre membre
const faux = (texte) => D.depuisSujet(F.lireSujet(U.parseHtml(html + rendre("Myrmidon42", texte)), "500"));
const enAvant = faux("Convoi envoyé.\nALZ1;c;i=zz;n=999999999;m=999999999;a=0");
verifier("faux convoi arrivé en 1970 (a=0) : ignoré", enAvant.convois.length === 2 && !enAvant.estComplete(maintenant), enAvant.convois.map((c) => c.id).join());
const enorme = faux(`Convoi envoyé.\nALZ1;c;i=zz;n=999999999;m=999999999;a=${Math.round(enRoute / 1000)}`), bz = enorme.bilan(maintenant);
verifier("convoi démesuré : compté pour le reste de la demande seulement", enorme.convois.find((c) => c.id === "zz").nourriture === 150000 && enorme.convois.find((c) => c.id === "zz").materiaux === 50000 && bz.route.n + bz.livre.n === 400000 && bz.route.m + bz.livre.m === 100000, JSON.stringify(bz));
const en2100 = faux("Convoi envoyé.\nALZ1;c;i=zz;n=999999999;m=999999999;a=4102444800");
verifier("faux convoi arrivant en 2100 : ignoré, la demande reste à livrer", !en2100.convois.some((c) => c.id === "zz") && (en2100.bilan(maintenant).reste.n > 0 || en2100.bilan(maintenant).reste.m > 0));
const sansArrivee = faux("Convoi envoyé.\nALZ1;c;i=zz;n=1000;m=0");
verifier("convoi sans arrivée : ignoré", !sansArrivee.convois.some((c) => c.id === "zz"));
// cadenas : celui du jeu en fin de sujet, pas une image dans un message
const cadenasMessage = F.lireSujet(U.parseHtml(html.replace("Bien reçu ? ;-)", `Fermé ? <img src="images/icone/lock.png"/>`)), "500");
verifier("image de cadenas dans un message : sujet pas fermé", cadenasMessage.ferme === false && /Fermé \?/.test(cadenasMessage.messages.at(-1).texte));
verifier("cadenas du jeu en fin de sujet : sujet fermé", F.lireSujet(U.parseHtml(html + `<br /><img src="images/icone/lock.png" /> <strong>Sujet Fermé</strong>`), "500").ferme === true);

// ---- 4. Encodage des envois (formulaire POST puis requête xajax décodée par le jeu) ----
const envois = [];
w.$.ajax = (o) => { envois.push(o); return Promise.resolve(docXml(xml(""))); };
const client = new FA();
const texte = "Convoi : 40 000 pommes & 0 bois\nC'est 100% + ça ; a=b é 😜";
const decoder = (o) => {
    const corps = new URLSearchParams(new URLSearchParams(o.data).toString()).get("xajaxargs[]");
    return new URLSearchParams(/<q>([\s\S]*)<\/q>/.exec(corps)[1]);
};

// ---- 5. ForumConvois : section, lecture avec cache, création par un administrateur ----
(async () => {
    FA.PAUSE_ECRITURE = 0;
    await client.envoyerMessage("500", texte);
    await client.creerSujet("[Ouverte] A & B : 1+1", texte, "900");
    verifier("message encodé : &, +, %, =, ;, accents, emoji et retours à la ligne intacts", decoder(envois[0]).get("message") === texte && decoder(envois[0]).get("topic") === "500");
    verifier("titre encodé", decoder(envois[1]).get("sujet") === "[Ouverte] A & B : 1+1" && decoder(envois[1]).get("message") === texte && decoder(envois[1]).get("cat") === "900");

    // ---- 4 bis. Écritures : réponse vérifiée, une à la fois, 2 secondes entre deux ----
    const echoue = async (promesse) => { try{ await promesse; return null; }catch(e){ return e.message; } };
    w.$.ajax = () => Promise.resolve("<!DOCTYPE html><html><body><div class='boite_connexion_titre'>Connexion</div></body></html>");
    verifier("écriture : page de connexion (session expirée) = refus", /session expirée/.test(await echoue(client.envoyerMessage("500", "x")) || ""));
    w.$.ajax = () => Promise.resolve(`<?xml version="1.0" encoding="utf-8" ?><xjx><cmd n="al"><![CDATA[Vous postez trop vite]]></cmd></xjx>`);
    verifier("écriture : alerte du forum = refus, avec son texte", /trop vite/.test(await echoue(client.envoyerMessage("500", "x")) || ""));
    w.$.ajax = () => Promise.resolve(docXml(xml("Vous n'avez pas accès à ce forum.")));
    verifier("écriture : accès refusé = refus", /accès refusé/.test(await echoue(client.creerSujet("t", "x", "1")) || ""));
    w.$.ajax = () => Promise.reject({status : 0});
    verifier("écriture : erreur réseau transmise", (await echoue(client.envoyerMessage("500", "x"))) !== null);
    w.$.ajax = () => Promise.resolve(docXml(xml("")));
    verifier("écriture : réponse xajax normale acceptée (texte ou document)", (await echoue(client.envoyerMessage("500", "x"))) === null && (await echoue(Promise.resolve().then(() => FA.verifierEcriture(xml(""))))) === null);
    FA.PAUSE_ECRITURE = 60;
    const instants = [];
    w.$.ajax = () => { instants.push(Date.now()); return Promise.resolve(docXml(xml(""))); };
    await Promise.all([client.envoyerMessage("1", "a"), client.envoyerMessage("2", "b"), client.modifierSujet("t", "c", "3")]);
    verifier("écritures simultanées : l'une après l'autre, espacées de la pause", instants.length === 3 && instants[1] - instants[0] >= 55 && instants[2] - instants[1] >= 55, JSON.stringify(instants.map((t) => t - instants[0])));
    FA.PAUSE_ECRITURE = 0;

    // ---- 4 ter. ForumConvois.ajouter : message relu dans le sujet ----
    const ligneConvoi = D.messageConvoi({id : "k7", nourriture : 1000, materiaux : 0, arrivee : enRoute});
    let sujetRelu = rendre("Fourmilion", D.messageDemande({nourriture : 5000, materiaux : 0}), true);
    const fauxEcriture = {envoyerMessage : () => Promise.resolve(), consulterSujet : () => Promise.resolve(docXml(xml(sujetRelu, "forum")))};
    verifier("message posté mais absent du sujet : erreur", /n'a pas été enregistré/.test(await echoue(new F(fauxEcriture).ajouter({sujet : "500"}, ligneConvoi)) || ""));
    sujetRelu += rendre("brindille", ligneConvoi);
    verifier("même ligne postée par un autre joueur : ne compte pas", /n'a pas été enregistré/.test(await echoue(new F(fauxEcriture).ajouter({sujet : "500"}, ligneConvoi)) || ""));
    sujetRelu += rendre("Fourmilion", ligneConvoi);
    verifier("message retrouvé dans le sujet : réussite", (await echoue(new F(fauxEcriture).ajouter({sujet : "500"}, ligneConvoi))) === null);

    const sectionsHtml = `<div id="cat_forum"><span class="forum673 categorie_forum">Convois</span> <span class="forum950 categorie_forum">Convois Allianzzz</span></div>`;
    const listeHtml = (reponses, dernier) => sectionsHtml.replace("forum950 categorie_forum", "forum950 ligne_paire") + `<form id="form_cat"><table>
        <tr><td rowspan=2></td><td><a class="topic_forum" href="#" onclick="xajax_callGetTopic(500); return false;">${D.titre("Fourmilion", 400000, 100000)}</a></td><td rowspan=2><div align="right"><a href="Membre.php?Pseudo=x">x</a> <br>${dernier}</div></td></tr>
        <tr><td><div>par <a href="Membre.php?Pseudo=Fourmilion">Fourmilion</a> | <strong>${reponses}</strong> réponses</div></td></tr>
        <tr><td rowspan=2></td><td><a class="topic_forum" href="#" onclick="xajax_callGetTopic(501); return false;">[Close] brindille : 1k bois</a></td><td rowspan=2><div align="right">18 déc.</div></td></tr>
        <tr><td><div>par <a href="Membre.php?Pseudo=brindille">brindille</a> | <strong>3</strong> réponses</div></td></tr>
        <tr><td rowspan=2></td><td><a class="topic_forum" href="#" onclick="xajax_callGetTopic(502); return false;">Question sur les convois</a></td><td rowspan=2><div align="right">18 déc.</div></td></tr>
        <tr><td><div>par <a href="Membre.php?Pseudo=pucerone">pucerone</a> | <strong>1</strong> réponse</div></td></tr></table></form>`;
    let reponses = 9, appels = [], pageForum = `<html><body><div id="alliance">${sectionsHtml}</div></body></html>`;
    const faux = {
        consulterSection : (id) => { appels.push("S" + id); return Promise.resolve(docXml(xml(id === "950" ? listeHtml(reponses, "18 déc. à 10h00") : sectionsHtml))); },
        consulterSujet : (id) => { appels.push("T" + id); return Promise.resolve(docXml(xml(html, "forum"))); },
        creerSection : (nom) => { appels.push("C" + nom); return Promise.resolve(docXml(xml(`<div id="cat_forum"><span class="forum960 categorie_forum">${nom}</span></div>`))); }
    };
    w.$.ajax = (o) => { appels.push("GET"); return Promise.resolve(pageForum); };
    w.localStorage.clear();
    F.DUREE_CACHE_LISTE = 0;
    const fc = new F(faux);
    let demandes = await fc.demandes();
    verifier("section trouvée dans la page du forum puis retenue", w.localStorage.getItem(F.CLE_SECTION) === "950" && appels[0] === "GET", appels.join());
    verifier("seule la demande ouverte est relue", appels.filter((a) => a[0] === "T").join() === "T500" && demandes.length === 1 && demandes[0].demandeur === "Fourmilion", appels.join());
    appels = [];
    demandes = await fc.demandes();
    verifier("deuxième lecture : sujet inchangé non relu, section retenue", appels.join() === "S950" && demandes.length === 1, appels.join());
    reponses = 10; appels = [];
    await fc.demandes();
    verifier("sujet changé (nouvelle réponse) : relu", appels.join() === "S950,T500", appels.join());
    // sujet gardé depuis plus d'une heure (message modifié sans nouvelle réponse) : relu
    const vieux = JSON.parse(w.localStorage.getItem(F.CLE_CACHE));
    for(const id in vieux) vieux[id].lu -= F.DUREE_CACHE + 1000;
    w.localStorage.setItem(F.CLE_CACHE, JSON.stringify(vieux)); appels = [];
    await fc.demandes();
    verifier("sujet gardé depuis plus d'une heure : relu même sans nouvelle réponse", appels.join() === "S950,T500", appels.join());
    appels = [];
    await fc.demandes();
    verifier("puis gardé de nouveau", appels.join() === "S950", appels.join());
    // id retenu revérifié une fois par session : une section plus ancienne retrouvée remplace la récente
    w.sessionStorage.removeItem(F.CLE_VERIFIEE); w.localStorage.setItem(F.CLE_SECTION, "960"); appels = [];
    demandes = await fc.demandes();
    verifier("nouvelle session : id retenu revérifié dans la liste des sections, la bonne retenue", appels.slice(0, 2).join() === "GET,S950" && w.localStorage.getItem(F.CLE_SECTION) === "950" && demandes.length === 1, appels.join());
    appels = [];
    await fc.demandes();
    verifier("même session : pas de nouvelle vérification", appels[0] === "S950", appels.join());
    // section retenue disparue : nouvelle recherche
    w.localStorage.setItem(F.CLE_SECTION, "673"); appels = [];
    demandes = await fc.demandes();
    verifier("section retenue qui n'est pas la bonne : recherchée à nouveau", appels.slice(0, 3).join() === "S673,GET,S950" && w.localStorage.getItem(F.CLE_SECTION) === "950" && demandes.length === 1, appels.join());
    // page du forum sans la liste des sections (s4, déc. 2026 : le jeu la charge ensuite par callGetForum(), sans argument)
    const pageSansListe = pageForum;
    pageForum = "<html><body><div id='alliance'></div><script>callGetForum();</script></body></html>";
    w.sessionStorage.removeItem(F.CLE_VERIFIEE); w.localStorage.setItem(F.CLE_SECTION, "950"); appels = [];
    demandes = await fc.demandes();
    verifier("liste des sections absente de la page : demandée au forum sans argument", appels.slice(0, 3).join() === "GET,Sundefined,S950" && w.localStorage.getItem(F.CLE_SECTION) === "950" && demandes.length === 1, appels.join());
    // forum qui ne renvoie aucune section : l'id retenu n'est pas oublié
    const consulter = faux.consulterSection;
    faux.consulterSection = (id) => id === undefined ? (appels.push("S?"), Promise.resolve(docXml(xml("")))) : consulter(id);
    w.sessionStorage.removeItem(F.CLE_VERIFIEE); appels = [];
    demandes = await fc.demandes();
    verifier("aucune section lue : section retenue gardée et lue", w.localStorage.getItem(F.CLE_SECTION) === "950" && demandes.length === 1 && appels.includes("S950"), appels.join());
    faux.consulterSection = consulter;
    pageForum = pageSansListe;
    // aucune section
    pageForum = "<html><body><div id='alliance'><span class='forum673 categorie_forum'>Convois</span></div></body></html>";
    w.localStorage.clear(); appels = [];
    verifier("pas de section : null, aucune création par un simple lecteur", (await fc.demandes()) === null && !appels.some((a) => a[0] === "C"), appels.join());
    let erreur = null;
    try{ await fc.creerDemande(new D({nourriture : 1})); }catch(e){ erreur = e.message; }
    verifier("créer une demande sans section : message clair", /administrateur du forum/.test(erreur || ""), erreur);
    // préparation sur la page du forum
    w.$("#alliance").html(`<div id="cat_forum"><span class="forum673 categorie_forum">Convois</span></div>`);
    appels = [];
    verifier("membre sans droits : rien n'est créé", (await fc.preparer()) === null && !appels.length, appels.join());
    w.$("#alliance").append(`<img src="images/icone/outil.gif">`);
    w.toasts = [];
    const cree = await fc.preparer();
    verifier("administrateur : section créée (visible), retenue, prévenu", cree === "960" && appels.join() === "CConvois Allianzzz" && w.localStorage.getItem(F.CLE_SECTION) === "960" && w.toasts.length === 1, appels.join() + " " + cree);
    verifier("création non suivie d'un masquage", !appels.some((a) => /cache/.test(a)));
    faux.creerSection = (nom) => { appels.push("C" + nom); return Promise.reject(new Error("refus")); };
    w.localStorage.clear(); appels = [];
    const conso = console.warn; console.warn = () => {};
    await fc.preparer(); await fc.preparer();
    console.warn = conso;
    verifier("échec : pas de nouvel essai avant 24 h", appels.join() === "CConvois Allianzzz", appels.join());
    w.$("#cat_forum").append(`<span class="forum970 categorie_forum">Convois Allianzzz</span>`);
    appels = [];
    verifier("section déjà là : retenue sans création", (await fc.preparer()) === "970" && !appels.length && w.localStorage.getItem(F.CLE_SECTION) === "970");
    // écriture d'une demande
    const ecrits = [];
    // section 970 : ses sujets sont ceux écrits (titre, auteur Fourmilion), ou aucun si l'écriture n'est pas enregistrée
    let enregistrer = true;
    const listeEcrits = () => `<span class="forum970 ligne_paire">Convois Allianzzz</span><form id="form_cat"><table>` + ecrits.filter((e) => e.garde).map((e, i) => `
        <tr><td rowspan=2></td><td><a class="topic_forum" href="#" onclick="xajax_callGetTopic(${600 + i}); return false;">${e.titre}</a></td><td rowspan=2><div>18 déc.</div></td></tr>
        <tr><td><div>par <a href="Membre.php?Pseudo=Fourmilion">Fourmilion</a> | <strong>0</strong> réponse</div></td></tr>`).join("") + `</table></form>`;
    const fc2 = new F({
        creerSujet : (titre, message, id) => { ecrits.push({titre, message, id, garde : enregistrer}); return Promise.resolve(); },
        consulterSection : () => Promise.resolve(docXml(xml(listeEcrits())))
    });
    await fc2.creerDemande(new D({nourriture : 400000, echeance : "2026-12-20"}));
    verifier("demande écrite : titre, message, section", ecrits.length === 1 && ecrits[0].titre === "[Ouverte] Fourmilion : 400k pommes" && ecrits[0].id === "970" && D.lireLigne(ecrits[0].message).type === "d", JSON.stringify(ecrits));
    enregistrer = false;
    const avantDoublon = ecrits.length, refusDoublon = await fc2.creerDemande(new D({nourriture : 400000})).then(() => null, (e) => e);
    verifier("demande identique déjà ouverte : refusée sans rien écrire (code doublon)", refusDoublon && refusDoublon.code === "doublon" && ecrits.length === avantDoublon);
    verifier("deuxième demande identique non retrouvée dans la section : erreur (la première ne compte pas)", /n'a pas été publiée/.test(await echoue(fc2.creerDemande(new D({nourriture : 400000}), {doublon : true})) || ""));
    enregistrer = true;
    verifier("deuxième demande identique retrouvée : réussite", (await echoue(fc2.creerDemande(new D({nourriture : 400000}), {doublon : true}))) === null);
    // envoi parti, relecture impossible : erreur « incertain », pas « non publiée »
    const fc3 = new F({creerSujet : () => Promise.resolve(), consulterSection : (() => { let n = 0; return () => ++n === 1 ? Promise.resolve(docXml(xml(listeEcrits()))) : Promise.reject(new Error("réseau")); })()});
    const incertain = await fc3.creerDemande(new D({nourriture : 1})).then(() => null, (e) => e);
    verifier("relecture impossible après l'envoi : erreur « incertain »", incertain && incertain.code === "incertain" && /rechargez la page/.test(incertain.message), incertain && incertain.message);

    // ---- 4 quater. réponses inattendues du forum (session expirée) ----
    w.$.ajax = () => Promise.resolve("<html><body><form action='connexion.php'><input name='pseudo'></form></body></html>");
    const lecture = await echoue(new FA().consulterSection("950")), lectureSujet = await echoue(new FA().consulterSujet("500"));
    verifier("page de connexion au lieu du forum : la lecture échoue (pas une section ou un sujet vides)", /session expirée/.test(lecture || "") && /session expirée/.test(lectureSujet || ""), lecture);
    // sujet lu sans aucun message : pas gardé en mémoire, relu la fois suivante
    w.localStorage.clear(); w.sessionStorage.clear(); w.localStorage.setItem(F.CLE_SECTION, "950"); w.sessionStorage.setItem(F.CLE_VERIFIEE, "1");
    appels = [];
    const fcVide = new F({...faux, consulterSujet : (id) => { appels.push("T" + id); return Promise.resolve(docXml(xml("", "forum"))); }});
    await fcVide.demandes(); await fcVide.demandes();
    verifier("sujet lu sans message : relu à la lecture suivante, la demande ne disparaît pas pour de bon", appels.filter((a) => a === "T500").length === 2, appels.join());
    // section retenue renommée depuis (« Archives ») : la demande n'y est pas publiée
    const ecritsAilleurs = [];
    w.localStorage.setItem(F.CLE_SECTION, "980"); w.sessionStorage.setItem(F.CLE_VERIFIEE, "1");
    w.$.ajax = () => Promise.resolve(pageForum);
    const fcRenomme = new F({...faux,
        consulterSection : (id) => id === "980" ? Promise.resolve(docXml(xml(`<span class="forum980 ligne_paire">Archives</span><form id="form_cat"><table></table></form>`))) : faux.consulterSection(id),
        creerSujet : (titre, message, id) => { ecritsAilleurs.push(id); return Promise.resolve(); }});
    await echoue(fcRenomme.creerDemande(new D({nourriture : 1000})));
    verifier("section retenue renommée : rien n'y est publié, la vraie section est cherchée", !ecritsAilleurs.includes("980") && ecritsAilleurs.every((id) => id === "950"), ecritsAilleurs.join());

    console.log(`${ok} OK, ${ko} KO`);
})().catch((e) => { console.log("ERREUR", e); console.log(`${ok} OK, ${ko + 1} KO`); });

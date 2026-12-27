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
for(const f of ["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Jeu.js", "js/service/RequeteJeu.js", "js/service/ForumAlliance.js", "js/modele/DemandeConvoi.js", "js/service/ForumConvois.js", "js/service/Chaine.js"]){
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
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
    // ---- sujet mensuel d'un joueur, sur un forum simulé (section 970) ----
    const sujets = [], echappe = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;"), moiAvant = w.monProfil.pseudo;
    let numero = 9000, numSujet = 600, perdre = false, pannes = {}, ecritures = [], lus = [], dateMsg = "aujourd'hui à 10h00";
    const message = (texte) => ({id : ++numero, auteur : w.monProfil.pseudo, texte, date : dateMsg}),
        reponse = (h, cible) => Promise.resolve(docXml(xml(h, cible))),
        simule = {
            creerSujet : (titre, texte, id) => { ecritures.push("creer"); if(!perdre) sujets.push({id : String(++numSujet), section : id, titre, auteur : w.monProfil.pseudo, messages : [{...message(texte), id : numSujet, premier : true}]}); return Promise.resolve(); },
            envoyerMessage : (id, texte) => { ecritures.push("msg" + id); if(!perdre) sujets.find((x) => x.id === id).messages.push(message(texte)); return Promise.resolve(); },
            modifierSujet : (titre, texte, id) => { ecritures.push("titre:" + titre); const x = sujets.find((y) => y.id === id); x.titre = titre; x.messages[0].texte = texte; return Promise.resolve(); },
            consulterSection : () => reponse('<span class="forum970 ligne_paire">Convois Allianzzz</span><form id="form_cat"><table>' + sujets.map((x) => '<tr><td rowspan=2></td><td><a class="topic_forum" href="#" onclick="xajax_callGetTopic(' + x.id + '); return false;">' + echappe(x.titre)
                + '</a></td><td rowspan=2><div>' + x.messages[x.messages.length - 1].date + '</div></td></tr><tr><td><div>par <a href="Membre.php?Pseudo=x">' + x.auteur + '</a> | <strong>' + (x.messages.length - 1) + '</strong> réponse</div></td></tr>').join("") + '</table></form>'),
            consulterSujet : (id) => { lus.push(id); if(pannes.sujet) return Promise.reject(new Error("réseau")); const x = sujets.find((y) => y.id === id);
                return reponse('<h2>' + echappe(x.titre) + '</h2>' + x.messages.map((m) => '<div class="auteurForum"><a href="Membre.php?Pseudo=x">' + m.auteur + '</a><br/><span> ' + m.date + '</span></div><div class="messageForum contenuJoueur"><div id="' + (m.premier ? "editTopic" : "editMessage") + m.id + '">' + echappe(m.texte).replace(/\n/g, "<br />") + '</div></div><hr/>').join(""), "forum"); }
        };
    const mois = F.moisSujet(), nouveau = () => new F(simule), part = (materiaux) => new D({materiaux, part : true, commentaire : "Part du jour (chaîne)"});
    await nouveau().creerDemande(part(3000000));
    verifier("première demande du mois : sujet du joueur créé, demande ajoutée en message", sujets.length === 1 && sujets[0].titre === "Convois de " + moiAvant + " (" + mois + ") : ouverte" && sujets[0].section === "970"
        && !D.lireLigne(sujets[0].messages[0].texte) && D.lireLigne(sujets[0].messages[1].texte).type === "d", JSON.stringify(sujets));
    let fj = nouveau(), dj = await fj.demandes();
    const id1 = "601#" + sujets[0].messages[1].id;
    verifier("relue : une demande de part, id sujet#message", dj.length === 1 && dj[0].sujet === id1 && dj[0].part && dj[0].materiaux === 3000000 && dj[0].demandeur === moiAvant && !dj[0].close && F.estAujourdhui(dj[0].date), JSON.stringify(dj));
    ecritures = [];
    const refus = await nouveau().creerDemande(part(3000000)).then(() => null, (e) => e);
    verifier("demande identique déjà ouverte : refusée sans rien écrire (code doublon)", refus && refus.code === "doublon" && !ecritures.length);
    await fj.actualiserTitres();
    verifier("titre mis à jour avec le reste, premier message inchangé", /: ouverte, reste 3M$/.test(sujets[0].titre) && /^Suivi des convois de/.test(sujets[0].messages[0].texte), sujets[0].titre);
    // un autre membre livre
    w.monProfil.pseudo = "brindille";
    await nouveau().ajouter(dj[0], D.messageConvoi({id : "b1", nourriture : 0, materiaux : 2000000, arrivee : Date.now() + 3600000}));
    ecritures = [];
    fj = nouveau(); dj = await fj.demandes(); await fj.actualiserTitres();
    verifier("convoi d'un autre membre compté ; il ne touche pas au titre du sujet", dj[0].bilan().reste.m === 1000000 && dj[0].convois[0].expediteur === "brindille" && !ecritures.length && fj.envoisAujourdhui.get("brindille") === 2000000, ecritures.join());
    w.monProfil.pseudo = moiAvant;
    fj = nouveau(); dj = await fj.demandes(); await fj.actualiserTitres();
    verifier("l'extension du joueur met le titre à jour", /: ouverte, reste 1M, en route 2M$/.test(sujets[0].titre), sujets[0].titre);
    // clôture, puis nouvelle demande identique dans le même sujet
    await fj.ajouter(dj[0], D.messageCloture(0, 2000000)); await fj.renommerClose(dj[0]);
    fj = nouveau(); dj = await fj.demandes(); await fj.actualiserTitres();
    verifier("close : plus de demande ouverte, part servie, titre « close, en route »", !dj.length && fj.servisAujourdhui.get(moiAvant.toLowerCase()) === 2000000 && fj.closesAujourdhui.length === 1 && /: close, en route 2M$/.test(sujets[0].titre), sujets[0].titre);
    await nouveau().creerDemande(part(3000000));
    fj = nouveau(); dj = await fj.demandes();
    verifier("deuxième demande du mois : même sujet, une seule ouverte", sujets.length === 1 && dj.length === 1 && dj[0].sujet !== id1 && dj[0].convois.length === 0);
    await fj.ajouter({sujet : id1}, D.messageEntrant({id : "e2", de : "pucerone", nourriture : 0, materiaux : 500000, arrivee : Date.now() + 7200000}));
    fj = nouveau(); dj = await fj.demandes();
    verifier("message d'une demande plus ancienne : rangé dans la bonne", dj[0].convois.length === 0 && fj.closesAujourdhui[0].convois.map((c) => c.expediteur).join() === "brindille,pucerone");
    // intrus
    w.monProfil.pseudo = "brindille";
    simule.envoyerMessage("601", D.messageDemande({nourriture : 0, materiaux : 9, part : true}));
    simule.envoyerMessage("601", D.messageCloture(0, 0));
    w.monProfil.pseudo = moiAvant;
    dj = await nouveau().demandes();
    verifier("demande ou clôture écrite par un autre dans le sujet : ignorée", dj.length === 1 && dj[0].materiaux === 3000000);
    // historique et cache
    const histo = await nouveau().historiqueChaine(7), apercu = F.extraireHistorique(JSON.parse(w.localStorage.getItem(F.CLE_CACHE)), 7);
    verifier("historique : les deux demandes du sujet et leurs convois, identique depuis le cache", histo.demandes.length === 2 && histo.convois.length === 2 && JSON.stringify(histo) === JSON.stringify(apercu), JSON.stringify(histo));
    dj = await nouveau().demandes(); await nouveau().ajouter(dj[0], D.messageCloture(0, 0));
    fj = nouveau(); await fj.demandes(); await fj.actualiserTitres();
    lus = []; await nouveau().demandes(); await nouveau().historiqueChaine(7);
    verifier("sujet inchangé : non relu", !lus.length, lus.join());
    // le lendemain, le forum écrit « hier » : ni relu, ni daté de travers
    const demain = Date.now() + 86400000;
    for(const m of sujets[0].messages) m.date = m.date.replace("aujourd'hui", "hier");
    lus = [];
    const lendemain = await nouveau().historiqueChaine(7, demain);
    verifier("le lendemain : sujet non relu, demandes restées à leur jour", !lus.length && lendemain.demandes.length === 2 && lendemain.demandes.every((d) => d.jour === histo.demandes[0].jour), lus.join() + JSON.stringify(lendemain.demandes));
    for(const m of sujets[0].messages) m.date = m.date.replace("hier", "aujourd'hui");
    // titre refusé par le forum : pas renvoyé à chaque passage
    const modifier = simule.modifierSujet; simule.modifierSujet = (t) => { ecritures.push("titre:" + t); return Promise.resolve(); };
    sujets[0].titre = F.titreJoueur(moiAvant, "ouverte"); ecritures = [];
    for(let i = 0; i < 3; i++){ fj = nouveau(); await fj.demandes(); await fj.actualiserTitres(Date.now() + 2 * 3600000 * (i === 2)); }
    verifier("titre sans effet : un essai par heure", ecritures.length <= 2, ecritures.join(" | "));
    simule.modifierSujet = modifier;
    // sujet d'une version précédente : toujours lu et complété, sans conversion
    simule.creerSujet(D.titre(moiAvant, 0, 700000), D.messageDemande({nourriture : 0, materiaux : 700000, part : true}), "970");
    dj = await nouveau().demandes();
    verifier("ancien sujet « [Ouverte] » : encore lu, avec son id", dj.some((d) => d.sujet === "602" && d.materiaux === 700000));
    const refusAncien = await nouveau().creerDemande(part(700000)).then(() => null, (e) => e);
    verifier("même demande ouverte dans un ancien sujet : refusée (doublon)", refusAncien && refusAncien.code === "doublon");
    await nouveau().ajouter({sujet : "602"}, D.messageCloture(0, 0));
    verifier("ancien sujet : message sans renvoi, comme avant", /ALZ1;f$/.test(sujets[1].messages[1].texte) && !(await nouveau().demandes()).some((d) => d.sujet === "602"));
    // ---- bilan de fin de mois ----
    const C = w.Chaine, iso = F.jourAvant(C.jour().slice(0, 7) + "-01", 1).slice(0, 7), [an, mm] = iso.split("-"), nomMois = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."][Number(mm) - 1],
        le = (j, h = "10h00") => j + " " + nomMois + " à " + h, instant = (j) => C.instantParis(iso + "-" + j, "12", "00"), avantBilan = sujets.length;
    dateMsg = le("10");
    simule.creerSujet(F.titreJoueur(moiAvant, "ouverte", mm + "/" + an), D.messageSujet(moiAvant, mm + "/" + an), "970");
    const passe = sujets[avantBilan], idPasse = passe.id;
    simule.envoyerMessage(idPasse, D.messageDemande({nourriture : 0, materiaux : 5000000, part : true, id : "p1"}));
    const demandeP = {sujet : idPasse + "#" + passe.messages[1].id};
    w.monProfil.pseudo = "brindille";
    simule.envoyerMessage(idPasse, D.messageConvoi({id : "c9", nourriture : 0, materiaux : 4000000, arrivee : instant("11")}));
    w.monProfil.pseudo = "pucerone"; dateMsg = le("12");
    simule.creerSujet("Chaîne : livraisons directes du 12/" + mm + "/" + an, D.messageLivraison({id : "l1", materiaux : 1500000, arrivee : instant("12")}, moiAvant), "970");
    simule.envoyerMessage(String(numSujet), D.messageLivraison({id : "l2", materiaux : 777, arrivee : instant("12")}, "brindille"));
    w.monProfil.pseudo = moiAvant;
    const cloturer = async (quand = Date.now()) => { const g = nouveau(); await g.demandes(); ecritures = []; await g.cloreMois(quand); await g.actualiserTitres(); return g; };
    const le2 = C.instantParis(F.jourAvant(C.jour().slice(0, 7) + "-03", 1), "12", "00");
    await cloturer(le2);
    verifier("mois passé, demande encore ouverte : pas de bilan", !ecritures.some((e) => e.startsWith("msg")) && !/terminé/.test(passe.titre), ecritures.join());
    simule.envoyerMessage(idPasse, D.messageCloture(0, 4000000) + ";s=" + passe.messages[1].id);
    await cloturer(C.instantParis(C.jour().slice(0, 7) + "-01", "12", "00"));
    verifier("le 1er du mois suivant : pas encore de bilan", !F.bilanDuSujet({messages : passe.messages}));
    await cloturer(le2);
    const bilan = F.bilanDuSujet({messages : passe.messages});
    verifier("bilan : demandes de part et livraisons directes, par expéditeur ; titre « terminé »", bilan && bilan.total === 5500000 && bilan.nb === 2 && bilan.par.map((p) => p.de + p.bois).join() === "brindille4000000,pucerone1500000"
        && /: terminé, reçu 5,5M$/.test(passe.titre) && /Bilan de/.test(passe.messages[passe.messages.length - 1].texte), JSON.stringify(bilan) + passe.titre + passe.messages[passe.messages.length - 1].texte);
    const nbMessages = passe.messages.length;
    w.localStorage.removeItem(F.CLE_BILANS);
    await cloturer(le2 + 86400000);
    verifier("mois terminé : ni second bilan ni nouveau titre", passe.messages.length === nbMessages && !ecritures.length, ecritures.join());
    // écrit après le bilan, ou faux bilan d'un autre
    w.monProfil.pseudo = "brindille";
    simule.envoyerMessage(idPasse, D.messageConvoi({id : "c10", nourriture : 0, materiaux : 9000000, arrivee : instant("13")}) + ";s=" + passe.messages[1].id);
    simule.envoyerMessage(idPasse, D.messageBilan(mm + "/" + an, [{donneur : "x", bois : 1}]));
    w.monProfil.pseudo = moiAvant;
    const apresBilan = F.demandesDuSujet({id : idPasse, titre : passe.titre, messages : passe.messages}).map((x) => D.depuisSujet(x));
    verifier("message ajouté après le bilan, ou bilan d'un autre joueur : sans effet", apresBilan.length === 1 && apresBilan[0].convois.length === 1 && F.bilanDuSujet({messages : passe.messages}).total === 5500000);
    // historique par joueur
    const hj = await nouveau().historiqueJoueur(moiAvant), moisP = hj.find((m) => m.mois === iso), moisC = hj.find((m) => m.mois === C.jour().slice(0, 7));
    verifier("historique du joueur : mois terminé d'après son bilan, mois en cours recalculé", moisP && moisP.bilan && moisP.total === 5500000 && moisC && !moisC.bilan && moisC.total === 0 && moisC.route === 2500000, JSON.stringify(hj));
    const hPlusTard = (await nouveau().historiqueJoueur(moiAvant, Date.now() + 3 * 3600000)).filter((m) => !m.bilan);
    verifier("historique du joueur : convois comptés comme reçus une fois arrivés", hPlusTard.reduce((t, m) => t + m.total, 0) === 2500000 && hPlusTard.every((m) => !m.route), JSON.stringify(hPlusTard));
    lus = []; w.localStorage.removeItem(F.CLE_CACHE); F.JOURS_HISTORIQUE = 1;
    const hj2 = await nouveau().historiqueJoueur(moiAvant);
    F.JOURS_HISTORIQUE = 31;
    verifier("bilan gardé : le sujet du mois terminé n'est plus lu", !lus.includes(idPasse) && hj2.find((m) => m.mois === iso).total === 5500000, lus.join());
    // sans bilan : signalé partiel, sans compter deux fois
    const hb = await nouveau().historiqueJoueur("brindille");
    verifier("joueur sans sujet : seulement les livraisons directes récentes", Array.isArray(hb) && hb.every((m) => !m.bilan), JSON.stringify(hb));
    // deux sujets du même mois : un seul bilan
    simule.creerSujet(F.titreJoueur(moiAvant, "aucune demande", mm + "/" + an), D.messageSujet(moiAvant, mm + "/" + an), "970");
    w.localStorage.removeItem(F.CLE_BILANS);
    await cloturer(le2);
    verifier("second sujet du même mois : terminé sans second bilan", /: terminé$/.test(sujets[sujets.length - 1].titre) && !ecritures.some((e) => e.startsWith("msg")), ecritures.join());
    sujets.length = avantBilan; dateMsg = "aujourd'hui à 10h00";
    // erreurs d'envoi
    perdre = true;
    verifier("demande non enregistrée par le forum : erreur, même si une identique figure plus haut", /n'a pas été enregistré/.test(await echoue(nouveau().creerDemande(part(3000000), {doublon : true})) || ""));
    perdre = false;
    const fInc = nouveau(), lireAvant = fInc._lire.bind(fInc); let lectures = 0;
    fInc._lire = (id) => ++lectures > 1 ? Promise.reject(new Error("réseau")) : lireAvant(id);
    const incertain = await fInc.creerDemande(part(1)).then(() => null, (e) => e);
    verifier("relecture impossible après l'envoi : erreur « incertain »", incertain && incertain.code === "incertain" && /rechargez la page/.test(incertain.message), incertain && incertain.message);
    // titres
    verifier("titre : pseudo avec espaces et parenthèses relu, autres sujets ignorés", F.sujetJoueur(F.titreJoueur("Le (12/2020) roi", "aucune demande", "01/2027")).pseudo === "Le (12/2020) roi"
        && F.sujetJoueur("Convois de Bob") === null && F.sujetJoueur("[Ouverte] Convois de Bob (12/2026)") === null && F.etatJoueur([]) === "aucune demande");
    verifier("date absolue relue au même instant", F.instantForum(F.dateAbsolue("hier à 08h05")) === F.instantForum("hier à 08h05") && F.dateAbsolue("07 déc. à 16h33") === "07 déc. à 16h33", F.dateAbsolue("hier à 08h05"));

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

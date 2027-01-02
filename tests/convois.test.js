// Tests : convois de l'alliance (DemandeConvoi, ForumConvois) sur les vraies réponses du forum d'alliance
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
w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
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
// messages des versions précédentes, encore relus
const secondes = (t) => Math.round(t / 1000),
    mDemande = ({nourriture = 0, materiaux = 0, echeance = "", part = false}, texte = "") => "Demande de convoi : x.\n" + texte + "\n" + D.ligne("d", {n : nourriture, m : materiaux, e : echeance, p : part ? 1 : ""}),
    mConvoi = ({id, nourriture = 0, materiaux = 0, arrivee}) => "Convoi envoyé : x.\n" + D.ligne("c", {i : id, n : nourriture, m : materiaux, a : secondes(arrivee)});
const quand = Date.UTC(2026, 11, 28, 18, 27), mLiv = D.messageLivraison({id : "k1", materiaux : 12088532, nourriture : 500, arrivee : quand}, "Élodie ALZ1;f", "Zorg");
verifier("message de l'expéditeur : lisible, une seule ligne pour l'extension", mLiv.replace(/\s/g, (c) => c === "\n" ? c : " ").startsWith("[b][color=#c5130f]Zorg > Élodie f[/color][/b] : [b][color=#09750c]500[/color][/b]  { food} et [b][color=#09750c]12 088 532[/color][/b]  { wood} , arrivée le [b]28/12[/b] à [b]19h27[/b].\n") && (mLiv.match(/ALZ1;/g) || []).length === 1, JSON.stringify(mLiv));
const champs = D.lireLigne(mLiv).champs;
verifier("ligne relue : id, bois, pommes, arrivée", champs.i === "k1" && champs.m === "12088532" && champs.n === "500" && Number(champs.a) === quand && !champs.d, JSON.stringify(champs));
const mRel = D.messageReleve({id : "r7", donneur : "Yoyo", destinataire : "Zorg", bois : 451847, arrivee : quand, recu : true});
verifier("message du destinataire : nomme l'expéditeur", /Yoyo > Zorg\[.*451.847\[.* \{ wood\} , arrivé le \[b\]28\/12\[\/b\] à \[b\]19h27\[\/b\]\.\n/.test(mRel) && D.decoderPseudo(D.lireLigne(mRel).champs.d) === "Yoyo", mRel);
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
const html = `<h2>[Ouverte] Fourmilion : 400k pommes, 100k bois</h2>`
    + rendre("Fourmilion", mDemande({nourriture : 400000, materiaux : 100000}), true)
    + rendre("brindille", mConvoi({id : "a1", nourriture : 150000, arrivee : arrive}))
    + rendre("brindille", mConvoi({id : "a1", nourriture : 150000, arrivee : arrive}))          // doublon ignoré
    + rendre("pucerone", mConvoi({id : "b2", nourriture : 100000, materiaux : 50000, arrivee : enRoute}))
    + rendre("Fourmilion", mConvoi({id : "z9", nourriture : 999, arrivee : arrive}))         // le demandeur ne se livre pas
    + rendre("pucerone", mConvoi({id : "c3", nourriture : 5000, arrivee : enRoute}))
    + rendre("pucerone", D.messageAnnulation("c3"))
    + rendre("brindille", D.messageAnnulation("b2"))                                                                  // pas son convoi : ignoré
    + rendre("Myrmidon42", "Bien reçu ? ;-)");
const sujet = F.lireSujet(U.parseHtml(html), "500"), dem = D.depuisSujet(sujet);
verifier("ancienne demande relue : demandeur et quantités", dem && dem.demandeur === "Fourmilion" && dem.nourriture === 400000 && dem.materiaux === 100000 && dem.sujet === "500", JSON.stringify(dem));
verifier("convois : doublon, auto-livraison et annulation écartés", dem.convois.map((c) => c.id + ":" + c.expediteur).join() === "a1:brindille,b2:pucerone", dem.convois.map((c) => c.id).join());
verifier("arrivée relue à la seconde", dem.convois[1].arrivee === enRoute);
verifier("clôture du demandeur, pas celle d'un autre ; sujet fermé : close", D.depuisSujet(F.lireSujet(U.parseHtml(html + rendre("Fourmilion", D.messageCloture())), "500")).close === true
    && D.depuisSujet(F.lireSujet(U.parseHtml(html + rendre("brindille", D.messageCloture())), "500")).close === false && D.depuisSujet({...sujet, ferme : true}).close === true);
// faux convois écrits à la main par un autre membre
const faux = (texte) => D.depuisSujet(F.lireSujet(U.parseHtml(html + rendre("Myrmidon42", texte)), "500"));
verifier("faux convois (arrivés en 1970, en 2100, sans arrivée) : ignorés", ["n=9;m=9;a=0", "n=9;m=9;a=4102444800", "n=9;m=0"].every((l) => faux("Convoi envoyé.\nALZ1;c;i=zz;" + l).convois.length === 2));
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
    const ligneConvoi = D.messageLivraison({id : "k7", materiaux : 1000, arrivee : enRoute}, "Bob");
    let sujetRelu = rendre("Fourmilion", "Premier message", true);
    const fauxEcriture = {envoyerMessage : () => Promise.resolve(), consulterSujet : () => Promise.resolve(docXml(xml(sujetRelu, "forum")))};
    verifier("message posté mais absent du sujet : erreur", /n'a pas été enregistré/.test(await echoue(new F(fauxEcriture).ajouter({sujet : "500"}, ligneConvoi)) || ""));
    sujetRelu += rendre("brindille", ligneConvoi);
    verifier("même ligne postée par un autre joueur : ne compte pas", /n'a pas été enregistré/.test(await echoue(new F(fauxEcriture).ajouter({sujet : "500"}, ligneConvoi)) || ""));
    sujetRelu += rendre("Fourmilion", ligneConvoi);
    verifier("message retrouvé dans le sujet : réussite", (await echoue(new F(fauxEcriture).ajouter({sujet : "500"}, ligneConvoi))) === null);

    const sectionsHtml = `<div id="cat_forum"><span class="forum673 categorie_forum">Convois</span> <span class="forum950 categorie_forum">Convois Allianzzz</span></div>`;
    const listeHtml = (reponses, dernier) => sectionsHtml.replace("forum950 categorie_forum", "forum950 ligne_paire") + `<form id="form_cat"><table>
        <tr><td rowspan=2></td><td><a class="topic_forum" href="#" onclick="xajax_callGetTopic(500); return false;">Chaîne : livraisons directes du 18/12/2026</a></td><td rowspan=2><div align="right"><a href="Membre.php?Pseudo=x">x</a> <br>${dernier}</div></td></tr>
        <tr><td><div>par <a href="Membre.php?Pseudo=Fourmilion">Fourmilion</a> | <strong>${reponses}</strong> réponses</div></td></tr>
        <tr><td rowspan=2></td><td><a class="topic_forum" href="#" onclick="xajax_callGetTopic(501); return false;">Vieux sujet</a></td><td rowspan=2><div align="right">18 déc.</div></td></tr>
        <tr><td><div>par <a href="Membre.php?Pseudo=brindille">brindille</a> | <strong>3</strong> réponses</div></td></tr>
        <tr><td rowspan=2></td><td><a class="topic_forum" href="#" onclick="xajax_callGetTopic(502); return false;">Question sur les convois</a></td><td rowspan=2><div align="right">18 déc.</div></td></tr>
        <tr><td><div>par <a href="Membre.php?Pseudo=pucerone">pucerone</a> | <strong>1</strong> réponse</div></td></tr></table></form>`;
    const journal = `<h2>Chaîne : livraisons directes du 18/12/2026</h2>` + rendre("brindille", D.messageLivraison({id : "a1", materiaux : 150000, arrivee : arrive}, "Fourmilion"), true);
    let reponses = 9, appels = [], pageForum = `<html><body><div id="alliance">${sectionsHtml}</div></body></html>`;
    const faux = {
        consulterSection : (id) => { appels.push("S" + id); return Promise.resolve(docXml(xml(id === "950" ? listeHtml(reponses, "18 déc. à 10h00") : sectionsHtml))); },
        consulterSujet : (id) => { appels.push("T" + id); return Promise.resolve(docXml(xml(journal, "forum"))); },
        creerSection : (nom) => { appels.push("C" + nom); return Promise.resolve(docXml(xml(`<div id="cat_forum"><span class="forum960 categorie_forum">${nom}</span></div>`))); }
    };
    w.$.ajax = (o) => { appels.push("GET"); return Promise.resolve(pageForum); };
    w.localStorage.clear();
    F.DUREE_CACHE_LISTE = 0;
    const fc = new F(faux);
    let lusC = await fc.convois("2026-12-12", "", maintenant);
    verifier("section trouvée dans la page du forum puis retenue", w.localStorage.getItem(F.CLE_SECTION) === "950" && appels[0] === "GET", appels.join());
    verifier("seul le journal est lu, pas un sujet ordinaire", appels.filter((a) => a[0] === "T").join() === "T500" && lusC.length === 1 && lusC[0].destinataire === "Fourmilion" && lusC[0].donneur === "brindille", appels.join());
    appels = [];
    lusC = await fc.convois("2026-12-12", "", maintenant);
    verifier("deuxième lecture : sujet inchangé non relu, section retenue", appels.join() === "S950" && lusC.length === 1, appels.join());
    reponses = 10; appels = [];
    await fc.convois("2026-12-12", "", maintenant);
    verifier("sujet changé (nouvelle réponse) : relu", appels.join() === "S950,T500", appels.join());
    // id retenu revérifié une fois par session : une section plus ancienne retrouvée remplace la récente
    w.localStorage.removeItem(F.CLE_VERIFIEE); w.localStorage.setItem(F.CLE_SECTION, "960"); appels = [];
    lusC = await fc.convois("2026-12-12", "", maintenant);
    verifier("nouvelle session : id retenu revérifié dans la liste des sections, la bonne retenue", appels.slice(0, 2).join() === "GET,S950" && w.localStorage.getItem(F.CLE_SECTION) === "950" && lusC.length === 1, appels.join());
    appels = [];
    await fc.convois("2026-12-12", "", maintenant);
    verifier("même session : pas de nouvelle vérification", appels[0] === "S950", appels.join());
    // section retenue disparue : nouvelle recherche
    w.localStorage.setItem(F.CLE_SECTION, "673"); appels = [];
    lusC = await fc.convois("2026-12-12", "", maintenant);
    verifier("section retenue qui n'est pas la bonne : recherchée à nouveau", appels.slice(0, 3).join() === "S673,GET,S950" && w.localStorage.getItem(F.CLE_SECTION) === "950" && lusC.length === 1, appels.join());
    // page du forum sans la liste des sections (s4, déc. 2026 : le jeu la charge ensuite par callGetForum(), sans argument)
    const pageSansListe = pageForum;
    pageForum = "<html><body><div id='alliance'></div><script>callGetForum();</script></body></html>";
    w.localStorage.removeItem(F.CLE_VERIFIEE); w.localStorage.setItem(F.CLE_SECTION, "950"); appels = [];
    lusC = await fc.convois("2026-12-12", "", maintenant);
    verifier("liste des sections absente de la page : demandée au forum sans argument", appels.slice(0, 3).join() === "GET,Sundefined,S950" && w.localStorage.getItem(F.CLE_SECTION) === "950" && lusC.length === 1, appels.join());
    // forum qui ne renvoie aucune section : l'id retenu n'est pas oublié
    const consulter = faux.consulterSection;
    faux.consulterSection = (id) => id === undefined ? (appels.push("S?"), Promise.resolve(docXml(xml("")))) : consulter(id);
    w.localStorage.removeItem(F.CLE_VERIFIEE); appels = [];
    lusC = await fc.convois("2026-12-12", "", maintenant);
    verifier("aucune section lue : section retenue gardée et lue", w.localStorage.getItem(F.CLE_SECTION) === "950" && lusC.length === 1 && appels.includes("S950"), appels.join());
    faux.consulterSection = consulter;
    pageForum = pageSansListe;
    // aucune section
    pageForum = "<html><body><div id='alliance'><span class='forum673 categorie_forum'>Convois</span></div></body></html>";
    w.localStorage.clear(); appels = [];
    verifier("pas de section : null, aucune création par un simple lecteur", (await fc.convois("2026-12-12", "", maintenant)) === null && !appels.some((a) => a[0] === "C"), appels.join());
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
    // ---- journaux et fiches, sur un forum simulé (section 970) ----
    const forum = require("./outils/faux_forum")(w), C = w.Chaine, nouveau = () => new F(forum.client), T = C.instantParis("2026-12-18", 12, 0), H = 3600e3, moiF = "Fourmilion",
        comme = async (pseudo, action) => { w.monProfil.pseudo = pseudo; try{ return await action(); }finally{ w.monProfil.pseudo = moiF; } },
        noter = (de, pour, id, bois, arrivee, nourriture = 0) => comme(de, () => nouveau().noter(arrivee, D.messageLivraison({id, materiaux : bois, nourriture, arrivee}, pour))),
        decrire = (l) => l.map((c) => `${c.jour.slice(8)}:${c.donneur}>${c.destinataire}:${c.bois}`).join();
    w.localStorage.clear(); forum.ouvrir(); forum.date = "18 déc. à 12h00";
    await noter("Yoyo", moiF, "y1", 1000, T - H);
    await noter("Walk", "Élo Die", "w1", 2000, T + 2 * H, 70);
    await noter("Yoyo", moiF, "y2", 500, T + 16 * H);
    verifier("journal : un sujet par semaine d'arrivée", forum.sujets.map((x) => x.titre + "=" + x.messages.length).join() === "Livraisons du 14/12/2026 au 20/12/2026=3", forum.sujets.map((x) => x.titre).join());
    let lc = await nouveau().convois("2026-12-12", "", T);
    verifier("convois relus au jour de leur arrivée, le plus récent d'abord", decrire(lc) === "19:Yoyo>Fourmilion:500,18:Walk>Élo Die:2000,18:Yoyo>Fourmilion:1000" && lc[1].nourriture === 70 && lc[0].arrivee === T + 16 * H, decrire(lc));
    forum.lus.length = 0;
    await nouveau().convois("2026-12-12", "", T + 24 * H);
    verifier("journal inchangé, même le lendemain : pas relu", !forum.lus.length, forum.lus.join());
    verifier("sans requête, depuis le navigateur : les mêmes", decrire(F.convoisEnCache("2026-12-12", T)) === decrire(lc));
    const sem = (j, h = 12) => Object.values(F.semaine(C.instantParis(j, h, 0))).join("/");
    verifier("semaine : du lundi au dimanche, heure de Paris, changement d'année", sem("2026-12-28", 0) === "2026-12-28/2027-01-03" && sem("2027-01-03", 23) === "2026-12-28/2027-01-03" && sem("2026-12-27", 23) === "2026-12-21/2026-12-27");
    // même convoi noté par le destinataire
    await comme(moiF, () => nouveau().noter(T - H, D.messageReleve({id : "r1", donneur : "yoyo", destinataire : moiF, bois : 1000, arrivee : T - H + 60000, recu : true})));
    lc = await nouveau().convois("2026-12-12", "", T);
    verifier("noté par l'expéditeur et par le destinataire : compté une fois", lc.length === 3, decrire(lc));
    // deux convois identiques du même expéditeur
    await noter("Yoyo", moiF, "y3", 1000, T - H);
    lc = await nouveau().convois("2026-12-12", "", T);
    verifier("deux convois identiques du même expéditeur : comptés deux fois", lc.filter((c) => c.bois === 1000).length === 2, decrire(lc));
    // annulations
    const y3 = lc.find((c) => c.id === "y3"), w1 = lc.find((c) => c.id === "w1");
    await comme("Bob", () => nouveau().ajouter({sujet : y3.sujet}, D.messageAnnulation("y3", "Yoyo")));
    verifier("retrait par un joueur qui n'est ni l'expéditeur ni le destinataire : sans effet", (await nouveau().convois("2026-12-12", "", T)).length === 4);
    await nouveau().retirer(y3);
    await comme("Walk", () => nouveau().retirer(w1));
    lc = await nouveau().convois("2026-12-12", "", T);
    verifier("retiré par le destinataire, ou par l'expéditeur", decrire(lc) === "19:Yoyo>Fourmilion:500,18:Yoyo>Fourmilion:1000", decrire(lc));
    // expéditeur nommé par un autre que le destinataire
    await comme("Bob", () => nouveau().noter(T, D.messageReleve({id : "f1", donneur : "Yoyo", destinataire : moiF, bois : 9, arrivee : T})));
    verifier("convoi attribué à un autre par quelqu'un qui n'est pas le destinataire : compté à son auteur", (await nouveau().convois("2026-12-12", "", T)).find((c) => c.bois === 9).donneur === "Bob");
    // versions précédentes : livraison rangée au jour de l'envoi, demande avec ses convois
    forum.date = "17 déc. à 23h00";
    forum.poser("Chaîne : livraisons directes du 17/12/2026", [{auteur : "Hex", texte : D.messageLivraison({id : "h1", materiaux : 77, arrivee : T - 6 * H}, "Bob")}]);
    forum.date = "18 déc. à 09h00";
    const ancien = forum.poser("Convois de Fourmilion (12/2026) : ouverte", [{auteur : moiF, texte : "Suivi"}, {auteur : moiF, texte : mDemande({materiaux : 5000, part : true})}, {auteur : "Walk", texte : mConvoi({id : "c1", materiaux : 3000, arrivee : T - 2 * H})}]);
    const f1 = nouveau();
    lc = await f1.convois("2026-12-18", "", T);
    verifier("versions précédentes : livraison notée la veille rangée au jour d'arrivée, convoi d'une demande repris", lc.some((c) => c.donneur === "Hex" && c.jour === "2026-12-18") && lc.some((c) => c.donneur === "Walk" && c.bois === 3000 && c.ancien), decrire(lc));
    verifier("ancienne demande du joueur encore ouverte : reconnue", f1.anciennes.length === 1);
    forum.ecritures.length = 0;
    await f1.cloreAnciennes();
    verifier("ancienne demande : close, titre terminé", /ALZ1;f;s=/.test(forum.ecritures[0]) && forum.ecritures[1] === "titre:Convois de Fourmilion (12/2026) : terminé", forum.ecritures.join(" | "));
    const f2 = nouveau();
    lc = await f2.convois("2026-12-18", "", T);
    verifier("une fois close : ses convois restent comptés, rien d'autre à clore", !f2.anciennes.length && lc.some((c) => c.donneur === "Walk"));
    // sujet illisible
    w.localStorage.removeItem(F.CLE_CACHE); forum.panneSujet = ancien;
    const f3 = nouveau(); await f3.convois("2026-12-18", "", T);
    verifier("sujet illisible : lecture signalée incomplète", f3.incomplet === true);
    forum.panneSujet = null;

    // ---- stockage ----
    const st = D.messageStockage({libre : 7964123.7, capacite : 20e6}, {libre : 5, capacite : 1000}, T);
    verifier("message du stockage écrit et relu", st.startsWith(` { wood} : [b][color=#000099]20 000 000[/color][/b] [[b][color=#09750c]7 964 123[/color][/b] libre]  { food} : [b][color=#000099]1 000[/color][/b] [[b][color=#09750c]5[/color][/b] libre]\nMis à jour le [b]18/12[/b] à [b]12h00[/b] (version 0)\nALZ1;s;`) && JSON.stringify(D.lireStockage(st)) === JSON.stringify({libre : 7964123, capacite : 20e6, nourriture : {libre : 5, capacite : 1000}, date : T, version : "0"}), st);
    verifier("version de l'extension relue dans le message du stockage ; absente : vide", D.lireStockage(D.messageStockage({libre : 1, capacite : 9}, null, T)).version === w.chrome.runtime.getManifest().version && D.lireStockage("ALZ1;s;m=5;c=9;a=" + T).version === "", JSON.stringify(D.lireStockage(D.messageStockage({libre : 1, capacite : 9}, null, T))));
    verifier("pommes inconnues ; ligne incomplète ou d'un autre type refusée", D.lireStockage(D.messageStockage({libre : 0, capacite : 9}, null, T)).nourriture === null && !D.lireStockage("ALZ1;s;m=5") && !D.lireStockage(D.messageCloture()) && !D.lireStockage("bonjour"));
    const publier = (libre, t, capacite = 20e6, pommes = {libre : 100, capacite : 1000}, options = {}) => nouveau().publierFiche({libre, capacite}, pommes, t, options), fichesDe = async (t) => { const f = nouveau(); await f.convois("2026-12-18", "", t); return f.fiches; };
    forum.sujets.length = 0; forum.ecritures.length = 0; w.localStorage.removeItem(F.CLE_FICHE);
    await publier(8e6, T);
    const sto = forum.sujets[0];
    verifier("premier stockage : sujet créé, important, premier message modifiable par son auteur seul", forum.sujets.length === 1 && sto.titre === "*** STOCKAGE ***" && sto.important === true && sto.modifiable === false, JSON.stringify(sto));
    verifier("premier message : présentation du sujet, sans ligne pour l'extension ; mon stockage est une réponse", sto.messages.length === 2 && sto.messages[0].texte === D.presentationStockage()
        && !D.lireLigne(sto.messages[0].texte) && sto.messages[0].texte.endsWith("[url=https://allianzzz.fr/convois]https://allianzzz.fr/convois[/url]") && D.lireStockage(sto.messages[1].texte).libre === 8e6 && forum.ecritures.length === 2, forum.ecritures.join(" | ").slice(0, 200));
    await publier(2e6, T + 60000);
    verifier("moins de 2 minutes après : pas réécrit", forum.ecritures.length === 2);
    await publier(7.9e6, T + H);
    verifier("place presque inchangée : pas réécrit", forum.ecritures.length === 2);
    await publier(5e6, T + H);
    verifier("place changée : même message, le sujet reste important", forum.sujets.length === 1 && sto.messages.length === 2 && D.lireStockage(sto.messages[1].texte).libre === 5e6 && sto.messages[0].texte === D.presentationStockage() && sto.important === true && sto.modifiable === false);
    await publier(5e6, T + 2 * H, 20e6, {libre : 500, capacite : 1000});
    verifier("pommes changées : réécrit", D.lireStockage(sto.messages[1].texte).nourriture.libre === 500);
    {
        const connues = w.ForumConvois.fichesConnues(), mienne = [...connues.values()][0];
        verifier("panneau des membres : fiches gardées après une publication, qui oublie la copie du sujet", !w.localStorage.getItem(w.ForumConvois.CLE_STOCKAGE) && !w.ForumConvois.fichesEnCache().size && connues.size === 1 && mienne.capacite === 20e6, JSON.stringify([...connues]) + " / " + w.localStorage.getItem(w.ForumConvois.CLE_STOCKAGE));
    }
    await publier(5e6, T + 9 * H, 20e6, {libre : 500, capacite : 1000});
    verifier("inchangé depuis 6 heures : date rafraîchie", D.lireStockage(sto.messages[1].texte).date === T + 9 * H);
    {
        // sujet d'une version précédente : mon stockage est dans le premier message
        const avant = {sujets : forum.sujets.slice(), fiche : w.localStorage.getItem(F.CLE_FICHE)};
        forum.sujets.length = 0; forum.ecritures.length = 0; w.localStorage.removeItem(F.CLE_FICHE); w.localStorage.removeItem(F.CLE_STOCKAGE);
        const vieux = forum.sujets[forum.sujets.push({id : "7001", titre : "*** STOCKAGE ***", auteur : moiF, important : true, modifiable : false, messages : [
            {id : 7001, date : forum.date, auteur : moiF, premier : true, texte : D.messageStockage({libre : 1e6, capacite : 20e6}, null, T)},
            {id : 7002, date : forum.date, auteur : "Bob", texte : D.messageStockage({libre : 3e6, capacite : 9e6}, null, T)}]}) - 1];
        await publier(6e6, T + 10 * H);
        const fiches = await fichesDe(T + 10 * H);
        verifier("stockage dans le premier message (version précédente) : présentation à la place, mon stockage en réponse, celui des autres gardé", vieux.messages.length === 3 && vieux.messages[0].texte === D.presentationStockage()
            && D.lireStockage(vieux.messages[2].texte).libre === 6e6 && fiches.get("fourmilion").libre === 6e6 && fiches.get("bob").libre === 3e6 && vieux.important === true, forum.ecritures.join(" | ").slice(0, 200));
        await publier(2e6, T + 12 * H);
        verifier("ensuite : ma réponse est modifiée, la présentation ne bouge plus", vieux.messages.length === 3 && D.lireStockage(vieux.messages[2].texte).libre === 2e6 && vieux.messages[0].texte === D.presentationStockage());
        // sujet créé mais absent de la liste relue : rien n'est retenu comme publié, le message part au passage suivant
        forum.sujets.length = 0; forum.ecritures.length = 0; w.localStorage.removeItem(F.CLE_FICHE); w.localStorage.removeItem(F.CLE_STOCKAGE);
        forum.perdre = true;
        const ecrite = await publier(6e6, T + 20 * H);
        forum.perdre = false;
        verifier("sujet créé mais introuvable : pas compté comme publié", ecrite === false && !JSON.parse(w.localStorage.getItem(F.CLE_FICHE)).capacite);
        forum.sujets.splice(0, forum.sujets.length, ...avant.sujets); forum.ecritures.length = 0; w.localStorage.setItem(F.CLE_FICHE, avant.fiche); w.localStorage.removeItem(F.CLE_STOCKAGE);
    }
    // suivi depuis les autres pages du jeu
    const avantSuivi = [forum.listes, forum.lus.length, forum.ecritures.length].join();
    await publier(5.1e6, T + 9.5 * H, 20e6, {libre : 505, capacite : 1000}, {rapide : true});
    verifier("changement de moins de 1 % : aucune requête", [forum.listes, forum.lus.length, forum.ecritures.length].join() === avantSuivi);
    await publier(4.7e6, T + 9.5 * H, 20e6, {libre : 505, capacite : 1000}, {rapide : true});
    verifier("changement de plus de 1 % : publié", D.lireStockage(sto.messages[1].texte).libre === 4.7e6);
    await publier(5e6, T + 9.6 * H, 20e6, {libre : 500, capacite : 1000});
    // extension mise à jour, stock inchangé : message réécrit une seule fois
    const manifeste = w.chrome.runtime.getManifest, avantMaj = forum.ecritures.length;
    w.chrome.runtime.getManifest = () => ({version : "9.9.9"});
    await publier(5e6, T + 9.7 * H, 20e6, {libre : 500, capacite : 1000}, {rapide : true});
    const apresMaj = forum.ecritures.length;
    await publier(5e6, T + 9.8 * H, 20e6, {libre : 500, capacite : 1000}, {rapide : true});
    verifier("extension mise à jour : message réécrit une seule fois, avec sa version", apresMaj === avantMaj + 1 && forum.ecritures.length === apresMaj && /\(version 9\.9\.9\)/.test(sto.messages[1].texte) && sto.messages.length === 2, `${avantMaj} ${apresMaj} ${forum.ecritures.length}`);
    w.chrome.runtime.getManifest = manifeste;
    const anciens = {profil : w.monProfil.niveauConstruction, entrepot : C.entrepot, global : w.forumGlobal, id : w.localStorage.getItem(F.CLE_SECTION)};
    C.entrepot = (e) => e === w.CONSTR.ENTREPOT_NOURRITURE ? {libre : 500, capacite : 1000} : {libre : 9e6, capacite : 20e6}; w.forumGlobal = forum.client;
    w.localStorage.removeItem(F.CLE_SECTION);
    const chercher = F.prototype.section; let cherches = 0;
    F.prototype.section = async function(c){ if(c) cherches++; return c ? null : chercher.call(this, c); };
    verifier("section inconnue et introuvable : cherchée une fois par heure, rien n'est publié", (await F.suivreStockage(forum.client)) === false && (await F.suivreStockage(forum.client)) === false && cherches === 1 && D.lireStockage(sto.messages[1].texte).libre === 5e6);
    w.localStorage.removeItem(F.CLE_RECHERCHE);
    F.prototype.section = async () => { cherches++; throw new Error("coupure"); };
    const panne = () => F.suivreStockage(forum.client).catch(() => "erreur");
    const pannes = [await panne(), await panne()];
    w.localStorage.setItem(F.CLE_RECHERCHE, String(Number(w.localStorage.getItem(F.CLE_RECHERCHE)) - F.PAUSE_ECHEC));
    pannes.push(await panne());
    verifier("forum en panne pendant la recherche : nouvel essai 10 minutes après, pas à chaque page", pannes.join() === "erreur,false,erreur" && cherches === 3, pannes.join() + " " + cherches);
    cherches = 1;
    F.prototype.section = async function(c){ if(c){ cherches++; F.memoriserSection(anciens.id); return anciens.id; } return chercher.call(this, c); };
    w.localStorage.setItem(F.CLE_RECHERCHE, String(Date.now() - F.PAUSE_RECHERCHE));
    w.Chaine.RELEVE = Date.now();
    verifier("extension tout juste installée : section trouvée depuis une page ordinaire, stockage publié", (await F.suivreStockage(forum.client)) === true && cherches === 2 && D.lireStockage(sto.messages[1].texte).libre === 9e6);
    F.prototype.section = chercher;
    C.entrepot = (e) => e === w.CONSTR.ENTREPOT_NOURRITURE ? {libre : 500, capacite : 1000} : {libre : 4e6, capacite : 20e6};
    w.localStorage.removeItem(F.CLE_FICHE);
    w.localStorage.setItem(F.CLE_SECTION, anciens.id);
    w.Chaine.RELEVE = Date.now();
    const suivi = await F.suivreStockage(forum.client);
    verifier("autre page du jeu : stockage affiché publié", suivi === true && D.lireStockage(sto.messages[1].texte).libre === 4e6, String(suivi));
    C.entrepot = anciens.entrepot; w.forumGlobal = anciens.global;
    // relevés anciens, forum illisible, message supprimé
    const J = Date.now() + 3600000, S = () => D.lireStockage(sto.messages[1].texte);
    await publier(12e6, J, 20e6, null, {releve : J - 1000});
    await publier(3e6, J + 600000, 20e6, null, {releve : J - 1800000});
    verifier("page restée ouverte : son vieux stock n'écrase pas le nouveau", S().libre === 12e6, String(S().libre));
    await publier(3e6, J + 700000, 20e6, null, {releve : J + 60000});
    verifier("le message porte l'heure de lecture du stock", S().libre === 3e6 && S().date === J + 60000, JSON.stringify(S()));
    const lireSection = forum.client.consulterSection;
    let essais = 0;
    forum.client.consulterSection = () => { essais++; return Promise.reject(new Error("coupure")); };
    const tenter = (t) => publier(9e6, t, 20e6, null, {rapide : true}).catch(() => "erreur");
    const premier = await tenter(J + 1000000), nb = essais;
    await tenter(J + 1060000); await tenter(J + 1300000);
    verifier("forum illisible : pas de nouvel essai à chaque page", premier === "erreur" && nb > 0 && essais === nb, [premier, nb, essais].join());
    await tenter(J + 1000000 + F.PAUSE_ECHEC);
    verifier("puis nouvel essai après la pause", essais > nb);
    forum.client.consulterSection = lireSection;
    await publier(9e6, J + 1000000, 20e6, null);
    // sujet supprimé du forum : republié depuis la page Commerce, même sans changement
    const gardes = forum.sujets.splice(0, forum.sujets.length);
    await publier(9e6, J + 1200000, 20e6, null);
    verifier("stockage supprimé du forum : republié à la page Commerce", forum.sujets.length === 1 && D.lireStockage(forum.sujets[0].messages[1].texte).libre === 9e6, JSON.stringify(forum.sujets));
    forum.sujets.splice(0, forum.sujets.length, ...gardes); w.localStorage.removeItem(F.CLE_STOCKAGE);
    w.localStorage.removeItem(F.CLE_FICHE); await publier(5e6, T + 9.7 * H, 20e6, {libre : 500, capacite : 1000});
    verifier("bois inconnu : rien", !(await publier(NaN, T + 20 * H)) && !(await nouveau().publierFiche(null, null, T + 20 * H)));
    // autres joueurs : un message chacun, modifié ensuite
    const deBob = (libre, t) => { w.localStorage.removeItem(F.CLE_FICHE); return comme("Bob", () => publier(libre, t)); };
    await deBob(1e6, T + 9 * H); await deBob(3e6, T + 10 * H);
    verifier("autre joueur : son message ajouté, puis modifié", sto.messages.length === 3 && sto.messages[2].auteur === "Bob" && D.lireStockage(sto.messages[2].texte).libre === 3e6 && forum.ecritures.at(-1) === "modif" + sto.messages[2].id, forum.ecritures.join().slice(-200));
    let fiches = await fichesDe(T + 10 * H);
    verifier("stockage de chacun relu", fiches.size === 2 && fiches.get("fourmilion").libre === 5e6 && fiches.get("bob").libre === 3e6);
    sto.messages[2].texte = D.messageStockage({libre : 4e6, capacite : 20e6}, null, T + 10 * H + 1);
    forum.lus.length = 0;
    verifier("message modifié : copie gardée 5 minutes, puis relue", (await fichesDe(T + 10 * H + 60000)).get("bob").libre === 3e6 && !forum.lus.length && (await fichesDe(T + 10 * H + 6 * 60000)).get("bob").libre === 4e6);
    sto.messages[2].texte = D.messageStockage({libre : 6e6, capacite : 20e6}, null, T + 10 * H + 2);
    const force = nouveau(); force.oublierListe(); await force.convois("2026-12-18", "", T + 10 * H + 7 * 60000);
    verifier("« Actualiser » ou « Livrer » : relu tout de suite", force.fiches.get("bob").libre === 6e6);
    forum.panneSujet = sto.id;
    const fIll = nouveau(); fIll.oublierListe(); await fIll.convois("2026-12-18", "", T + 11 * H);
    verifier("stockage illisible : lecture signalée incomplète", fIll.incomplet === true);
    forum.panneSujet = null;
    // ancien sujet du joueur réécrit
    forum.sujets.length = 0; forum.ecritures.length = 0; w.localStorage.removeItem(F.CLE_FICHE); w.localStorage.removeItem(F.CLE_STOCKAGE);
    forum.poser("Entrepôt de Bob : libre 1M sur 2M (18/12 21h00)", [{auteur : "Bob", texte : "x"}]);
    const mien = forum.poser("Entrepôt de Fourmilion : libre 1M sur 2M (18/12 21h00)", [{auteur : moiF, texte : "x"}]);
    await publier(5e6, T);
    const refait = forum.sujets.find((x) => x.id === mien);
    verifier("ancien sujet « Entrepôt de » du joueur : réécrit en stockage et épinglé, celui d'un autre laissé", forum.sujets.length === 2 && refait.titre === "*** STOCKAGE ***" && refait.important && (await fichesDe(T)).get("fourmilion").libre === 5e6 && /^Entrepôt de Bob/.test(forum.sujets[0].titre));
    await deBob(1e6, T);
    await comme("Bob", () => nouveau().noter(T, D.messageLivraison({id : "bb", materiaux : 1, arrivee : T}, "Alice")));
    verifier("stockage déjà là : message ajouté, l'ancien sujet devient un journal", refait.messages.length === 3 && forum.sujets.length === 2 && forum.sujets[0].titre === "Livraisons du 14/12/2026 au 20/12/2026", forum.sujets.map((x) => x.titre).join());
    w.localStorage.removeItem(F.CLE_STOCKAGE); w.localStorage.removeItem(F.CLE_FICHE);

    // ---- historique d'un joueur ----
    forum.sujets.length = 0; w.localStorage.removeItem(F.CLE_CACHE); w.localStorage.removeItem(F.CLE_MOIS);
    const T2 = C.instantParis("2027-02-20", 12, 0);
    const jour = (j, de, id, bois, pour = moiF) => { const a = C.instantParis(j, 9, 0); forum.date = j.slice(8) + " " + ["janv.", "févr."][Number(j.slice(5, 7)) - 1] + " à 09h00"; return noter(de, pour, id, bois, a); };
    await jour("2027-01-05", "Yoyo", "j1", 100); await jour("2027-01-06", "Walk", "j2", 300); await jour("2027-01-06", "Walk", "j3", 5, "Bob"); await jour("2027-02-19", "Yoyo", "j4", 50); await jour("2027-02-21", "Yoyo", "j5", 7);
    let hj = await nouveau().historiqueJoueur(moiF, T2);
    verifier("historique d'un joueur : par mois et par expéditeur, convoi en route à part", hj.map((m) => m.mois + "=" + m.total + "/" + m.nb + "/" + m.route).join() === "2027-02=50/1/7,2027-01=400/2/0" && hj[1].par[0].de === "Walk", JSON.stringify(hj));
    forum.lus.length = 0;
    hj = await nouveau().historiqueJoueur("Bob", T2);
    verifier("mois terminé : gardé pour tous les joueurs, pas relu", hj.length === 1 && hj[0].total === 5 && !forum.lus.length, forum.lus.join());

    // ---- écritures ratées ----
    forum.perdre = true;
    verifier("message non enregistré par le forum : erreur", /n'a pas été enregistré/.test(await echoue(noter("Yoyo", moiF, "p1", 1, C.instantParis("2027-01-05", 10, 0))) || ""));
    verifier("journal non créé : erreur", /n'a pas été noté/.test(await echoue(noter("Yoyo", moiF, "p2", 1, C.instantParis("2027-03-05", 10, 0))) || ""));
    forum.perdre = false;
    // même convoi : quantités et horaires
    const base = {donneur : "A", destinataire : "B", bois : 5, nourriture : 0, arrivee : T, jour : "2026-12-18"};
    verifier("même convoi : casse et 10 minutes près, pas une autre quantité ni une autre heure", F.memeConvoi(base, {...base, donneur : "a", arrivee : T + 9 * 60000}) && !F.memeConvoi(base, {...base, bois : 6}) && !F.memeConvoi(base, {...base, arrivee : T + 11 * 60000}));
    const folle = F.livraisons([{id : "1", titre : "Chaîne : livraisons directes du 18/12/2026", messages : [{id : 2, auteur : "Yoyo", texte : D.messageLivraison({id : "z", materiaux : 5, arrivee : 4102444800000}, "Bob")}]}]);
    verifier("arrivée écrite à la main en 2100 : pas « en route » sans fin, rangée au jour du journal", folle.length === 1 && folle[0].arrivee === 0 && folle[0].jour === "2026-12-18", JSON.stringify(folle));
    verifier("date absolue relue au même instant", F.instantForum(F.dateAbsolue("hier à 08h05")) === F.instantForum("hier à 08h05") && F.dateAbsolue("07 déc. à 16h33") === "07 déc. à 16h33", F.dateAbsolue("hier à 08h05"));

    // ---- 4 quater. réponses inattendues du forum (session expirée) ----
    w.$.ajax = () => Promise.resolve("<html><body><form action='connexion.php'><input name='pseudo'></form></body></html>");
    const lecture = await echoue(new FA().consulterSection("950")), lectureSujet = await echoue(new FA().consulterSujet("500"));
    verifier("page de connexion au lieu du forum : la lecture échoue (pas une section ou un sujet vides)", /session expirée/.test(lecture || "") && /session expirée/.test(lectureSujet || ""), lecture);
    // sujet lu sans aucun message : pas gardé en mémoire, relu la fois suivante
    w.localStorage.clear(); w.sessionStorage.clear(); w.localStorage.setItem(F.CLE_SECTION, "950"); w.localStorage.setItem(F.CLE_VERIFIEE, String(Date.now()));
    appels = [];
    const fcVide = new F({...faux, consulterSujet : (id) => { appels.push("T" + id); return Promise.resolve(docXml(xml("", "forum"))); }});
    await fcVide.convois("2026-12-12", "", maintenant); await fcVide.convois("2026-12-12", "", maintenant);
    verifier("sujet lu sans message : relu à la lecture suivante, le convoi ne disparaît pas pour de bon", appels.filter((a) => a === "T500").length === 2, appels.join());
    // section retenue renommée depuis (« Archives ») : rien n'y est publié
    const ecritsAilleurs = [];
    w.localStorage.setItem(F.CLE_SECTION, "980"); w.localStorage.setItem(F.CLE_VERIFIEE, String(Date.now()));
    w.$.ajax = () => Promise.resolve(pageForum);
    const fcRenomme = new F({...faux,
        consulterSection : (id) => id === "980" ? Promise.resolve(docXml(xml(`<span class="forum980 ligne_paire">Archives</span><form id="form_cat"><table></table></form>`))) : faux.consulterSection(id),
        creerSujet : (titre, message, id) => { ecritsAilleurs.push(id); return Promise.resolve(); }});
    await echoue(fcRenomme.noter(maintenant - 90 * 86400000, D.messageLivraison({id : "a", materiaux : 1, arrivee : maintenant}, "Bob")));
    verifier("section retenue renommée : rien n'y est publié, la vraie section est cherchée", !ecritsAilleurs.includes("980") && ecritsAilleurs.every((id) => id === "950"), ecritsAilleurs.join());
    // section retrouvée, mais sa liste reste illisible : une erreur, pas un forum vide (tous les convois seraient notés à nouveau)
    w.localStorage.setItem(F.CLE_SECTION, "950");
    const illisible = new F({...faux, consulterSection : () => Promise.resolve(docXml(xml("<p>Patientez…</p>")))});
    illisible.section = async () => "950";
    let vide = "erreur";
    try{ vide = await illisible.convois("2026-12-12", "", maintenant); }catch(e){}
    verifier("liste des sujets illisible : erreur, pas une liste vide", vide === "erreur", JSON.stringify(vide));

    // ---- anciens sujets réutilisés ----
    w.localStorage.clear(); w.sessionStorage.clear(); forum.ouvrir(); forum.sujets.length = 0; forum.ecritures.length = 0; forum.date = "28 déc. à 20h00";
    const Z = C.instantParis("2026-12-28", 20, 0), liv = (id, m, quand) => D.messageLivraison({id, materiaux : m, arrivee : quand}, "Bob"), demandeClose = [{auteur : moiF, texte : mDemande({materiaux : 5000})}, {auteur : "Walk", texte : mConvoi({id : "v1", materiaux : 3000, arrivee : Z - 48 * H})}, {auteur : moiF, texte : D.messageCloture()}];
    const ids = [forum.poser("[Close] Fourmilion : 5k bois", demandeClose), forum.poser("[Ouverte] Fourmilion : 9k bois", [{auteur : moiF, texte : mDemande({materiaux : 9000})}]), forum.poser("[Close] Alice : 5k bois", [{auteur : "Alice", texte : mDemande({materiaux : 5000})}]),
        forum.poser("Convois de Fourmilion (12/2026) : close, en route 4", [{auteur : moiF, texte : "Suivi"}, {auteur : moiF, texte : mDemande({materiaux : 7})}, {auteur : "Walk", texte : mConvoi({id : "v2", materiaux : 4, arrivee : Z - 24 * H})}, {auteur : moiF, texte : D.messageCloture()}]),
        forum.poser("Chaîne : livraisons directes du 28/12/2026", [{auteur : moiF, texte : liv("q1", 11, Z - H)}])];
    const avantR = decrire(await nouveau().convois("2026-12-20", "", Z)), nbSujets = forum.sujets.length, titreDe = (id) => forum.sujets.find((x) => x.id === id).titre;
    await noter(moiF, "Bob", "q2", 22, Z + H);
    verifier("journal d'un jour de la même semaine : renommé, le convoi y est ajouté", titreDe(ids[4]) === "Livraisons du 28/12/2026 au 03/01/2027" && forum.sujets.length === nbSujets && forum.sujets.find((x) => x.id === ids[4]).messages.length === 2, forum.sujets.map((x) => x.titre).join());
    await noter(moiF, "Bob", "q3", 33, Z + 8 * 24 * H);
    await noter(moiF, "Bob", "q4", 44, Z + 15 * 24 * H);
    verifier("semaines suivantes : anciennes demandes closes renommées, du plus ancien convoi au dimanche", titreDe(ids[0]) === "Livraisons du 26/12/2026 au 10/01/2027" && titreDe(ids[3]) === "Livraisons du 27/12/2026 au 17/01/2027" && forum.sujets.length === nbSujets, forum.sujets.map((x) => x.titre).join());
    verifier("ni la demande ouverte, ni le sujet d'un autre joueur", /^\[Ouverte\]/.test(titreDe(ids[1])) && /^\[Close\] Alice/.test(titreDe(ids[2])));
    await noter(moiF, "Bob", "q5", 55, Z + 22 * 24 * H);
    verifier("plus rien à réutiliser : journal créé", forum.sujets.length === nbSujets + 1 && forum.sujets.at(-1).titre === "Livraisons du 18/01/2027 au 24/01/2027", forum.sujets.at(-1).titre);
    w.localStorage.removeItem(F.CLE_CACHE);
    const apresR = await nouveau().convois("2026-12-20", "", Z);
    verifier("convois des sujets renommés : tous gardés, une seule fois", decrire(apresR.filter((c) => c.arrivee <= Z)) === avantR && apresR.length === 7, avantR + " / " + decrire(apresR));
    const passe = await nouveau().convois("2026-12-01", "2026-12-31", Z);
    verifier("mois passé : les sujets renommés sont relus", passe.filter((c) => c.arrivee <= Z).length === 3, decrire(passe));

    // ---- Arrivée notée à mi-chemin par l'expéditeur dans les premières versions (convois réels de s5, 29 et 30 déc. 2026) ----
    const E = (p) => D.encoderPseudo(p), journalS5 = (messages) => ({id : "900", titre : "Livraisons du 28/12/2026 au 03/01/2027", auteur : "Z", messages : messages.map(([auteur, texte], i) => ({id : String(9000 + i), auteur, date : "", texte}))}),
        reels = F.assembler([journalS5([["Z", `ALZ1;l;i=my9a97nv;j=${E("taclage")};m=17721;a=1798592989758`], ["Z", `ALZ1;l;i=my9djkoz;j=${E("taclage")};m=19365;a=1798598511677`],
            ["taclage", `ALZ1;l;i=r2882939;j=${E("taclage")};m=17721;a=1798602360000;d=${E("Z")}`], ["taclage", `ALZ1;l;i=r2884778;j=${E("taclage")};m=19365;a=1798607880000;d=${E("Z")}`],
            ["Yo", `ALZ1;l;i=mya09e68;j=${E("taclage")};m=140557;a=1798652656848`]])], "2026-12-28", "", 1798665000000),
        heure = (m) => { const l = reels.filter((x) => x.bois === m); return l.length + " " + (l.length ? w.moment(l[0].arrivee).utcOffset(60).format("DD/MM HH:mm") : ""); };
    verifier("ancienne heure corrigée : convoi noté par l'expéditeur et reçu, compté une fois, au bon moment", heure(17721) === "1 30/12 04:45" && heure(19365) === "1 30/12 06:17", heure(17721) + " / " + heure(19365));
    verifier("convoi pas encore arrivé : le lendemain, donc en route", heure(140557) === "1 31/12 01:46" && reels.find((x) => x.bois === 140557).jour === "2026-12-31", heure(140557));
    verifier("ligne de la nouvelle version (v), ou d'un autre identifiant : heure gardée", D.arriveeReelle({i : "my9a97nv", v : "2"}, 1798592989758) === 1798592989758 && D.arriveeReelle({i : "r2882939"}, 1798602360000) === 1798602360000 && D.arriveeReelle({i : "s2812yoyo"}, 5) === 5);

    console.log(`${ok} OK, ${ko} KO`);
})().catch((e) => { console.log("ERREUR", e); console.log(`${ok} OK, ${ko + 1} KO`); });

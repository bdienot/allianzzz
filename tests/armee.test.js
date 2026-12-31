// Tests : armée complète (TroupesDehors enrichi, StockageArmee, VueArmee, PageArmee.afficherArmeeComplete)
// sur les vraies pages du jeu (s4) gardées dans scratchpad/jeu.
const {JSDOM} = require("jsdom"), fs = require("fs"), vm = require("vm"), path = require("path");
const repo = (process.argv[2] || require("path").join(__dirname, "..")), JEU = path.join(__dirname, "donnees", "jeu");
if(!require("fs").existsSync(JEU)){ console.log("SAUTÉ : données réelles absentes (" + JEU + ")"); process.exit(0); }
const lirePage = (nom) => fs.readFileSync(path.join(JEU, nom), "utf8");
let ok = 0, ko = 0;
const verifier = (nom, cond, detail = "") => { if(cond){ ok++; console.log("OK ", nom); } else { ko++; console.log("KO ", nom, detail); } };
const pause = (ms = 20) => new Promise((r) => setTimeout(r, ms));

function contexte(html, url)
{
    const dom = new JSDOM(html, {runScripts : "outside-only", url});
    const w = dom.window;
    w.moment = require("moment"); w.numeral = require("numeral");
    w.jQuery = w.$ = require("jquery")(w);
    const ctx = dom.getInternalVMContext();
    vm.runInContext(fs.readFileSync(path.join(repo, "js/lib/moment-duration-format.js"), "utf8"), ctx);
    if(!w.numeral.locales.fr) vm.runInContext(fs.readFileSync(path.join(repo, "js/lib/numeral-locale-fr.js"), "utf8"), ctx);
    w.numeral.locale("fr");
    w.chrome = {runtime : {getURL : (p) => "chrome-extension://x/" + p, getManifest : () => ({version : "0"})}};
    require("./outils/faux_chrome_storage")(w);
    w.Toast = {afficher : (o) => (w.toasts = w.toasts || []).push(o.text)};
    const charger = (fichiers) => {
        for(const f of fichiers){
            let src = fs.readFileSync(path.join(repo, f), "utf8");
            src += "\n;" + [...src.matchAll(/^(?:class|const) (\w+)/gm)].map((m) => `globalThis.${m[1]} = ${m[1]};`).join("");
            vm.runInContext(src, ctx, {filename : f});
        }
    };
    charger(["js/donnees/constantes.js", "js/commun/Donnees.js", "js/commun/Texte.js", "js/commun/Temps.js", "js/commun/Dom.js", "js/commun/Jeu.js", "js/donnees/couts.js", "js/modele/Armee.js", "js/service/RequeteJeu.js", "js/service/TroupesDehors.js", "js/service/StockageArmee.js", "js/vue/VueArmee.js"]);
    w.RequeteJeu.DELAI_MINIMAL = 0;
    w.monProfil = {niveauConstruction : new Array(13).fill(0), niveauRecherche : [0, 20, 20, 0, 0, 25, 30, 0, 0, 0], parametre : {}};
    return {w, ctx, charger};
}
const unite = (jsn, sn = 0) => { const u = new Array(14).fill(0); u[0] = jsn; u[1] = sn; return u; };
const CLE = "chrome:allianzzz_armee_S4";

(async () => {
    /* ---------- 1. lecture des vraies pages ---------- */
    const C = contexte(lirePage("Ressources.php.html"), "https://s4.fourmizzz.fr/Ressources.php"), w = C.w, TD = w.TroupesDehors, VA = w.VueArmee;
    const t0 = Date.now();
    const chasses = TD.extraireChasses(w.$(w.document), t0);
    verifier("Ressources.php (s4) : 3 chasses lues avec leur surface", chasses.length == 3 && chasses.map((c) => c.terrain).join() == "2000000,2000000,10000000" && chasses.every((c) => c.id > 5000000 && c.retour > t0), JSON.stringify(chasses));
    const pageArmee = w.Dom.parseHtml(lirePage("Armee.php.html")), g = TD.garnisons(pageArmee);
    {
        // Compte+ (structure relevée sur la page du joueur) : nombres sans id, flèches à côté, colonnes ajoutées par l'extension en plus
        const vide = (nom, court) => `<tr align="center"><td><div class="pas_sur_telephone">${nom}</div><div class="que_sur_telephone">${court}</div></td><td colspan=3></td><td colspan=3></td><td colspan=3></td><td></td><td></td><td></td></tr>`;
        const html = `<table class="simulateur"><tr><td colspan=13><h3>Troupes en Garnison (12)</h3></td></tr>
            <tr><td><strong class="pas_sur_telephone">Unités</strong></td><td colspan=3>Terrain de Chasse</td><td colspan=3><span>Dôme (0)</span></td><td colspan=3><span>Loge (0)</span></td><td>En chasse</td><td>En attaque</td><td>Total</td></tr>
            <tr align="center"><td><div class="pas_sur_telephone">Jeune Soldate Naine</div><div class="que_sur_telephone">JSN</div></td><td colspan=3></td><td><a>‹</a></td><td><span>1</span></td><td><a>›</a></td><td><a>‹</a></td><td><span>11</span></td><td></td><td>4 040</td><td></td><td>4 052</td></tr>
            <tr align="center"><td><div class="pas_sur_telephone">Soldate Naine</div><div class="que_sur_telephone">SN</div></td><td colspan=3></td><td colspan=3></td><td colspan=3></td><td>194</td><td></td><td>194</td></tr>
            ${vide("Naine d’Élite", "NE")}
            <tr align="center"><td><span>Vie</span></td><td colspan=3><span>0</span></td><td colspan=3><span>11</span></td><td colspan=3><span>140</span></td><td colspan=3></td></tr></table>`;
        const p = w.Dom.parseHtml(html), gp = TD.garnisons(p);
        verifier("Compte+ : terrain vide", gp.lieux[0].every((n) => n === 0), gp.lieux[0].join());
        verifier("Compte+ : 1 JSN au dôme", gp.lieux[1].join() === unite(1).join(), gp.lieux[1].join());
        verifier("Compte+ : 11 JSN en loge", gp.lieux[2].join() === unite(11).join(), gp.lieux[2].join());
        verifier("Compte+ : garnison 12 JSN (colonnes ajoutées et lignes de stats ignorées)", gp.garnison.join() === unite(12).join(), gp.garnison.join());
    }
    verifier("Armee.php (s4) : garnison par lieu (tout en loge)", g.lieux[2][0] == 122826676 && g.lieux[2][1] == 2569 && g.lieux[0][0] == 0 && g.garnison[0] == 122826676, JSON.stringify(g.lieux.map((l) => l.slice(0, 2))));

    /* ---------- 2. registre : sorties inconnues, liaison par surface, saisie ---------- */
    TD.synchroniserChasses(chasses, t0);
    verifier("chasses lancées ailleurs : listées sans composition, hors total", TD.sorties().length == 3 && TD.sorties().every((s) => s.unite === null && s.terrain >= 2000000) && TD.total()[0] == 0);
    // deux envois de surfaces différentes : chacun retrouve sa ligne, quel que soit l'ordre des ids
    TD.enregistrerChasse(unite(1000), 1);
    await pause(5);
    TD.enregistrerChasse(unite(5000, 20), 300);
    const t1 = Date.now() + 5;
    const lignes = [...chasses, {id : 6000001, retour : t1 + 9e6, terrain : 300}, {id : 6000002, retour : t1 + 60000, terrain : 1}];
    TD.synchroniserChasses(lignes, t1);
    let s = TD.sorties();
    verifier("liaison par surface (l'ordre des ids ne suffit pas)", s.find((x) => x.id == 6000002).unite[0] == 1000 && s.find((x) => x.id == 6000001).unite[0] == 5000 && s.find((x) => x.id == 6000001).terrain == 300, JSON.stringify(s));
    verifier("les chasses déjà affichées avant l'envoi restent inconnues", s.filter((x) => !x.unite).length == 3 && TD.total("chasse")[0] == 6000 && TD.total("chasse")[1] == 20);
    // envoi dont la surface ne correspond à aucune ligne : jamais lié
    TD.enregistrerChasse(unite(77), 999);
    TD.synchroniserChasses(lignes, Date.now() + 10);
    verifier("envoi sans ligne de même surface : non lié", TD.total("chasse")[0] == 6000);
    // attaque : liée par la cible
    TD.enregistrerAttaque(unite(0, 40), "lareine", 3);
    TD.synchroniserAttaques([{id : 900, retour : Date.now() + 4e6, renfort : false, cible : "Autre"}, {id : 901, retour : Date.now() + 5e6, renfort : false, cible : " Lareine "}], Date.now() + 20);
    s = TD.sorties();
    verifier("attaque liée par la cible, lieu gardé ; l'autre attaque inconnue", s.find((x) => x.id == 901).unite[1] == 40 && s.find((x) => x.id == 901).lieu == 3 && s.find((x) => x.id == 900).unite === null && s.find((x) => x.id == 900).cible == "Autre", JSON.stringify(s.filter((x) => x.type == "attaque")));
    // composition affichée par le jeu après chaque attaque (balisage relevé sur Armee.php, s5, déc. 2026)
    const lc = (texte) => { const u = TD.lireComposition(texte); return u ? u.join(",") : null; };
    verifier("composition lue : noms au pluriel", lc("Troupes en attaques : 1 590 Jeunes Soldates Naines, 305 Soldates Naines. Arrivée demain à 04h57") === unite(1590, 305).join(","), lc("Troupes en attaques : 1 590 Jeunes Soldates Naines, 305 Soldates Naines."));
    verifier("composition lue : singulier, élites, « et », abréviations", lc("Troupes en attaque : 1 Tank d’Élite, 12\u00a0000 Tanks et 3 SE.") === Object.assign(new Array(14).fill(0), {9 : 3, 10 : 12000, 11 : 1}).join(","), lc("Troupes en attaque : 1 Tank d’Élite, 12\u00a0000 Tanks et 3 SE."));
    verifier("pas de composition sans « Troupes en … : »", lc("- Vous allez attaquer Bob (Terrain de chasse) dans 16 heures 12 minutes") === null);
    {
        const tk = Object.assign(new Array(14).fill(0), {9 : 5, 10 : 6});
        verifier("composition lue sans point avant « Arrivée », nombres à points (1.590)",
            lc("Troupes en chasses : 5 Soldates d'Élites et 6 Tanks Arrivée à 02h12") === tk.join(",") && lc("Troupes en attaques : 1.590 Jeunes Soldates Naines.") === unite(1590).join(","),
            [lc("Troupes en chasses : 5 Soldates d'Élites et 6 Tanks Arrivée à 02h12"), lc("Troupes en attaques : 1.590 Jeunes Soldates Naines.")].join(" | "));
        verifier("composition en partie illisible (unité inconnue) : rien n'est lu, l'envoi garde la sienne ; ouvrières ignorées",
            lc("Troupes en attaques : 1 590 Jeunes Soldates Naines, 12 Licornes.") === null && lc("Troupes en chasses : 10 Ouvrières, 7 JSN.") === unite(7).join(","));
    }
    const ligneAttaque = (html) => { const d = w.document.createElement("div"); d.innerHTML = html; return TD.lignesAttaques(w.$(d), 1000); };
    const ligneJeu = (id, cible, compo, secondes, lieu = "Terrain de chasse") => `- Vous allez attaquer <span class="gras"><a href="#">${cible}</a>(<a href="#">TAG</a>)</span> (${lieu}) dans <span id="attaque_${id}" class="gras">16 heures</span><script>reste(${secondes}, "attaque_${id}")</script><br><small><em>Troupes en attaques : ${compo}.<br>Arrivée demain à 04h57</em></small><br><br>`;
    // page du jeu : les lignes se suivent dans un même bloc
    let la = ligneAttaque(`<center>${ligneJeu(77, "Alice", "1 590 Jeunes Soldates Naines, 305 Soldates Naines", 58350)}${ligneJeu(78, "Bob", "7 Soldates", 3600, "Loge Impériale")}</center>`);
    verifier("Armee.php : composition de chaque attaque, lignes à la suite", la.length === 2 && la[0].unite && la[0].unite.join(",") === unite(1590, 305).join(",") && la[1].unite && la[1].unite[4] === 7 && la[1].unite.reduce((a, b) => a + b) === 7 && la[0].cible === "Alice(TAG)", JSON.stringify(la.map((l) => [l.cible, l.unite])));
    verifier("Armee.php : lieu de chaque attaque lu dans sa ligne", la[0].lieu === 1 && la[1].lieu === 3, JSON.stringify(la.map((l) => l.lieu)));
    // même page avec une autre extension (Optizzz) qui range chaque ligne dans un bloc et ajoute l'heure de fin
    la = ligneAttaque(`<center><div class="optizzz-attacks-game">${ligneJeu(79, "Alice", "1 590 Jeunes Soldates Naines, 305 Soldates Naines", 58350).replace("</span><script>", "</span><span class=\"optizzz-end-time\">· fin demain 4 h 57</span><script>")}</div><div class="optizzz-attacks-game">${ligneJeu(80, "Bob", "20 Concierges", 7200, "Fourmilière")}</div></center>`);
    verifier("Armee.php avec Optizzz : composition de chaque attaque", la.length === 2 && la[0].unite.join(",") === unite(1590, 305).join(",") && la[1].unite[5] === 20 && la[1].unite[3] === 0 && la[0].lieu === 1 && la[1].lieu === 2, JSON.stringify(la.map((l) => [l.lieu, l.unite])));
    la = ligneAttaque(`<p>- Vous allez attaquer <a href="#">Bob</a><span id="attaque_82">1H</span><script>reste(3600, "attaque_82")</script></p>`);
    verifier("ligne sans composition ni lieu : unite null, lieu 0", la.length === 1 && la[0].unite === null && la[0].lieu === 0 && la[0].cible === "Bob");
    verifier("cible enregistrée sans l'alliance de la ligne du jeu", TD.pseudoCible(" oOTristanOo(GDD) ") === "oOTristanOo" && TD.pseudoCible("Bob") === "Bob");
    // la composition du jeu complète une attaque lancée ailleurs et corrige celle d'un envoi
    TD.synchroniserAttaques([{id : 900, retour : Date.now() + 4e6, renfort : false, cible : "Autre(GDD)", unite : unite(1590, 305), lieu : 2}, {id : 901, retour : Date.now() + 5e6, renfort : false, cible : "Lareine", unite : unite(0, 41)}], Date.now() + 25);
    s = TD.sorties();
    verifier("composition du jeu : attaque lancée ailleurs complétée, envoi corrigé", s.find((x) => x.id == 900).unite[0] === 1590 && s.find((x) => x.id == 900).unite[1] === 305 && s.find((x) => x.id == 901).unite[1] === 41 && s.find((x) => x.id == 901).lieu == 3, JSON.stringify(s.filter((x) => x.type == "attaque")));
    verifier("lieu et cible du jeu : gardés pour l'attaque lancée ailleurs, celui de l'envoi conservé", s.find((x) => x.id == 900).lieu === 2 && s.find((x) => x.id == 900).cible === "Autre" && s.find((x) => x.id == 901).lieu === 3, JSON.stringify(s.filter((x) => x.type == "attaque")));
    // renforts : armée rappelée d'une colonie (balisage relevé sur s4, déc. 2026)
    {
        const htmlRenfort = `<center><h3>Attaque(s) en cours</h3>- Des renforts arrivent dans <span id="attaque_990">27m</span><br><script>reste(1629, "attaque_990")</script>${ligneJeu(991, "Bob", "100 Tueuses d’Élites", 3273)}</center>`;
        const colonie = (troupes) => { const d = w.document.createElement("div"); d.innerHTML = `<p>Troupes présentes:<br>${troupes}<br><a href="colonies.php?retour=9445&t=n814">Rappeler l'armée</a> - <a href="#">Libérer la colonie</a></p>`; return d; };
        const lignesR = () => { const d = w.document.createElement("div"); d.innerHTML = htmlRenfort; return TD.extraireAttaques(w.$(d), Date.now() + 10); };
        const sauve = TD.charger();
        TD.sauvegarder([]);
        TD.synchroniserAttaques(lignesR(), Date.now() + 10);
        const r0 = TD.sorties().find((x) => x.type === "renfort");
        verifier("renforts listés avec une composition inconnue, à saisir", r0 && r0.id == 990 && r0.unite === null && TD.sorties().length === 2 && /Renforts en route/.test(VA.sorties(TD.sorties())), JSON.stringify(TD.sorties()));
        const saisie = new w.Armee();
        saisie.parseArmee("76 797 798 jsn, 1 669 910 sn, 69 tk, 543 023 te");
        verifier("renforts saisis : comptés", TD.completer("renfort", 990, saisie.unite) && TD.total("renfort")[0] === 76797798 && TD.total("renfort")[1] === 1669910 && TD.total("renfort")[10] === 69 && TD.total("renfort")[13] === 543023, TD.total("renfort").join());
        TD.sauvegarder([]);
        TD.suivreFormulaires();
        const page = colonie("1 200 Jeunes Soldates Naines<br>7 Tanks");
        w.document.body.appendChild(page);
        page.addEventListener("click", (e) => e.preventDefault());
        page.querySelector("a").click();
        TD.synchroniserAttaques(lignesR(), Date.now() + 10);
        const r1 = TD.sorties().find((x) => x.type === "renfort");
        verifier("« Rappeler l'armée » : composition relevée et liée à la ligne des renforts, pas à l'attaque", r1 && r1.unite && r1.unite[0] === 1200 && r1.unite[10] === 7 && TD.total("attaque")[13] === 100 && TD.total("attaque")[0] === 0, JSON.stringify(TD.sorties()));
        {
            // page Colonies : troupes stationnées (balisage relevé sur s4, déc. 2026)
            const pageColo = (...troupes) => { const d = w.document.createElement("div"); d.innerHTML = troupes.map(([nom, t]) => `<div class="caseColonie"><h3>Nom de la colonie: <a href="#">${nom}</a></h3><p>Troupes présentes:<br>${t}<br><br>${t ? `<a href="#">Rappeler l'armée</a> - ` : ""}<a href="#">Libérer la colonie</a></p><p>Cette colonie vous appartient depuis 18m 54s</p></div>`).join(""); return TD.extraireColonies(w.$(d)); };
            const garde = TD.charger(), T0 = Date.now(), lues = pageColo(["Sam", "323 855 307 Jeunes Soldates Naines<br>156 327 Naines d’Élites<br>6 Tanks d’Élites<br>610 444 Tueuses d’Élites"], ["Vide", ""]);
            verifier("colonies : troupes de chaque colonie, zéro sans troupe", lues.length === 2 && lues[0].nom === "Sam" && lues[0].unite[0] === 323855307 && lues[0].unite[2] === 156327 && lues[0].unite[11] === 6 && lues[0].unite[13] === 610444 && lues[1].nom === "Vide" && lues[1].unite.every((nb) => nb === 0), JSON.stringify(lues));
            verifier("colonie : liste illisible, composition inconnue", pageColo(["Sam", "12 Licornes"])[0].unite === null);
            const vide = new Array(14).fill(0), compte = {garnison : unite(5), lieux : [unite(5), vide, vide], chasse : vide, attaque : vide, colonie : lues[0].unite};
            verifier("tableau : colonnes Chasse, Attaque et Colonie toujours présentes, même vides", /Colonie/.test(VA.tableau(compte)) && /<td class="o_right">Chasse<\/td><td class="o_right">Attaque<\/td><td class="o_right">Colonie<\/td>/.test(VA.tableau({...compte, colonie : vide})) && /Armées en colonie \(1\)/.test(VA.sorties([], [lues[0]])));
            // rappel fait depuis un autre appareil : l'armée disparue de la colonie est celle des renforts inconnus
            TD.sauvegarder([]);
            TD.synchroniserColonies(lues, T0 - 1000);
            TD.synchroniserAttaques(lignesR(), T0 + 10);
            TD.synchroniserColonies(pageColo(["Sam", ""], ["Vide", ""]), T0 + 20);
            verifier("rappel depuis un autre appareil : composition déduite de la colonie", TD.total("renfort")[0] === 323855307 && !TD.sorties().find((x) => x.type === "renfort").saisie && TD.colonies()[0].unite[0] === 0);
            TD.sauvegarder([]);
            TD.synchroniserAttaques(lignesR(), T0 + 30);
            TD.synchroniserColonies(lues, T0 + 40);
            TD.synchroniserColonies(pageColo(["Sam", ""]), T0 + 50);
            verifier("renforts déjà en route avant la dernière lecture de la colonie : composition laissée inconnue", TD.sorties().find((x) => x.type === "renfort").unite === null);
            w.localStorage.removeItem("allianzzz_colonies");
            TD.sauvegarder(garde);
        }
        verifier("colonie sans troupe : rien à relever", TD.troupesColonie(colonie("Aucune troupe").querySelector("a")) === null);
        TD.synchroniserAttaques(lignesR().filter((l) => !l.renfort), Date.now() + 20);
        verifier("renforts arrivés : plus comptés", !TD.sorties().some((x) => x.type === "renfort"));
        page.remove();
        TD.sauvegarder(sauve);
        w.$(w.document).off(".o_troupesDehors");
    }
    verifier("saisie d'une composition inconnue", TD.completer("chasse", chasses[0].id, unite(250000)) && TD.total("chasse")[0] == 256000 && TD.sorties().find((x) => x.id == chasses[0].id).saisie === true);
    verifier("saisie vide refusée", !TD.completer("chasse", chasses[1].id, unite(0)));
    // Compte+ : composition écrite par le jeu sous chaque chasse de Ressources.php (balisage relevé sur s5, déc. 2026)
    {
        const ligneChasse = (id, cm, compo) => `<span>- Vos chasseuses vont conquérir ${cm} cm² dans <span id="chasse_${id}">1 heure</span></span><script>reste(3815, "chasse_${id}");</script><br><small>Troupes en chasses :  ${compo}.\n\t\tArrivée à 02h12</small><br><br>`;
        const d = w.document.createElement("div");
        d.innerHTML = `<table><tr><td>${ligneChasse(438339, 1, "85 Jeunes Soldates Naines, 7 Naines d’Élites")}${ligneChasse(438340, "2 000", "1 200 Jeunes Soldates Naines")}</td></tr></table>`;
        const lc2 = TD.extraireChasses(w.$(d), 1000), ne = new Array(14).fill(0);
        ne[0] = 85; ne[2] = 7;
        verifier("Ressources.php avec Compte+ : composition de chaque chasse lue", lc2.length === 2 && lc2[0].unite && lc2[0].unite.join(",") === ne.join(",") && lc2[1].unite && lc2[1].unite.join(",") === unite(1200).join(",") && lc2[1].terrain === 2000, JSON.stringify(lc2.map((l) => [l.terrain, l.unite])));
        verifier("Ressources.php sans Compte+ : composition inconnue", chasses.every((c) => c.unite === null));
    }

    /* ---------- 3. journal : retour et annulation ---------- */
    // la mini-chasse (retour dans 60 s) est rentrée ; la chasse de 300 cm² disparaît bien avant son retour
    const realNow = Date.now;
    w.Date.now = () => realNow() + 120000;
    TD.synchroniserChasses(chasses, w.Date.now());
    await pause(40);
    w.Date.now = realNow;
    let histo = JSON.parse(w.localStorage.getItem(CLE));
    const j1 = histo.journal.find((x) => x.id == 6000002), j2 = histo.journal.find((x) => x.id == 6000001);
    verifier("journal : chasse rentrée archivée avec sa composition", j1 && j1.fin == "rentree" && j1.unite[0] == 1000 && j1.terrain == 1, JSON.stringify(histo.journal));
    verifier("journal : chasse disparue avant son retour = annulée", j2 && j2.fin == "annulee" && j2.unite[0] == 5000);
    TD.archiver([{type : "chasse", id : 6000002, unite : unite(1), lancee : 1, retour : 2}], "rentree");
    await pause(20);
    verifier("journal : une sortie n'est pas archivée deux fois", JSON.parse(w.localStorage.getItem(CLE)).journal.filter((x) => x.id == 6000002).length == 1);

    /* ---------- 4. compter : photo du jour ---------- */
    const page = (nom) => lirePage(nom);
    w.$.ajax = ({url}) => Promise.resolve(page(url.split("/").pop() + ".html"));
    const lu = await TD.compter(true);
    verifier("compter : l'attaque absente d'Armee.php est retirée (annulée)", lu.attaque[1] == 0 && !lu.sorties.some((x) => x.type == "attaque"));
    // pour l'affichage : la même lecture, avec une attaque en cours
    const compte = {...lu, attaque : unite(0, 40), sorties : [...lu.sorties, {type : "attaque", id : 901, unite : unite(0, 40), cible : "lareine", lieu : 3, lancee : Date.now(), retour : Date.now() + 5e6}]};
    await pause(40);
    histo = JSON.parse(w.localStorage.getItem(CLE));
    const jour = w.moment().format("YYYY-MM-DD");
    verifier("compter : garnison par lieu, sorties, troupes dehors", compte.lieux[2][0] == 122826676 && compte.sorties.length >= 3 && compte.chasse[0] == 250000 && compte.lu > 0, JSON.stringify({c : compte.chasse.slice(0, 2), n : compte.sorties.length}));
    verifier("photo du jour enregistrée", histo.photos[jour] && histo.photos[jour].loge[0] == 122826676 && histo.photos[jour].chasse[0] == 250000, JSON.stringify(Object.keys(histo.photos)));
    const tPhoto = histo.photos[jour].t;
    await TD.compter(true); await pause(40);
    verifier("photo du jour : pas réécrite avant 10 minutes", JSON.parse(w.localStorage.getItem(CLE)).photos[jour].t == tPhoto);

    /* ---------- 5. VueArmee ---------- */
    w.$("body").append("<div id='vue'></div>");
    const vue = w.$("#vue");
    vue.html(VA.tableau(compte));
    const cellules = (tr) => w.$(tr).children("td").map((i, td) => w.$(td).text().trim()).get();
    const ligneJsn = cellules(vue.find("tr").eq(1)), entete = cellules(vue.find("tr").eq(0));
    verifier("tableau : colonnes Terrain, Dôme, Loge, Chasse, Attaque, Colonie, Total", entete.join("|") == "Unités|Terrain|Dôme|Loge|Chasse|Attaque|Colonie|Total", entete.join("|"));
    verifier("tableau : JSN en loge + en chasse = total", ligneJsn[0] == "Jeune Soldate Naine" && ligneJsn[3].replace(/\D/g, "") == "122826676" && ligneJsn[4].replace(/\D/g, "") == "250000" && ligneJsn[7].replace(/\D/g, "") == "123076676", ligneJsn.join("|"));
    verifier("tableau : seules les unités possédées sont listées (JSN, SN) + 5 lignes de forces", vue.find("tr").length == 1 + 2 + 5, vue.find("tr").length);
    const conso = cellules(vue.find("tr").last());
    // loge 15 % : (122 826 676 × 16 + 2 569 × 20) × 0,15 ; chasse 5 % : 250 000 × 16 × 0,05 ; attaque 5 % : 40 × 20 × 0,05
    verifier("consommation : 15 % en loge, 5 % dehors", conso[3].replace(/\D/g, "") == String(Math.round((122826676 * 16 + 2569 * 20) * 0.15)) && conso[4].replace(/\D/g, "") == "200000" && conso[5].replace(/\D/g, "") == "40", conso.join("|"));
    vue.html(VA.sorties(compte.sorties));
    VA.animer(vue);
    const texte = vue.text().replace(/\s+/g, " ");
    verifier("sorties : chasses et attaques, surface, cible, lieu, composition, inconnues", /Chasses en cours \(3\)/.test(texte) && /Chasse de 2 000 000 cm²/.test(texte) && /250 000 JSN/.test(texte) && /Attaque de lareine \(Loge Impériale\)/.test(texte) && /40 SN/.test(texte) && vue.find(".o_ar_saisir").length == 2, texte.slice(0, 400));
    verifier("sorties : compte à rebours lancé", /\d/.test(vue.find(".o_ar_reste").first().text()), vue.find(".o_ar_reste").first().text());
    // saisie d'une composition depuis l'écran
    let resaisi = 0;
    VA.animer(vue, () => resaisi++);
    vue.find(".o_ar_saisir").first().click();
    vue.find(".o_ar_saisie input").val("12 000 jsn, 30 sn");
    vue.find(".o_ar_valider").click();
    verifier("saisie à l'écran : composition enregistrée", resaisi == 1 && TD.total("chasse")[0] == 262000 && TD.total("chasse")[1] == 30, JSON.stringify(TD.total("chasse").slice(0, 2)));
    vue.html(VA.sorties(TD.sorties())); VA.animer(vue, () => resaisi++);
    vue.find(".o_ar_saisir").first().click(); vue.find(".o_ar_saisie input").val("n'importe quoi"); vue.find(".o_ar_valider").click();
    verifier("saisie illisible : refusée avec un message", resaisi == 1 && (w.toasts || []).length == 1);
    // animer rappelé (boîte Armée rouverte, Actualiser) : la touche Entrée ne doit valider qu'une fois
    VA.animer(vue, () => resaisi++); VA.animer(vue, () => resaisi++); VA.animer(vue, () => resaisi++);
    vue.find(".o_ar_saisir").first().click(); vue.find(".o_ar_saisie input").val("n'importe quoi");
    vue.find(".o_ar_saisie input").trigger(w.$.Event("keydown", {key : "Enter"}));
    verifier("touche Entrée après plusieurs animer : une seule validation", resaisi == 1 && w.toasts.length == 2, w.toasts.length);
    verifier("cible échappée (pas de HTML injecté)", !/<img/.test(VA.libelleSortie({type : "attaque", cible : "<img src=x onerror=1>", lieu : 1})));
    histo = JSON.parse(w.localStorage.getItem(CLE));
    vue.html(VA.journal(histo.journal));
    verifier("journal affiché : 4 sorties (2 chasses, 2 attaques), les annulées marquées", vue.find("tr").length == 5 && /annulée/.test(vue.text()) && /1 000 JSN/.test(vue.text()), vue.text().replace(/\s+/g, " ").slice(0, 300));
    vue.html(VA.journal(histo.journal, "attaque"));
    verifier("journal filtré par type", vue.find("tr").length == 3 && /Attaque de lareine/.test(vue.text()));
    vue.html(VA.journal([], "attaque"));
    verifier("journal vide : message", /Aucune sortie terminée/.test(vue.text()));
    const series = VA.seriesEvolution({"2026-12-12" : {t : 1, terrain : unite(10), dome : unite(0), loge : unite(100, 5), chasse : unite(50), attaque : unite(0)}, ...histo.photos});
    verifier("évolution : séries unités / dehors sur les photos", series.length == 5 && series[0].data.length == 2 && series[0].data[0][1] == 165 && series[1].data[0][1] == 50, JSON.stringify(series.map((x) => x.data[0])));
    verifier("évolution sans photo : aucune série", VA.seriesEvolution({}).length == 0);
    verifier("évolution : noms explicites, toutes les courbes affichées au départ",
        series.map((x) => x.name).join("|") === "Unités (total)|Unités en sortie|Vie de l'armée|Attaque de l'armée|Défense de l'armée" && series.every((x) => x.visible !== false), JSON.stringify(series.map((x) => [x.name, x.visible])));

    /* ---------- 6. page Armee.php : colonnes ajoutées au tableau du jeu ---------- */
    const P = contexte(lirePage("Armee.php.html"), "https://s4.fourmizzz.fr/Armee.php"), pw = P.w;
    P.charger(["js/page/Armee.js"]);
    pw.localStorage.setItem("allianzzz_troupesDehors", w.localStorage.getItem("allianzzz_troupesDehors"));
    const demandees = [];
    pw.$.ajax = ({url}) => { demandees.push(url.split("/").pop()); return Promise.resolve(page(url.split("/").pop() + ".html")); };
    pw.TroupesDehors.surveiller();
    const pa = new pw.PageArmee({enregistrer(){}});
    pa.recupererArmees();
    pa.afficherArmeeComplete();
    await pause(60);
    const table = pw.$(".simulateur:first"), l1 = table.find("tr[align=center]").first().children("td");
    verifier("Armee.php : en-têtes En chasse / En attaque / Total", table.find("strong.pas_sur_telephone").first().closest("tr").children("td").slice(-3).map((i, td) => pw.$(td).text()).get().join("|") == "En chasse|En attaque|Total");
    verifier("Armee.php : ligne JSN complétée (chasse, attaque, total)", l1.eq(-3).text().replace(/\D/g, "") == "262000" && l1.eq(-2).text() == "" && l1.eq(-1).text().replace(/\D/g, "") == String(122826676 + 262000), l1.slice(-3).map((i, td) => pw.$(td).text()).get().join("|"));
    verifier("Armee.php : bloc des sorties sous le tableau", pw.$("#o_ar_bloc").length == 1 && /Chasses en cours \(3\)/.test(pw.$("#o_ar_bloc").text()) && /Troupes dehors/.test(pw.$("#o_ar_bloc").text()) && /sans l'extension/.test(pw.$("#o_ar_bloc").text()));
    verifier("Armee.php : les 14 unités reconnues, élites comprises (aucune ligne laissée vide)", table.find("tr[align=center]:lt(14) td.o_ar_ajout[colspan=3]").length == 0 && table.find("tr[align=center]:lt(14)").toArray().every((tr) => pw.TroupesDehors.indiceUnite(pw.$(tr).find(".pas_sur_telephone").text()) >= 0));
    verifier("Armee.php : cellules de titre élargies", table.find("td[colspan=10]").length == 0 && table.find("td[colspan=13]").length >= 1);
    verifier("Armee.php : la page affichée n'est pas redemandée au jeu", !demandees.includes("Armee.php"), demandees.join());
    pa.afficherArmeeComplete(); await pause(60);
    verifier("Armee.php : réaffichage sans doublon", pw.$("#o_ar_bloc").length == 1 && table.find("tr[align=center]").first().children("td.o_ar_ajout").length == 3);
    // « Actualiser » : garnison relue avec les sorties (une chasse rentrée passe de « En chasse » à la garnison)
    pw.$.ajax = ({url}) => Promise.resolve(page(url.split("/").pop() + ".html").replace("122 826 676", "100 000 000"));
    pw.$("#o_ar_actualiser").click(); await pause(80);
    const l1b = pw.$(".simulateur:first").find("tr[align=center]").first().children("td");
    verifier("Actualiser : total calculé avec la garnison relue", l1b.eq(-1).text().replace(/\D/g, "") == String(100000000 + 262000), l1b.eq(-1).text());

    /* ---------- 7. formulaires du jeu ---------- */
    const F = contexte(lirePage("AcquerirTerrain.php.html"), "https://s4.fourmizzz.fr/AcquerirTerrain.php"), fw = F.w;
    // la liste de la page est lue après la reprise (asynchrone) des envois du service d'arrière-plan
    fw.TroupesDehors.surveiller(); await pause(10);
    fw.$("#AcquerirTerrain").val("1"); fw.$("#unite1").val("1 000"); fw.$("#unite2").val("0");
    fw.$("#formulaireChoixArmee").on("submit", (e) => e.preventDefault()).trigger("submit");
    let reg = fw.TroupesDehors.charger(), envoi = reg.filter((t) => !t.id);
    verifier("formulaire de chasse du jeu : un seul envoi, de type chasse, avec la surface (aucune attaque fantôme)", envoi.length == 1 && envoi[0].type == "chasse" && envoi[0].terrain == 1 && envoi[0].unite[0] == 1000 && !reg.some((t) => t.type == "attaque"), JSON.stringify(reg));
    verifier("AcquerirTerrain.php : les chasses affichées sont lues comme sur Ressources.php", reg.filter((t) => t.id && t.type == "chasse").length == 3);
    const G = contexte(lirePage("ennemie.php_Attaquer_845_lieu_1.html"), "https://s4.fourmizzz.fr/ennemie.php?Attaquer=845&lieu=1"), gw = G.w;
    gw.TroupesDehors.surveiller();
    gw.$("#lieu").val("3"); gw.$("#unite1").val("500"); gw.$("#unite2").val("0");
    gw.$("#formulaireChoixArmee").on("submit", (e) => e.preventDefault()).trigger("submit");
    reg = gw.TroupesDehors.charger();
    verifier("formulaire d'attaque du jeu : cible et lieu gardés", reg.length == 1 && reg[0].type == "attaque" && reg[0].cible == "lareine" && reg[0].lieu == 3 && reg[0].unite[0] == 500, JSON.stringify(reg));

    /* ---------- 9. mini-chasse réelle (s4, 13 déc. 2026) : réponse du jeu à l'envoi de 1 cm² avec 10 JSN ---------- */
    const REEL = path.join(__dirname, "donnees", "jeu_chasse"), reel = (nom) => fs.readFileSync(path.join(REEL, nom), "utf8");
    const H = contexte(reel("reponse.html"), "https://s4.fourmizzz.fr/AcquerirTerrain.php"), hw = H.w;
    // ce que le formulaire enregistre à l'envoi, juste avant que le jeu ne réponde
    hw.TroupesDehors.enregistrerChasse(unite(10), 1);
    await pause(5);
    hw.TroupesDehors.surveiller(); await pause(10);
    const sr = hw.TroupesDehors.sorties(), mini = sr.find((x) => x.id == 5571819);
    verifier("réponse réelle du jeu : la chasse de 1 cm² est liée à son id dès la page de réponse", mini && mini.unite && mini.unite[0] == 10 && mini.terrain == 1 && sr.length == 4 && sr.filter((x) => !x.unite).length == 3, JSON.stringify(sr));
    verifier("réponse réelle : le lanceur reconnaît « La chasse est lancée. »", reel("reponse.html").indexOf("La chasse est lancée.") > -1);
    // puis Ressources.php relue : même liaison, total de l'armée = garnison + 10 JSN en chasse
    hw.$.ajax = ({url}) => Promise.resolve(reel(url.split("/").pop() + ".html"));
    const cr = await hw.TroupesDehors.compter(true);
    verifier("pages réelles relues : 10 JSN en chasse, garnison 123 293 001 JSN en loge", cr.chasse[0] == 10 && cr.lieux[2][0] == 123293001 && cr.sorties.length == 4, JSON.stringify({c : cr.chasse[0], l : cr.lieux[2][0]}));

    /* ---------- 10. pertes lues dans les rapports (AnalyseMessagerie → StockageArmee) ---------- */
    const M = contexte("<!DOCTYPE html><body></body>", "https://s4.fourmizzz.fr/fourmiliere.php"), mw = M.w;
    M.charger(["js/modele/Combat.js", "js/service/StockageHistorique.js", "js/service/Historique.js", "js/service/AnalyseMessagerie.js"]);
    const CLEM = "chrome:allianzzz_armee_S4", journalM = () => JSON.parse(mw.localStorage.getItem(CLEM) || '{"journal":[]}').journal;
    const sousMessage = (id, date, html) => `<tr id="message_${id}"><td class="expe"><span><span>${date}</span></span></td><td class="message">${html}</td></tr>`;
    const RAPPORT_CHASSE = "Vos chasseuses ont conquis 1 cm². Elles rapportent 5 nourriture.<br>Troupes en attaque : 10 Jeunes Soldates Naines.<br>Troupes en défense : 1 Petite araignée.<br>Vous infligez 50(+ 100) dégâts et tuez 1 ennemie.<br>L'ennemie inflige 13(+ 0) dégâts et en tue 1.<br>- 2 Jeunes Soldates Naines sont devenues Soldates Naines.";
    const RAPPORT_ATTAQUE = 'Vous attaquez la Loge Impériale de <a href="Membre.php?Pseudo=lareine">lareine</a><br>Troupes en attaque : 500 Jeunes Soldates Naines, 40 Soldates Naines.<br>Troupes en défense : 100 Jeunes Soldates Naines.<br>Vous infligez 2 900(+ 5 800) dégâts et tuez 100 ennemies.<br>L\'ennemie inflige 400(+ 0) dégâts et en tue 120.<br>Vous avez gagné.';
    const RAPPORT_DEFENSE = '<a href="Membre.php?Pseudo=Bob">Bob</a> attaque votre Loge Impériale<br>Troupes en attaque : 50 Jeunes Soldates Naines.<br>Troupes en défense : 900 Jeunes Soldates Naines.<br>Vous infligez 9 000(+ 0) dégâts et tuez 50 ennemies.<br>L\'ennemie inflige 250(+ 0) dégâts et en tue 25.';
    const RAPPORT_ECHEC = "Vos chasseuses sont mortes, l'expédition a échoué.<br>Troupes en attaque : 30 Jeunes Soldates Naines.<br>Troupes en défense : 1 Lézard.<br>Vous infligez 150(+ 0) dégâts et tuez 0 ennemie.<br>L'ennemie inflige 700(+ 0) dégâts et en tue 30.";
    const conversation = `<table>${sousMessage(901, "13/12/26 à 18h11", RAPPORT_CHASSE)}${sousMessage(902, "13/12/26 à 19h05", RAPPORT_ATTAQUE)}${sousMessage(903, "13/12/26 à 19h30", RAPPORT_DEFENSE)}${sousMessage(904, "12/12/26 à 08h00", RAPPORT_ECHEC)}</table>`;
    const rapports = mw.AnalyseMessagerie.rapportsArmee(mw.Dom.parseHtml(conversation)), rc = rapports.find((r) => r.rapport == "message_901"), ra = rapports.find((r) => r.rapport == "message_902"), re = rapports.find((r) => r.rapport == "message_904");
    const t1811 = new Date("2026-12-13T18:11:00+01:00").getTime();
    verifier("rapports : chasses et attaques lues, défense ignorée", rapports.length == 3 && !rapports.some((r) => r.rapport == "message_903"), JSON.stringify(rapports.map((r) => r.rapport)));
    // combat en plusieurs tours : une ligne de dégâts par tour, les tués s'additionnent
    const enTours = {}, troisTours = "Troupes en attaque : 900 Jeunes Soldates Naines.<br>Troupes en défense : 300 Jeunes Soldates Naines.<br>Vous infligez 900(+ 0) dégâts et tuez 100 ennemies.<br>L'ennemie inflige 300(+ 0) dégâts et en tue 1 200.<br>Vous infligez 800(+ 0) dégâts et tuez 90 ennemies.<br>L'ennemie inflige 200(+ 0) dégâts et en tue 30.<br>Vous infligez 700(+ 0) dégâts et tuez 80 ennemies.<br>L'ennemie inflige 100(+ 0) dégâts et en tue 7.";
    mw.AnalyseMessagerie.prototype._extraireCombat.call(new mw.AnalyseMessagerie(), mw.$("<div>" + troisTours + "</div>").text(), enTours, false);
    verifier("combat en 3 tours : fourmis tuées et ennemis tués additionnés sur tous les tours", enTours.fourmisTuees === 1237 && enTours.ennemisTues === 270, JSON.stringify(enTours));
    const unTour = {};
    mw.AnalyseMessagerie.prototype._extraireCombat.call(new mw.AnalyseMessagerie(), "Troupes en attaque : 1 JSN. Aucun combat.", unTour, false);
    verifier("rapport sans combat : rien d'inventé", !("fourmisTuees" in unTour) && !("ennemisTues" in unTour), JSON.stringify(unTour));
    // heure de Paris des rapports aux changements d'heure (29 mars et 25 octobre 2026)
    const DP = mw.AnalyseMessagerie.decalageParis, dec = (j, mo, h, mi = 0) => DP("2026", String(mo).padStart(2, "0"), String(j).padStart(2, "0"), String(h).padStart(2, "0"), String(mi).padStart(2, "0"));
    verifier("décalage de Paris autour des changements d'heure", dec(29, 3, 1, 30) === "+01:00" && dec(29, 3, 3, 30) === "+02:00" && dec(25, 10, 1, 30) === "+02:00" && dec(25, 10, 3, 30) === "+01:00" && dec(15, 1, 12) === "+01:00" && dec(1, 7, 12) === "+02:00",
        [dec(29, 3, 1, 30), dec(29, 3, 3, 30), dec(25, 10, 1, 30), dec(25, 10, 3, 30)].join());
    const paris = new Intl.DateTimeFormat("fr-FR", {timeZone : "Europe/Paris", hourCycle : "h23", day : "2-digit", month : "2-digit", hour : "2-digit", minute : "2-digit"}), fautesDP = [];
    for(const [j, mo, sauter] of [[28, 3, -1], [29, 3, 2], [30, 3, -1], [24, 10, -1], [25, 10, 2], [26, 10, -1]])
        for(let h = 0 ; h < 24 ; h++) for(const mi of [0, 30]){
            if(h === sauter) continue; // 29/03 : 2 h n'existe pas ; 25/10 : 2 h existe deux fois
            const iso = `2026-${String(mo).padStart(2, "0")}-${String(j).padStart(2, "0")}T${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}:00${dec(j, mo, h, mi)}`;
            const attendu = `${String(j).padStart(2, "0")}/${String(mo).padStart(2, "0")} ${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
            if(paris.format(new Date(iso)) !== attendu) fautesDP.push(iso + " → " + paris.format(new Date(iso)));
        }
    verifier("heure des rapports : chaque demi-heure autour des changements d'heure retrouve son heure de Paris", !fautesDP.length, fautesDP.join(" ; "));
    verifier("rapport de chasse : envoyées, pertes, revenues avec l'expérience, surface, heure de Paris", rc.type == "chasse" && rc.unite[0] == 10 && rc.pertes[0] == 1 && rc.apres[0] == 7 && rc.apres[1] == 2 && rc.terrain == 1 && rc.date == t1811, JSON.stringify(rc));
    verifier("rapport d'attaque : cible, lieu, pertes sur les plus faibles d'abord", ra.type == "attaque" && ra.cible == "lareine" && ra.lieu == 3 && ra.pertes[0] == 120 && ra.pertes[1] == 0 && ra.apres[0] == 380 && ra.apres[1] == 40, JSON.stringify(ra));
    verifier("chasse échouée : tout est perdu, marquée en échec", re.echec === true && re.pertes[0] == 30 && re.apres[0] == 0 && !re.terrain, JSON.stringify(re));
    // la mini-chasse a été archivée par le registre (retour 40 s après la minute du rapport)
    await mw.StockageArmee.archiver([{type : "chasse", id : 5571819, unite : unite(10), lancee : t1811 - 19 * 86400e3, retour : t1811 + 40000, fin : "rentree", terrain : 1}]);
    await mw.StockageArmee.ajouterRapports(rapports);
    let jm = journalM();
    const mc = jm.find((j) => j.id == 5571819);
    verifier("rapport rattaché à la sortie archivée : pertes et armée revenue ajoutées, pas de doublon", mc && mc.rapport == "message_901" && mc.pertes[0] == 1 && mc.apres[1] == 2 && jm.filter((j) => j.type == "chasse" && j.terrain == 1).length == 1, JSON.stringify(jm));
    verifier("rapport sans sortie connue : nouvelle entrée (attaque, chasse échouée)", jm.length == 3 && jm.find((j) => j.rapport == "message_902" && !j.id && j.cible == "lareine" && j.lieu == 3 && j.unite[1] == 40 && j.lancee === null) && jm.find((j) => j.rapport == "message_904" && j.echec), JSON.stringify(jm));
    await mw.StockageArmee.ajouterRapports(rapports);
    verifier("rapport déjà lu : ignoré", journalM().length == 3);
    // l'attaque est archivée par le registre après la lecture du rapport : l'entrée du rapport est complétée
    await mw.StockageArmee.archiver([{type : "attaque", id : 777, unite : unite(500, 40), lancee : t1811, retour : new Date("2026-12-13T19:05:00+01:00").getTime() + 70000, fin : "rentree", cible : "lareine", lieu : 3}]);
    jm = journalM();
    verifier("sortie archivée après son rapport : fusionnée avec l'entrée du rapport", jm.length == 3 && jm.find((j) => j.rapport == "message_902").id == 777 && jm.find((j) => j.id == 777).lancee == t1811, JSON.stringify(jm.filter((j) => j.type == "attaque")));
    // composition différente : ce n'est pas la même sortie
    await mw.StockageArmee.archiver([{type : "chasse", id : 5571900, unite : unite(99), lancee : 1, retour : t1811 - 24 * 3600e3 + 30000, fin : "rentree"}]);
    await mw.StockageArmee.ajouterRapports([{...rc, rapport : "message_905", date : t1811 - 24 * 3600e3, terrain : undefined}]);
    jm = journalM();
    verifier("composition différente : rapport non rattaché", jm.find((j) => j.id == 5571900).rapport === undefined && jm.find((j) => j.rapport == "message_905" && !j.id), JSON.stringify(jm.slice(-2)));
    // le rapport complète une sortie restée sans composition
    await mw.StockageArmee.archiver([{type : "chasse", id : 5571950, unite : null, lancee : 1, retour : t1811 + 3 * 3600e3 + 20000, fin : "rentree", terrain : 2000000}]);
    await mw.StockageArmee.ajouterRapports([{...rc, rapport : "message_906", date : t1811 + 3 * 3600e3, terrain : 2000000, unite : unite(250000), pertes : unite(1200), apres : unite(248800)}]);
    verifier("sortie sans composition : composition reprise du rapport", journalM().find((j) => j.id == 5571950).unite[0] == 250000 && journalM().find((j) => j.id == 5571950).pertes[0] == 1200);
    // le même rapport relu sous un autre identifiant (réinstallation, import) : pas de seconde ligne
    const avantRelu = journalM().length;
    await mw.StockageArmee.ajouterRapports([{...rc, rapport : "message_906_relu", date : t1811 + 3 * 3600e3 + 60000, terrain : 2000000, unite : unite(250000), pertes : unite(1200), apres : unite(248800)}]);
    verifier("rapport relu sous un autre identifiant : pas de doublon", journalM().length === avantRelu, JSON.stringify(journalM().length));
    // doublons déjà enregistrés : écartés à la lecture ; une vraie autre sortie (pertes différentes) est gardée
    const doublon = {type : "chasse", id : null, unite : unite(250000), lancee : null, retour : t1811 + 3 * 3600e3 + 60000, fin : "rentree", terrain : 2000000, rapport : "message_ancien", pertes : unite(1200)},
        autre = {...doublon, rapport : "message_autre", pertes : unite(900)};
    const nettoye = mw.StockageArmee.sansDoublons([...journalM(), doublon, autre]);
    const memeNumero = mw.StockageArmee.sansDoublons([{type : "chasse", id : 12, lancee : 5, retour : 1000, rapport : "message_2631274", pertes : unite(85)}, {type : "chasse", id : null, lancee : null, retour : 1000 + 3600e3, rapport : "message_2631274"}]);
    verifier("journal doublé par un import : la ligne du rapport seul, de même numéro, est écartée", memeNumero.length === 1 && memeNumero[0].id === 12, JSON.stringify(memeNumero));
    // grand journal (3 000 sorties) et 200 rapports lus : rapide (la comparaison de chaque entrée à toutes les autres prenait plus d'une minute ; seuil large pour les machines lentes)
    const grand = Array.from({length : 3000}, (_, i) => ({type : "chasse", rapport : "g" + i, retour : 1e12 + i * 3600e3, unite : unite(i + 1), terrain : i, pertes : unite(1)}));
    const debut = Date.now();
    const grandNettoye = mw.StockageArmee.sansDoublons(grand);
    for(let k = 0; k < 200; k++) mw.StockageArmee.dejaRapportee({type : "chasse", rapport : "n" + k, retour : 1, unite : unite(1), pertes : unite(2)}, grand);
    const dejaVu = mw.StockageArmee.dejaRapportee({type : "chasse", rapport : "autre", retour : 1e12 + 5 * 3600e3 + 60000, unite : unite(6), terrain : 5, pertes : unite(1)}, grand);
    verifier("journal de 3 000 sorties : dédoublonnage et 200 rapports en quelques secondes au plus, rapport déjà connu reconnu",
        Date.now() - debut < 5000 && grandNettoye.length === 3000 && dejaVu, (Date.now() - debut) + " ms");
    verifier("journal déjà doublé : l'entrée du rapport en double est écartée, une sortie aux pertes différentes reste",
        nettoye.length === avantRelu + 1 && !nettoye.some((j) => j.rapport === "message_ancien") && nettoye.some((j) => j.rapport === "message_autre"), JSON.stringify(nettoye.length));

    // intégration : la lecture d'une conversation par l'analyse de la messagerie alimente le journal
    mw.localStorage.removeItem(CLEM);
    mw.AnalyseMessagerie._requete = () => Promise.resolve(`<html><body>${conversation}</body></html>`);
    await new mw.AnalyseMessagerie().recupererDetailMessage("id_55");
    await pause(30);
    verifier("analyse de la messagerie : rapports versés au journal de l'armée", journalM().length == 3 && journalM().every((j) => j.pertes), JSON.stringify(journalM().map((j) => j.rapport)));
    // journal non enregistré ou rapports illisibles : la conversation est signalée à relire (false)
    const ajouterRapports = mw.StockageArmee.ajouterRapports, lireRapports = mw.AnalyseMessagerie.rapportsArmee;
    mw.StockageArmee.ajouterRapports = () => Promise.resolve(false);
    const echecEcriture = await new mw.AnalyseMessagerie().recupererDetailMessage("id_55");
    mw.StockageArmee.ajouterRapports = ajouterRapports;
    mw.AnalyseMessagerie.rapportsArmee = () => { throw new Error("classe absente"); };
    const echecLecture = await new mw.AnalyseMessagerie().recupererDetailMessage("id_55");
    mw.AnalyseMessagerie.rapportsArmee = lireRapports;
    const reussite = await new mw.AnalyseMessagerie().recupererDetailMessage("id_55");
    verifier("journal non enregistré ou rapports illisibles : conversation à relire", echecEcriture === false && echecLecture === false && reussite === undefined, [echecEcriture, echecLecture, reussite].join());
    let ecritureRatee = null;
    const set = mw.chrome.storage.local.set;
    mw.chrome.storage.local.set = () => Promise.reject(new Error("quota"));
    ecritureRatee = await mw.StockageArmee.ajouterRapports([{...rc, rapport : "message_999", date : t1811 + 9 * 86400e3}]);
    mw.chrome.storage.local.set = set;
    verifier("échec d'écriture du stockage : ajouterRapports renvoie false, la file continue", ecritureRatee === false && (await mw.StockageArmee.ajouterRapports([])) === true);
    // page reçue sans aucun message (session expirée, maintenance) : conversation non lue, à relire
    const avertir = console.warn; console.warn = () => {};
    mw.AnalyseMessagerie._requete = () => Promise.resolve("<html><body><div class='boite_connexion_titre'>Connexion</div></body></html>");
    verifier("conversation reçue sans message (page de connexion) : à relire", (await new mw.AnalyseMessagerie().recupererDetailMessage("id_55")) === false);
    // relecture unique des conversations déjà connues
    const CONV = "allianzzz_historique_conversations", lireConv = () => JSON.parse(mw.localStorage.getItem(CONV) || "null");
    const liste = `<table id="table_liste_conversations"><tr id="conversation_55" data-type="Chasses"><td class="td_objet"><a>Vos chasseuses ont conquis</a></td></tr></table>`,
        signature = mw.Texte.empreinte(mw.$(mw.Dom.parseHtml(liste).find("tr")).text().replace(/\s+/g, " ").trim());
    mw.localStorage.setItem(CONV, JSON.stringify({55 : signature}));
    let lectures = 0;
    const lireConversation = mw.AnalyseMessagerie.prototype.recupererDetailMessage;
    mw.AnalyseMessagerie.prototype.recupererDetailMessage = async function(){ lectures++; };
    mw.localStorage.removeItem(mw.AnalyseMessagerie.CLE_RELECTURE_ARMEE);
    const a1 = new mw.AnalyseMessagerie();
    await a1._analyserListe(mw.Dom.parseHtml(liste));
    verifier("conversations lues : rien n'est retenu avant l'enregistrement de leurs entrées", lectures == 1 && !mw.localStorage.getItem(mw.AnalyseMessagerie.CLE_RELECTURE_ARMEE));
    a1.enregistrerConversations();
    verifier("première analyse : conversation déjà connue relue une fois pour les pertes", lectures == 1 && !!mw.localStorage.getItem(mw.AnalyseMessagerie.CLE_RELECTURE_ARMEE) && lireConv()[55] === signature);
    const a2 = new mw.AnalyseMessagerie();
    await a2._analyserListe(mw.Dom.parseHtml(liste)); a2.enregistrerConversations();
    verifier("analyses suivantes : conversation connue non relue", lectures == 1);
    // page reçue sans liste : erreur, les conversations retenues ne sont pas effacées
    let refus = null;
    try{ await new mw.AnalyseMessagerie()._analyserListe(mw.Dom.parseHtml("<html><body>Connexion</body></html>")); }catch(e){ refus = e; }
    verifier("liste des conversations absente : erreur, conversations retenues gardées", refus && lireConv()[55] === signature, JSON.stringify(lireConv()));
    mw.AnalyseMessagerie._requete = () => Promise.resolve("<html><body>Connexion</body></html>");
    refus = null;
    try{ await new mw.AnalyseMessagerie().analyserMessagerie(true); }catch(e){ refus = e; }
    const prochaine = Number(mw.localStorage.getItem("allianzzz_historique_derniereAnalyse")) + mw.AnalyseMessagerie.DELAI_ANALYSE - Date.now();
    verifier("analyse échouée : nouvel essai dans 5 minutes, pas 15", refus && prochaine > 4 * 60e3 && prochaine <= 5 * 60e3, prochaine);
    // historique TDC non enregistré (stockage de l'extension indisponible) : ses conversations ne sont pas retenues
    mw.AnalyseMessagerie._requete = () => Promise.resolve(`<html><body>${liste}</body></html>`);
    mw.AnalyseMessagerie.prototype.recupererDetailMessage = async function(){ this._entrees.message_1 = {type : "chasse", date : "2026-12-13T18:11:00.000Z", qte : 10}; };
    mw.localStorage.setItem(CONV, "{}");
    const ecrireHisto = mw.StockageHistorique.ecrire;
    mw.StockageHistorique.ecrire = () => Promise.reject(new Error("contexte d'extension invalidé"));
    await new mw.Historique().analyserMessagerie(true);
    verifier("historique non enregistré : conversation non retenue (relue au prochain essai)", JSON.stringify(lireConv()) === "{}", JSON.stringify(lireConv()));
    mw.StockageHistorique.ecrire = ecrireHisto;
    await new mw.Historique().analyserMessagerie(true);
    const histoS4 = JSON.parse(mw.localStorage.getItem("chrome:allianzzz_historique_S4") || "{}");
    verifier("historique enregistré : entrée gardée, puis conversation retenue", lireConv()[55] === signature && !!histoS4.message_1, JSON.stringify([lireConv(), Object.keys(histoS4)]));
    mw.AnalyseMessagerie.prototype.recupererDetailMessage = lireConversation;
    console.warn = avertir;

    // affichage
    const jAff = journalM();
    mw.$("body").append("<div id='j'></div>");
    mw.$("#j").html(mw.VueArmee.journal(jAff));
    const txtJ = mw.$("#j").text().replace(/\s+/g, " ");
    verifier("journal : colonne Pertes, chasse échouée signalée", /Pertes/.test(txtJ) && /−1 JSN/.test(txtJ) && /−120 JSN/.test(txtJ) && /−30 JSN \(échec\)/.test(txtJ), txtJ.slice(0, 500));
    verifier("journal : armée revenue au survol des pertes", /Armée revenue : 7 JSN, 2 SN/.test(mw.$("#j .o_ar_perte").first().attr("title") + mw.$("#j .o_ar_perte").map((i, e) => e.title).get().join("|")));
    mw.$("#j").html(mw.VueArmee.bilanPertes(jAff));
    const txtB = mw.$("#j").text().replace(/\s+/g, " ");
    verifier("bilan des pertes : chasses (2 rapports, 31 JSN) et attaques (1 rapport, 120 JSN)", /Chasses \(2 rapports\)\s*31/.test(txtB) && /Attaques \(1 rapport\)\s*120/.test(txtB), txtB);
    verifier("bilan vide sans rapport lu", mw.VueArmee.bilanPertes([{type : "chasse"}]) === "");

    console.log(`${ok} OK, ${ko} KO`);
    process.exit(0);
})().catch((e) => { console.error(e); console.log(`${ok} OK, ${ko + 1} KO`); process.exit(1); });

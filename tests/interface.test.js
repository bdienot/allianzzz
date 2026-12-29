// Tests : composants d'interface sans bibliothèque (js/commun/Interface.js) — notifications, infobulles,
// autocomplétion, onglets, déplacement et effets des boîtes.
const {JSDOM} = require("jsdom"), fs = require("fs"), path = require("path");
const repo = process.argv[2] || path.join(__dirname, "..");
let ok = 0, ko = 0;
const verifier = (nom, cond, info) => { cond ? ok++ : ko++; console.log((cond ? "OK  " : "KO  ") + nom + (!cond && info !== undefined ? "\n   -> " + info : "")); };
const lire = (f) => fs.readFileSync(path.join(repo, f), "utf8");
const attendre = (ms = 0) => new Promise((r) => setTimeout(r, ms));

const fenetre = () => {
    const w = new JSDOM("<!DOCTYPE html><body></body>", {runScripts : "outside-only", url : "https://s1.fourmizzz.fr/Reine.php", pretendToBeVisual : true}).window;
    w.matchMedia = () => ({matches : !!w.telephone, addEventListener(){}});
    w.eval(lire("js/lib/jquery.min.js"));
    w.eval(lire("js/donnees/constantes.js").replace(/chrome\.runtime\.getURL\([^)]*\)/g, '""') + lire("js/commun/Interface.js")
        + "\nwindow.Toast = Toast; window.Infobulle = Infobulle; window.Autocompletion = Autocompletion; window.Onglets = Onglets; window.Deplacement = Deplacement; window.Effet = Effet; window.EFFET = EFFET; window.TOAST_SUCCESS = TOAST_SUCCESS; window.TOAST_ERROR = TOAST_ERROR;");
    return w;
};

(async () => {
    /* ---- notifications ---- */
    {
        const w = fenetre(), $ = w.jQuery;
        w.Toast.afficher({...w.TOAST_SUCCESS, text : "Demande <b>publiée</b>.", hideAfter : 30});
        const t = $("#o_toasts .o_toast");
        verifier("notification : zone créée, type, titre en texte, contenu HTML", t.length === 1 && t.hasClass("o_toast_success") && t.find("h2").text() === "Succès" && t.find(".o_toastTexte b").text() === "publiée" && t.attr("role") === "status");
        w.Toast.afficher({heading : "<i>x</i>", text : ["un", "deux &amp; trois"], icon : "error", hideAfter : false});
        const t2 = $("#o_toasts .o_toast").last();
        verifier("notification : titre jamais interprété, liste à puces, erreur annoncée", t2.find("h2").text() === "<i>x</i>" && t2.find("li").length === 2 && t2.find("li").eq(1).text() === "deux & trois" && t2.attr("role") === "alert");
        w.Toast.afficher({text : "y", icon : "inconnu"});
        verifier("notification : type inconnu affiché comme information", $("#o_toasts .o_toast").last().hasClass("o_toast_info"));
        await attendre(30 + w.Toast.DUREE_SORTIE + 50);
        verifier("notification : retirée après sa durée, celle sans durée reste", $("#o_toasts .o_toast_success").length === 0 && $("#o_toasts .o_toast_error").length === 1);
        $("#o_toasts .o_toast_error .o_toastFermer").trigger("click");
        await attendre(w.Toast.DUREE_SORTIE + 50);
        verifier("notification : bouton de fermeture", $("#o_toasts .o_toast_error").length === 0);
        verifier("constantes : plus d'options propres à jquery-toast", !("position" in w.TOAST_SUCCESS) && !("showHideTransition" in w.TOAST_ERROR));
    }

    /* ---- infobulles ---- */
    {
        const w = fenetre(), $ = w.jQuery;
        $("body").append("<span id='a' title='Aide &lt;b&gt;gras&lt;/b&gt;'>a</span><span id='b'>b</span><span id='c' title=''>c</span>");
        w.Infobulle.attacher("#a");
        verifier("infobulle : title retiré (pas de bulle du navigateur en plus)", $("#a").attr("title") === undefined);
        $("#a").trigger("mouseenter");
        const bulle = () => $("#" + $("#a").attr("aria-describedby"));
        verifier("infobulle : ouverte au survol, contenu HTML du title, reliée à l'élément", bulle().length === 1 && bulle().find("b").text() === "gras" && bulle().attr("role") === "tooltip" && bulle().hasClass("o_infobulle_droite"));
        $("#a").attr("title", "Nouveau texte");
        $("#a").trigger("mouseleave").trigger("mouseenter");
        verifier("infobulle : title modifié depuis repris à l'ouverture suivante", bulle().text() === "Nouveau texte" && $(".o_infobulle").length === 1);
        $("#a").trigger("mouseleave");
        verifier("infobulle : fermée quand la souris part", $(".o_infobulle").length === 0 && $("#a").attr("aria-describedby") === undefined);
        w.Infobulle.attacher("#b", {contenu : "<table><tr><td>1</td></tr></table>", claire : true, ouverte : true, fixe : true, position : "dessus"});
        const bb = $("#" + $("#b").attr("aria-describedby"));
        verifier("infobulle : ouverte tout de suite, claire, côté demandé", bb.length === 1 && bb.hasClass("o_infobulleClaire") && bb.find("td").text() === "1");
        $("#b").trigger("mouseleave");
        w.Infobulle.attacher("#b", {contenu : "mise à jour"});
        verifier("infobulle fixe : reste ouverte, contenu mis à jour sans doublon", $("#" + $("#b").attr("aria-describedby")).text() === "mise à jour" && $(".o_infobulle").length === 1);
        $("body").append("<span id='e' title='éphémère'>e</span><span id='f' title='suivante'>f</span>");
        w.Infobulle.attacher("#e, #f");
        $("#e").trigger("mouseenter").remove();
        $("#f").trigger("mouseenter");
        verifier("infobulle : bulle d'un élément retiré de la page fermée à l'ouverture suivante", $(".o_infobulle").filter((i, b) => b.textContent === "éphémère").length === 0);
        $("#f").trigger("mouseleave");
        w.Infobulle.attacher("#c");
        $("#c").trigger("mouseenter");
        verifier("infobulle : rien sans contenu", $("#c").attr("aria-describedby") === undefined && $(".o_infobulle").length === 1);
    }

    /* ---- autocomplétion ---- */
    {
        const w = fenetre(), $ = w.jQuery, choisis = [], termes = [];
        $("body").append("<input id='r'/>");
        w.Autocompletion.attacher("#r", {
            source : (terme) => { termes.push(terme); return Promise.resolve([{value : "Alpha", url : "a"}, {value : "Alpine<b>", label : "Alpine <b>", url : "b"}]); },
            choisir : (s) => choisis.push(s.url)
        });
        w.Autocompletion.attacher("#r", {source : () => [], choisir : () => choisis.push("double")});
        const saisir = async (texte) => { $("#r").val(texte)[0].dispatchEvent(new w.Event("input")); await attendre(); };
        await saisir("Al");
        verifier("autocomplétion : rien avant 3 caractères", termes.length === 0 && $("#r_suggestions").prop("hidden"));
        await saisir("Alp");
        const li = $("#r_suggestions li");
        verifier("autocomplétion : suggestions affichées en texte, champ relié", termes.join() === "Alp" && li.length === 2 && li.eq(1).text() === "Alpine <b>" && !$("#r_suggestions").prop("hidden") && $("#r").attr("aria-expanded") === "true");
        const touche = (key) => $("#r")[0].dispatchEvent(new w.KeyboardEvent("keydown", {key, bubbles : true}));
        touche("ArrowDown"); touche("ArrowDown");
        verifier("autocomplétion : flèches", li.eq(1).hasClass("o_actif") && $("#r").attr("aria-activedescendant") === "r_suggestions_1");
        touche("Enter");
        verifier("autocomplétion : Entrée choisit (une seule fois), remplit le champ et ferme", choisis.join() === "b" && $("#r").val() === "Alpine<b>" && $("#r_suggestions").prop("hidden"));
        await saisir("Alph");
        $("#r_suggestions li").eq(0)[0].dispatchEvent(new w.MouseEvent("mousedown", {bubbles : true, cancelable : true}));
        verifier("autocomplétion : clic sur une suggestion", choisis.join() === "b,a" && $("#r").val() === "Alpha");
        await saisir("Alph"); touche("Escape");
        verifier("autocomplétion : Échap ferme", $("#r_suggestions").prop("hidden") && $("#r_suggestions li").length === 0);
        let resoudre;
        w.Autocompletion.attacher($("<input id='lent'/>").appendTo("body"), {source : (t) => new Promise((r) => { if(t === "aaa") resoudre = r; else r([{value : "bbb"}]); })});
        $("#lent").val("aaa")[0].dispatchEvent(new w.Event("input")); await attendre();
        $("#lent").val("bbbb")[0].dispatchEvent(new w.Event("input")); await attendre();
        resoudre([{value : "ancienne"}]); await attendre();
        verifier("autocomplétion : une réponse arrivée en retard n'écrase pas la plus récente", $("#lent_suggestions li").text() === "bbb");
    }

    /* ---- onglets ---- */
    {
        const w = fenetre(), $ = w.jQuery;
        $("body").append("<div id='t'><ul><li><a href='#p1'>Un</a></li><li><a href='#p2'>Deux</a></li></ul><div id='p1'>1</div><div id='p2'>2</div></div>");
        w.Onglets.creer("#t");
        verifier("onglets : premier ouvert, rôles posés", !$("#p1").prop("hidden") && $("#p2").prop("hidden") && $("#t li").eq(0).hasClass("o_ongletActif") && $("#t ul").attr("role") === "tablist" && $("#p2").attr("role") === "tabpanel");
        const clic = new w.MouseEvent("click", {bubbles : true, cancelable : true});
        $("#t a").eq(1)[0].dispatchEvent(clic);
        verifier("onglets : clic change de panneau, sans suivre le lien", $("#p1").prop("hidden") && !$("#p2").prop("hidden") && clic.defaultPrevented && w.location.hash === "");
        $("#t a").eq(1)[0].dispatchEvent(new w.KeyboardEvent("keydown", {key : "ArrowRight", bubbles : true}));
        verifier("onglets : flèches du clavier (en boucle)", !$("#p1").prop("hidden") && $("#t a").eq(0).attr("aria-selected") === "true");
    }

    /* ---- déplacement et effets ---- */
    {
        const w = fenetre(), $ = w.jQuery;
        $("body").append("<div id='d1' class='o_content' style='position:fixed;left:10px;top:10px;z-index:30010'><span class='o_titre'>T</span></div><div id='d2' class='o_content' style='z-index:30012'></div>");
        let parti = 0;
        w.Deplacement.activer($("#d1"), ".o_titre", () => parti++);
        const pointeur = (type, cible, x, y) => cible.dispatchEvent(Object.assign(new w.MouseEvent(type, {bubbles : true, cancelable : true, clientX : x, clientY : y, button : 0})));
        $("#d1")[0].getBoundingClientRect = () => ({left : 10, top : 10, width : 100, height : 50, right : 110, bottom : 60});
        pointeur("pointerdown", $("#d1 .o_titre")[0], 20, 20);
        pointeur("pointermove", w.document, 70, 120);
        pointeur("pointermove", w.document, 80, 130);
        pointeur("pointerup", w.document, 80, 130);
        pointeur("pointermove", w.document, 300, 300);
        verifier("déplacement : suit le pointeur, s'arrête au relâchement, passe devant les autres boîtes", $("#d1")[0].style.left === "70px" && $("#d1")[0].style.top === "120px" && parti === 1 && $("#d1")[0].style.zIndex === "30013");
        w.telephone = true;
        pointeur("pointerdown", $("#d1 .o_titre")[0], 20, 20);
        pointeur("pointermove", w.document, 200, 200);
        pointeur("pointerup", w.document, 200, 200);
        verifier("déplacement : aucun sur téléphone, où la boîte prend la largeur de l'écran", $("#d1")[0].style.left === "70px" && parti === 1);
        w.telephone = false;
        let fin = 0;
        w.Effet.afficher($("#d2").hide(), 6, () => fin++);
        verifier("effet sans animation du navigateur (jsdom) : affiché tout de suite, fin appelée", $("#d2").css("display") !== "none" && fin === 1);
        w.Effet.masquer("#d2", 3, () => fin++);
        verifier("effet : masqué, fin appelée", $("#d2").css("display") === "none" && fin === 2);
        verifier("effets : une animation par nom de la liste des préférences (sauf « Aucun »)", w.Effet.IMAGES.length === w.EFFET.length && w.Effet.IMAGES[0] === null && w.Effet.IMAGES.slice(1).every((i) => Array.isArray(i) && i.length >= 2));
        // navigateur : animation jouée à l'endroit pour l'apparition, à l'envers pour la disparition
        const joues = [];
        $("#d2")[0].getAnimations = () => [];
        $("#d2")[0].animate = (images, options) => { const a = {onfinish : null, oncancel : null}; joues.push([images, options.direction, options.duration, a]); return a; };
        let cache = false;
        $("#d2").show();
        w.Effet.masquer("#d2", 6, () => { cache = true; }, 250);
        verifier("effet : disparition à l'envers, durée demandée, élément caché à la fin seulement", joues[0][1] === "reverse" && joues[0][2] === 250 && !cache && $("#d2").css("display") !== "none");
        joues[0][3].onfinish();
        verifier("effet : fin de l'animation", cache && $("#d2").css("display") === "none");
    }

    console.log(`\n${ok} OK, ${ko} KO`);
    process.exit(ko ? 1 : 0);
})().catch((e) => { console.log("KO  exception : " + (e.stack || e)); process.exit(1); });

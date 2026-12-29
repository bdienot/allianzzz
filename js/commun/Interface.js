/*
 * commun/Interface.js
 * Composants d'interface d'Allianzzz, sans bibliothèque (remplacent jQuery UI et jquery-toast) : notifications,
 * infobulles, autocomplétion, onglets, déplacement des boîtes et effets d'apparition et de disparition.
 * Tous les éléments créés portent le préfixe « o_ » ; leur style est dans css/allianzzz.css (section 5).
 **********************************************************************/

/**
* Notifications en haut à droite de l'écran.
* options : {heading (titre, texte brut), text (HTML déjà échappé par l'appelant, ou liste de tels textes),
*            icon (success|error|warning|info),
*            hideAfter (durée d'affichage en ms, false : jusqu'à la fermeture)}
*
* @class Toast
*/
class Toast
{
    /**
    * Affiche une notification.
    *
    * @static
    * @param {Object} options voir la description de la classe (TOAST_SUCCESS, TOAST_ERROR… en donnent les valeurs)
    * @return {HTMLElement} la notification
    */
    static afficher(options = {})
    {
        let zone = document.getElementById("o_toasts");
        if(!zone){
            zone = document.createElement("div");
            zone.id = "o_toasts";
            document.body.appendChild(zone);
        }
        const type = Toast.TYPES.includes(options.icon) ? options.icon : "info",
            toast = document.createElement("div"), fermer = document.createElement("button"), texte = document.createElement("div");
        toast.className = "o_toast";
        toast.classList.add(`o_toast_${type}`);
        toast.setAttribute("role", type === "error" ? "alert" : "status");
        fermer.type = "button";
        fermer.className = "o_toastFermer";
        fermer.setAttribute("aria-label", "Fermer");
        fermer.textContent = "×";
        toast.appendChild(fermer);
        if(options.heading){
            const titre = document.createElement("h2");
            titre.textContent = options.heading;
            toast.appendChild(titre);
        }
        texte.className = "o_toastTexte";
        // une liste de textes devient une liste à puces
        texte.innerHTML = Array.isArray(options.text) ? `<ul>${options.text.map((t) => `<li>${t}</li>`).join("")}</ul>`
            : (options.text == null ? "" : String(options.text));
        toast.appendChild(texte);
        zone.appendChild(toast);
        const retirer = () => {
            if(toast.classList.contains("o_toastSortie")) return;
            toast.classList.add("o_toastSortie");
            setTimeout(() => toast.remove(), Toast.DUREE_SORTIE);
        };
        fermer.addEventListener("click", retirer);
        const duree = options.hideAfter === undefined ? Toast.DUREE : options.hideAfter;
        if(typeof duree === "number" && duree > 0) setTimeout(retirer, duree);
        return toast;
    }
}
Toast.TYPES = ["success", "error", "warning", "info"];
Toast.DUREE = 3500;
Toast.DUREE_SORTIE = 300;

/**
* Infobulles (contenu HTML) placées à côté de leur élément, du côté opposé si la place manque à l'écran.
* Sans contenu donné, c'est l'attribut title de l'élément (lu à chaque ouverture, puis retiré pour que le navigateur
* n'affiche pas aussi sa propre bulle).
*
* @class Infobulle
*/
class Infobulle
{
    /**
    * Attache (ou met à jour) l'infobulle d'éléments.
    *
    * @static
    * @param {jQuery|String|HTMLElement} elements
    * @param {Object} options {contenu (HTML ou fonction(élément) qui le renvoie), position (droite|gauche|dessus|dessous),
    *                          claire (fond clair), ouverte (ouverte tout de suite), fixe (reste ouverte quand la souris part)}
    * @return {jQuery} les éléments
    */
    static attacher(elements, options = {})
    {
        return $(elements).each((i, elt) => {
            let etat = Infobulle._etats.get(elt);
            if(!etat){
                etat = {options : {...Infobulle.DEFAUT}, titre : "", bulle : null};
                Infobulle._etats.set(elt, etat);
                $(elt).on("mouseenter.o_infobulle focusin.o_infobulle", () => Infobulle.ouvrir(elt))
                    .on("mouseleave.o_infobulle focusout.o_infobulle", () => { if(!etat.options.fixe) Infobulle.fermer(elt); });
            }
            etat.options = {...etat.options, ...options};
            Infobulle._lireTitre(elt, etat);
            if(etat.options.ouverte || (etat.bulle && etat.bulle.isConnected)) Infobulle.ouvrir(elt);
        });
    }
    /**
    * Ouvre (ou redessine) l'infobulle d'un élément.
    *
    * @static
    */
    static ouvrir(elt)
    {
        const etat = Infobulle._etats.get(elt);
        if(!etat) return;
        // bulles restées ouvertes d'éléments retirés de la page entre-temps (boîte redessinée…)
        for(const autre of Infobulle._ouvertes) if(!autre.isConnected) Infobulle.fermer(autre);
        Infobulle._lireTitre(elt, etat);
        const contenu = typeof etat.options.contenu === "function" ? etat.options.contenu(elt) : (etat.options.contenu != null ? etat.options.contenu : etat.titre);
        if(contenu == null || contenu === ""){
            Infobulle.fermer(elt);
            return;
        }
        if(!etat.bulle){
            etat.bulle = document.createElement("div");
            etat.bulle.id = "o_infobulle" + (++Infobulle._numero);
            etat.bulle.setAttribute("role", "tooltip");
        }
        etat.bulle.innerHTML = String(contenu);
        if(!etat.bulle.isConnected) document.body.appendChild(etat.bulle);
        elt.setAttribute("aria-describedby", etat.bulle.id);
        Infobulle._ouvertes.add(elt);
        Infobulle._placer(elt, etat);
    }
    /**
    * Ferme l'infobulle d'un élément.
    *
    * @static
    */
    static fermer(elt)
    {
        const etat = Infobulle._etats.get(elt);
        if(!etat || !etat.bulle) return;
        etat.bulle.remove();
        Infobulle._ouvertes.delete(elt);
        elt.removeAttribute("aria-describedby");
    }
    /**
    * Titre de l'élément repris comme contenu (il a pu changer depuis la dernière ouverture), puis retiré.
    *
    * @private
    */
    static _lireTitre(elt, etat)
    {
        const titre = elt.getAttribute("title");
        if(titre === null) return;
        if(titre !== "") etat.titre = titre;
        elt.removeAttribute("title");
    }
    /**
    * Place la bulle du côté demandé, du côté opposé si elle déborderait de l'écran, et toujours dans l'écran.
    *
    * @private
    */
    static _placer(elt, etat)
    {
        const bulle = etat.bulle, ecart = 10, oppose = {droite : "gauche", gauche : "droite", dessus : "dessous", dessous : "dessus"};
        let cote = oppose[etat.options.position] ? etat.options.position : "droite";
        bulle.className = "o_infobulle" + (etat.options.claire ? " o_infobulleClaire" : "");
        // mesurée en haut à gauche : sa largeur ne dépend pas de sa place précédente
        bulle.style.left = bulle.style.top = "0px";
        const r = elt.getBoundingClientRect(), b = bulle.getBoundingClientRect(),
            largeur = document.documentElement.clientWidth || window.innerWidth, hauteur = window.innerHeight;
        const calculer = (c) => ({
            droite : [r.right + ecart, r.top + r.height / 2 - b.height / 2],
            gauche : [r.left - ecart - b.width, r.top + r.height / 2 - b.height / 2],
            dessus : [r.left + r.width / 2 - b.width / 2, r.top - ecart - b.height],
            dessous : [r.left + r.width / 2 - b.width / 2, r.bottom + ecart]
        })[c];
        const deborde = ([x, y]) => x < 0 || y < 0 || x + b.width > largeur || y + b.height > hauteur;
        if(deborde(calculer(cote)) && !deborde(calculer(oppose[cote]))) cote = oppose[cote];
        let [x, y] = calculer(cote);
        x = Math.max(0, Math.min(x, largeur - b.width));
        y = Math.max(0, Math.min(y, hauteur - b.height));
        bulle.classList.add(`o_infobulle_${cote}`);
        bulle.style.left = (x + window.scrollX) + "px";
        bulle.style.top = (y + window.scrollY) + "px";
    }
}
Infobulle.DEFAUT = {contenu : null, position : "droite", claire : false, ouverte : false, fixe : false};
Infobulle._etats = new WeakMap();
Infobulle._ouvertes = new Set();
Infobulle._numero = 0;

/**
* Liste de suggestions sous un champ de saisie, remplie au fil de la frappe.
* Les suggestions sont des objets {value (texte mis dans le champ), label (texte affiché, value par défaut), …}.
*
* @class Autocompletion
*/
class Autocompletion
{
    /**
    * @static
    * @param {jQuery|String|HTMLElement} champ
    * @param {Object} options {source (fonction(terme) qui renvoie les suggestions ou leur promesse),
    *                          minimum (nombre de caractères avant de chercher, 3), choisir (fonction(suggestion) appelée au choix)}
    */
    static attacher(champ, {source, minimum = 3, choisir = null})
    {
        const input = $(champ)[0];
        if(!input || input.dataset.oAutocompletion) return;
        input.dataset.oAutocompletion = "1";
        const id = (input.id || "o_champ" + (++Autocompletion._numero)) + "_suggestions",
            $liste = $(`<ul class="o_autocompletion" role="listbox" hidden></ul>`).attr("id", id).appendTo("body");
        $(input).attr({autocomplete : "off", role : "combobox", "aria-autocomplete" : "list", "aria-expanded" : "false", "aria-controls" : id});
        let suggestions = [], actif = -1, demande = 0;
        const fermer = () => {
            $liste.prop("hidden", true).empty();
            suggestions = [];
            actif = -1;
            $(input).attr("aria-expanded", "false").removeAttr("aria-activedescendant");
        };
        const surligner = (rang) => {
            actif = rang;
            $liste.children().each((i, li) => { li.classList.toggle("o_actif", i === rang); });
            if(rang >= 0) input.setAttribute("aria-activedescendant", id + "_" + rang);
        };
        const valider = (rang) => {
            const suggestion = suggestions[rang];
            if(!suggestion) return;
            input.value = suggestion.value;
            fermer();
            if(choisir) choisir(suggestion);
        };
        $(input).on("input.o_autocompletion", () => {
            const terme = input.value.trim(), numero = ++demande;
            if(terme.length < minimum){
                fermer();
                return;
            }
            Promise.resolve().then(() => source(terme)).then((resultat) => {
                if(numero !== demande) return;
                suggestions = Array.isArray(resultat) ? resultat : [];
                if(!suggestions.length){
                    fermer();
                    return;
                }
                $liste.empty().append(suggestions.map((s, i) => $("<li role='option'></li>").attr("id", id + "_" + i).text(s.label || s.value)
                    // mousedown (et non click) : le champ garde le focus, la liste n'est pas fermée avant le choix
                    .on("mousedown", (e) => { e.preventDefault(); valider(i); })));
                const r = input.getBoundingClientRect();
                $liste.css({left : r.left + window.scrollX, top : r.bottom + window.scrollY, minWidth : r.width}).prop("hidden", false);
                input.setAttribute("aria-expanded", "true");
                actif = -1;
            }, () => { if(numero === demande) fermer(); });
        }).on("keydown.o_autocompletion", (e) => {
            if($liste.prop("hidden")) return;
            if(e.key === "ArrowDown"){
                e.preventDefault();
                surligner((actif + 1) % suggestions.length);
            }else if(e.key === "ArrowUp"){
                e.preventDefault();
                surligner(actif <= 0 ? suggestions.length - 1 : actif - 1);
            }else if(e.key === "Enter" && actif >= 0){
                e.preventDefault();
                valider(actif);
            }else if(e.key === "Escape")
                fermer();
        }).on("blur.o_autocompletion", () => {
            demande++;
            fermer();
        });
    }
}
Autocompletion._numero = 0;

/**
* Onglets : <racine><ul><li><a href="#panneau">…</a></li>…</ul><div id="panneau">…</div>…</racine>.
*
* @class Onglets
*/
class Onglets
{
    /**
    * @static
    * @param {jQuery|String|HTMLElement} racine
    * @param {Integer} actif rang de l'onglet ouvert au départ
    * @return {jQuery} la racine
    */
    static creer(racine, actif = 0)
    {
        const $racine = $(racine).addClass("o_onglets"), $liens = $racine.find("> ul > li > a[href^='#']");
        $racine.find("> ul").addClass("o_ongletsNav").attr("role", "tablist");
        const panneau = (lien) => document.getElementById(lien.getAttribute("href").slice(1));
        const activer = (rang, focus = false) => $liens.each((i, lien) => {
            const ouvert = i === rang;
            $(lien).attr({"aria-selected" : String(ouvert), tabindex : ouvert ? "0" : "-1"}).parent().toggleClass("o_ongletActif", ouvert);
            const p = panneau(lien);
            if(p) p.hidden = !ouvert;
            if(ouvert && focus) lien.focus();
        });
        $liens.each((i, lien) => {
            const p = panneau(lien);
            $(lien).attr({role : "tab", id : lien.id || (p ? p.id + "_onglet" : "")});
            if(p) $(p).addClass("o_ongletPanneau").attr({role : "tabpanel", "aria-labelledby" : lien.id});
        }).on("click.o_onglets", (e) => {
            e.preventDefault();
            activer($liens.index(e.currentTarget));
        }).on("keydown.o_onglets", (e) => {
            const rang = $liens.index(e.currentTarget), nb = $liens.length;
            if(e.key === "ArrowRight") activer((rang + 1) % nb, true);
            else if(e.key === "ArrowLeft") activer((rang - 1 + nb) % nb, true);
            else return;
            e.preventDefault();
        });
        activer(Math.min(Math.max(0, actif), $liens.length - 1));
        return $racine;
    }
}

/**
* Déplacement d'une boîte à la souris (ou au doigt) par sa poignée ; la boîte déplacée passe devant les autres.
*
* @class Deplacement
*/
class Deplacement
{
    /**
    * @static
    * @param {jQuery} boite élément en position fixe (left / top)
    * @param {String} poignee sélecteur de la poignée dans la boîte
    * @param {Function} debut appelée au premier mouvement
    */
    static activer(boite, poignee, debut = null)
    {
        $(boite).on("pointerdown.o_deplacement", poignee, (e) => {
            // téléphone : la boîte occupe la largeur de l'écran (css/mobile.css), rien à déplacer
            if(e.button !== 0 || window.matchMedia("(max-width: 41em)").matches) return;
            const el = $(boite)[0], rect = el.getBoundingClientRect(), depart = {x : e.clientX, y : e.clientY, left : rect.left, top : rect.top};
            let parti = false;
            e.preventDefault();
            $(document).on("pointermove.o_deplacement", (ev) => {
                if(!parti){
                    parti = true;
                    const devant = Math.max(0, ...$(".o_content").not(el).map((i, b) => parseInt(getComputedStyle(b).zIndex) || 0).get());
                    if(devant >= (parseInt(getComputedStyle(el).zIndex) || 0)) el.style.zIndex = devant + 1;
                    if(debut) debut();
                }
                el.style.left = (depart.left + ev.clientX - depart.x) + "px";
                el.style.top = Math.max(0, depart.top + ev.clientY - depart.y) + "px";
            }).on("pointerup.o_deplacement pointercancel.o_deplacement", () => $(document).off(".o_deplacement"));
        });
    }
}

/**
* Effets d'apparition et de disparition (animations du navigateur). Un effet est le rang d'un nom de la liste EFFET
* (préférences « Effet apparition / disparition des boites ») ou directement une liste d'images clés.
* Les images clés décrivent l'apparition ; la disparition les joue à l'envers.
*
* @class Effet
*/
class Effet
{
    /**
    * @static
    * @param {jQuery|HTMLElement} elt
    * @param {Integer|Array} effet
    * @param {Function} fin appelée une fois l'élément affiché
    * @param {Integer} duree en ms
    */
    static afficher(elt, effet, fin = null, duree = Effet.DUREE)
    {
        const el = $(elt)[0];
        if(!el) return;
        Effet._arreter(el);
        $(el).show();
        Effet._jouer(el, effet, "normal", duree, () => { if(fin) fin(); });
    }
    /**
    * @static
    * @param {jQuery|HTMLElement} elt
    * @param {Integer|Array} effet
    * @param {Function} fin appelée une fois l'élément caché
    * @param {Integer} duree en ms
    */
    static masquer(elt, effet, fin = null, duree = Effet.DUREE)
    {
        const el = $(elt)[0];
        if(!el) return;
        Effet._arreter(el);
        Effet._jouer(el, effet, "reverse", duree, () => {
            $(el).hide();
            if(fin) fin();
        });
    }
    /**
    * Vrai si une animation de l'élément est en cours.
    *
    * @static
    */
    static enCours(elt)
    {
        const el = $(elt)[0];
        return !!el && typeof el.getAnimations === "function" && el.getAnimations().some((a) => a.playState === "running");
    }
    /** @private */
    static _arreter(el)
    {
        if(typeof el.getAnimations === "function") el.getAnimations().forEach((a) => a.cancel());
    }
    /** @private */
    static _jouer(el, effet, sens, duree, fin)
    {
        const images = Array.isArray(effet) ? effet : Effet.IMAGES[effet];
        if(!images || typeof el.animate !== "function"){
            fin();
            return;
        }
        const animation = el.animate(images, {duration : duree, direction : sens, easing : "ease-out"});
        let termine = false;
        const terminer = () => {
            if(termine) return;
            termine = true;
            fin();
        };
        animation.onfinish = terminer;
        animation.oncancel = () => { termine = true; };
    }
}
Effet.DUREE = 400;
// images clés par rang de EFFET (0 : aucun effet)
Effet.IMAGES = [
    null,
    [{clipPath : "inset(0 0 100% 0)"}, {clipPath : "inset(0 0 0 0)"}],
    [{transform : "translateY(-60px)", opacity : 0}, {transform : "translateY(0)", opacity : 1, offset : 0.5}, {transform : "translateY(-18px)", offset : 0.7}, {transform : "translateY(0)", offset : 0.85}, {transform : "translateY(-6px)", offset : 0.93}, {transform : "translateY(0)"}],
    [{clipPath : "inset(50% 0 50% 0)"}, {clipPath : "inset(0 0 0 0)"}],
    [{transform : "translateX(-60px)", opacity : 0}, {transform : "translateX(0)", opacity : 1}],
    [{transform : "scale(1.6)", opacity : 0, filter : "blur(8px)"}, {transform : "scale(1)", opacity : 1, filter : "blur(0)"}],
    [{opacity : 0}, {opacity : 1}],
    [{transform : "scale(0.05, 0.05)"}, {transform : "scale(1, 0.05)", offset : 0.5}, {transform : "scale(1, 1)"}],
    [{filter : "brightness(1.6)", opacity : 0}, {filter : "brightness(1.6)", opacity : 1, offset : 0.3}, {filter : "brightness(1)", opacity : 1}],
    [{transform : "scale(1.5)", opacity : 0}, {transform : "scale(1)", opacity : 1}],
    [{opacity : 0}, {opacity : 1}, {opacity : 0}, {opacity : 1}, {opacity : 0}, {opacity : 1}],
    [{transform : "scale(0)"}, {transform : "scale(1)"}],
    [{transform : "translateX(0)"}, {transform : "translateX(-12px)"}, {transform : "translateX(12px)"}, {transform : "translateX(-12px)"}, {transform : "translateX(12px)"}, {transform : "translateX(0)"}],
    [{transform : "scale(0)", transformOrigin : "0 0"}, {transform : "scale(1)", transformOrigin : "0 0"}],
    [{transform : "translateX(-100%)", opacity : 0}, {transform : "translateX(0)", opacity : 1}]
];

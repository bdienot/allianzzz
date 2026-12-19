/*
 * outils/limiter-css.js
 * Limite une feuille de style de bibliothèque (thème jQuery UI, DataTables) aux éléments d'Allianzzz : chaque règle
 * ne s'applique plus que dans un élément portant la classe de portée (ou à cet élément lui-même). Sans cela, la
 * feuille restylerait les éléments du jeu et des autres extensions qui utilisent les mêmes bibliothèques.
 *
 * Usage : node outils/limiter-css.js <fichier.css> <classe de portée>
 *   node outils/limiter-css.js css/jquery-ui/jquery-ui.min.css o_ui
 *   node outils/limiter-css.js css/datatables.css o_dt
 * À relancer après le remplacement d'une de ces feuilles par une nouvelle version (le fichier est réécrit sur place).
 **********************************************************************/
const fs = require("fs");

/**
* Sélecteur limité à la portée : « .portee S » (descendant) et S dont le premier élément porte la classe de portée.
* Les classes utilitaires « .ui-helper-* » restent telles quelles : elles servent à des éléments ajoutés à <body>
* (zone lue par les lecteurs d'écran), et le jeu les définit à l'identique.
* Une règle qui ne vise que la racine du document (« :root », « html.dark ») reste telle quelle : elle ne pose que
* des variables propres à la bibliothèque.
*/
function limiterSelecteur(selecteur, portee)
{
    const s = selecteur.trim();
    if(!s || /^\.ui-helper-[\w-]+(:{1,2}[\w-]+)?$/.test(s)) return s;
    // « :root » ou « html » en tête (variables CSS, thème sombre) : la racine du document est gardée, la suite est limitée
    const racineDocument = s.match(/^(?::root|html)(?![\w-])[^\s>+~]*/);
    if(racineDocument){
        const suite = s.slice(racineDocument[0].length).trim();
        return suite ? limiterSelecteur(suite, portee).split(",").map((partie) => racineDocument[0] + " " + partie).join(",") : s;
    }
    const racine = /^[a-zA-Z*]/.test(s) ? s.replace(/^(\*|[a-zA-Z][\w-]*)/, (nom) => (nom === "*" ? "" : nom) + "." + portee) : "." + portee + s;
    return `.${portee} ${s},${racine}`;
}

/** Sépare une liste de sélecteurs sur ses virgules de premier niveau (pas celles de :not(a,b) ou [x="a,b"]). */
function separer(liste)
{
    const morceaux = [];
    let niveau = 0, guillemet = "", debut = 0;
    for(let i = 0 ; i < liste.length ; i++){
        const c = liste[i];
        if(guillemet){ if(c === guillemet) guillemet = ""; }
        else if(c === "\"" || c === "'") guillemet = c;
        else if(c === "(" || c === "[") niveau++;
        else if(c === ")" || c === "]") niveau--;
        else if(c === "," && !niveau){ morceaux.push(liste.slice(debut, i)); debut = i + 1; }
    }
    morceaux.push(liste.slice(debut));
    return morceaux;
}

/** Réécrit un bloc de règles ; les blocs @media sont parcourus, les autres règles @ sont recopiées. */
function limiter(css, portee)
{
    let sortie = "", i = 0;
    while(i < css.length){
        const ouvre = css.indexOf("{", i);
        if(ouvre < 0){ sortie += css.slice(i); break; }
        const entete = css.slice(i, ouvre);
        // fin du bloc : accolade fermante de même niveau
        let niveau = 1, j = ouvre + 1;
        for(; j < css.length && niveau ; j++){
            if(css[j] === "{") niveau++;
            else if(css[j] === "}") niveau--;
        }
        const corps = css.slice(ouvre + 1, j - 1), nom = entete.trim();
        if(/^@(media|supports)/.test(nom)) sortie += entete + "{" + limiter(corps, portee) + "}";
        else if(nom.startsWith("@")) sortie += entete + "{" + corps + "}";
        else{
            const blancs = /^\s*/.exec(entete)[0];
            sortie += blancs + separer(nom).map((s) => limiterSelecteur(s, portee)).join(",") + "{" + corps + "}";
        }
        i = j;
    }
    return sortie;
}

if(require.main === module){
    const [fichier, portee] = process.argv.slice(2);
    if(!fichier || !portee){ console.error("Usage : node outils/limiter-css.js <fichier.css> <classe de portée>"); process.exit(1); }
    const source = fs.readFileSync(fichier, "utf8");
    if(source.includes("." + portee)){ console.error(`${fichier} contient déjà « .${portee} » : feuille déjà limitée.`); process.exit(1); }
    // les commentaires (licence en tête) sont gardés ; ils ne contiennent pas d'accolade dans ces feuilles
    const commentaires = [], sans = source.replace(/\/\*[\s\S]*?\*\//g, (c) => { commentaires.push(c); return `/*§${commentaires.length - 1}§*/`; });
    const resultat = limiter(sans, portee).replace(/\/\*§(\d+)§\*\//g, (m, n) => commentaires[n]);
    fs.writeFileSync(fichier, `/* Feuille limitée aux éléments d'Allianzzz (classe « ${portee} ») par outils/limiter-css.js. */\n` + resultat);
    console.log(`${fichier} : règles limitées à « .${portee} ».`);
}
module.exports = {limiter, limiterSelecteur};

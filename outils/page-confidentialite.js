// outils/page-confidentialite.js
// Page https://allianzzz.fr/confidentialite, produite à partir de CONFIDENTIALITE.md (à relancer après l'avoir modifié) :
//   node outils/page-confidentialite.js
const fs = require("fs"), path = require("path"), racine = path.join(__dirname, "..");
const echapper = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const texte = (t) => t.split(/(`[^`]+`|<https:[^>]+>)/).map((m) => m[0] === "`" ? `<code>${echapper(m.slice(1, -1))}</code>`
    : m.startsWith("<https:") ? `<a href="${m.slice(1, -1)}">${m.slice(9, -1)}</a>`
    : echapper(m).replace(/(?<!\*)\*\*([^*]+)\*\*(?!\*)/g, "<strong>$1</strong>")).join("");
// paragraphes et éléments de liste : une ligne qui n'ouvre rien prolonge la précédente
const blocs = [];
for(const ligne of fs.readFileSync(path.join(racine, "CONFIDENTIALITE.md"), "utf8").split(/\r?\n/)){
    const m = ligne.match(/^(#{1,2}|\s*-|\d+\.) (.*)$/), dernier = blocs[blocs.length - 1];
    if(!ligne.trim()) blocs.push(null);
    else if(m) blocs.push({type : m[1][0] === "#" ? "h" + m[1].length : /^\s+-/.test(m[1]) ? "sous" : m[1] === "-" ? "ul" : "ol", texte : m[2]});
    else if(dernier) dernier.texte += " " + ligne.trim();
    else blocs.push({type : "p", texte : ligne.trim()});
}
let html = "", ouverts = [];
const fermer = (n) => { while(ouverts.length > n) html += `</li></${ouverts.pop()}>\n`; };
for(const b of blocs.filter(Boolean)){
    const niveau = b.type === "sous" ? 2 : b.type === "ul" || b.type === "ol" ? 1 : 0;
    fermer(niveau);
    if(!niveau){ html += `<${b.type}>${texte(b.texte)}</${b.type}>\n`; continue; }
    if(ouverts.length < niveau){ const liste = b.type === "sous" ? "ul" : b.type; ouverts.push(liste); html += `<${liste}>`; }
    else html += "</li>\n";
    html += `<li>${texte(b.texte)}`;
}
fermer(0);
const page = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Politique de confidentialité, Allianzzz</title>
<meta name="description" content="Données lues, conservées et envoyées par l'extension Allianzzz.">
<link rel="canonical" href="https://allianzzz.fr/confidentialite">
<link rel="icon" type="image/png" href="/images/icone-96.png">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<div class="foret"><header class="entete cadre"><a class="marque" href="/"><img src="/images/icone-128.png" alt="" width="44" height="44">Allianzzz</a>
<nav aria-label="Navigation principale"><a href="/aide">Démarrer</a> <a href="/convois">Convois</a> <a href="/pages">Pages du jeu</a> <a href="/confidentialite" aria-current="page">Confidentialité</a></nav></header></div>
<main class="document cadre">
${html}<h2>Ce site</h2>
<p>allianzzz.fr ne dépose aucun cookie, ne mesure pas l'audience et ne charge rien depuis un autre site.</p>
</main>
<footer class="pied"><div class="cadre"><p>Allianzzz est une extension indépendante, sans lien avec l'éditeur de Fourmizzz.</p>
<nav aria-label="Liens de bas de page"><a href="/">Accueil</a> <a href="/mentions-legales">Mentions légales</a> <a href="https://github.com/bdienot/allianzzz">Code source (GPL v3)</a></nav></div></footer>
</body>
</html>
`;
fs.writeFileSync(path.join(racine, "site/public/confidentialite.html"), page);

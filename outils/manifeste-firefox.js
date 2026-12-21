/*
 * outils/manifeste-firefox.js
 * Écrit le manifeste du paquet Firefox : node outils/manifeste-firefox.js <manifeste Chrome> <sortie>.
 * Il part du manifeste Chrome et lui applique outils/firefox.json : chaque clé y remplace celle du
 * manifeste, une clé à null est retirée, une clé commençant par « _ » est ignorée.
 **********************************************************************/
"use strict";
const fs = require("fs"), path = require("path");

const [source, sortie] = process.argv.slice(2);
if(!source || !sortie){
    console.error("Usage : node outils/manifeste-firefox.js <manifeste Chrome> <sortie>");
    process.exit(1);
}
const manifeste = JSON.parse(fs.readFileSync(source, "utf8"));
const differences = JSON.parse(fs.readFileSync(path.join(__dirname, "firefox.json"), "utf8"));
for(const [cle, valeur] of Object.entries(differences)){
    if(cle.startsWith("_")) continue;
    if(valeur === null) delete manifeste[cle];
    else manifeste[cle] = valeur;
}
fs.writeFileSync(sortie, JSON.stringify(manifeste, null, 4) + "\n");

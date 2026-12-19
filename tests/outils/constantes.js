// L3 : CONSTR / RECH / NB_UNITES / STOCKAGE de donnees/constantes.js, pour les tests qui ne chargent pas tout ce fichier.
const fs = require("fs"), path = require("path");
// avecVar : pour window.eval (eval indirect), où un const ne survit pas à l'appel
module.exports = (repo, avecVar = false) => {
    const src = fs.readFileSync(path.join(repo, "js/donnees/constantes.js"), "utf8");
    const lignes = src.split(/\r?\n/).filter((l) => /^const (CONSTR|RECH|NB_UNITES) =/.test(l));
    const stockage = src.match(/^const STOCKAGE = \{[\s\S]*?^\};/m);
    const code = lignes.join("\n") + "\n" + (stockage ? stockage[0] : "") + "\n";
    return avecVar ? code.replace(/^const /gm, "var ") : code;
};

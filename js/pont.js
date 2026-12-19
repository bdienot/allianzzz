/*
 * pont.js
 * Pont vers les fonctions du jeu : seul script exécuté dans la page elle-même (monde « MAIN »).
 * Les scripts de l'extension vivent dans un monde isolé et ne peuvent pas appeler les fonctions du jeu.
 * Un élément ajouté par l'extension porte data-o-jeu='["fonction", argument…]' ; au clic, la fonction du jeu est appelée.
 * Seules les fonctions de la liste ci-dessous sont acceptées. Aucune donnée ne passe de la page vers l'extension.
 */
(() => {
    "use strict";
    const FONCTIONS_AUTORISEES = ["miseEnForme", "addRaccourciSmiley", "maxNourriture", "maxMateriaux"];
    document.addEventListener("click", (e) => {
        const element = e.target instanceof Element ? e.target.closest("[data-o-jeu]") : null;
        if(!element) return;
        let appel;
        try{
            appel = JSON.parse(element.getAttribute("data-o-jeu"));
        }catch(erreur){
            return;
        }
        if(!Array.isArray(appel)) return;
        const [nom, ...arguments_] = appel;
        if(!FONCTIONS_AUTORISEES.includes(nom) || typeof window[nom] !== "function") return;
        e.preventDefault();
        window[nom](...arguments_);
    });
})();

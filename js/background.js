/*
 * background.js
 * Service worker : relève la composition des chasses et des attaques envoyées au jeu, pour les tableaux de l'armée.
 **********************************************************************/

/**
* Chaque envoi d'une chasse (AcquerirTerrain.php) ou d'une attaque (ennemie.php?Attaquer=…) est observé ici,
* sans être bloqué ni modifié, qu'il parte du formulaire du jeu (la page change aussitôt) ou d'un outil qui
* envoie le formulaire par requête (fetch). Ses champs « uniteN », sa surface, sa cible et son lieu sont gardés
* une heure dans chrome.storage.local (ENVOIS) : la page suivante du même serveur les reprend
* (TroupesDehors.reprendreEnvois), même si l'onglet a changé de page entre-temps.
*/
const ENVOIS = "allianzzz_envois";
const DUREE_ENVOIS = 3600 * 1000;
// écritures l'une après l'autre : deux envois rapprochés ne s'effacent pas
let file = Promise.resolve();

const garder = (envoi) => {
    file = file.then(async () => {
        const lu = await chrome.storage.local.get(ENVOIS), limite = Date.now() - DUREE_ENVOIS;
        const liste = (Array.isArray(lu[ENVOIS]) ? lu[ENVOIS] : []).filter((e) => e && e.lancee > limite);
        liste.push(envoi);
        await chrome.storage.local.set({[ENVOIS] : liste});
    }).catch(() => {});
};

const observer = (type) => (requete) => {
    const champs = requete.requestBody && requete.requestBody.formData;
    if(requete.method !== "POST" || !champs) return;
    if(type === "chasse" && !champs.AcquerirTerrain) return;
    if(type === "attaque" && !champs.pseudoCible && !champs.ChoixArmee) return;
    const unites = {};
    for(const nom in champs)
        if(/^unite\d+$/.test(nom)) unites[nom.slice(5)] = champs[nom][0];
    // sans champs d'unités (chasse hors Compte+ : tout le terrain de chasse part), la page s'en charge
    if(!Object.keys(unites).length) return;
    const valeur = (nom) => champs[nom] ? champs[nom][0] : null;
    garder({type, hote : new URL(requete.url).host, lancee : Math.round(requete.timeStamp), unites,
        terrain : valeur("AcquerirTerrain"), cible : valeur("pseudoCible"), lieu : valeur("lieu")});
};

const TYPES = ["main_frame", "sub_frame", "xmlhttprequest"];
chrome.webRequest.onBeforeRequest.addListener(observer("chasse"), {urls : ["https://*.fourmizzz.fr/AcquerirTerrain.php*"], types : TYPES}, ["requestBody"]);
chrome.webRequest.onBeforeRequest.addListener(observer("attaque"), {urls : ["https://*.fourmizzz.fr/ennemie.php*"], types : TYPES}, ["requestBody"]);

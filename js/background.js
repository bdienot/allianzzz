/*
 * background.js
 * Service worker : repère les chasses envoyées en arrière-plan par un lanceur tiers, pour en garder la composition.
 **********************************************************************/

/**
* Un lanceur de chasses tiers envoie le formulaire d'AcquerirTerrain.php par requête (fetch), sans
* soumettre le formulaire de la page : le script de contenu d'Allianzzz ne voit pas l'envoi. On observe
* seulement la requête (sans la bloquer ni la modifier) pour en lire la surface et les champs « uniteN »,
* puis on les transmet à l'onglet qui l'a faite (TroupesDehors.surveiller les enregistre).
* Les envois du formulaire du jeu (navigation de la page) sont déjà suivis par la page : ignorés ici.
*/
chrome.webRequest.onBeforeRequest.addListener((requete) => {
    const champs = requete.requestBody && requete.requestBody.formData;
    if(requete.method !== "POST" || requete.tabId < 0 || !champs || !champs.AcquerirTerrain) return;
    const unites = {};
    for(const nom in champs)
        if(/^unite\d+$/.test(nom)) unites[nom.slice(5)] = champs[nom][0];
    chrome.tabs.sendMessage(requete.tabId, {type : "o_chasseEnvoyee", terrain : champs.AcquerirTerrain[0], unites}, {frameId : requete.frameId}).catch(() => {});
}, {urls : ["https://*.fourmizzz.fr/AcquerirTerrain.php*"], types : ["xmlhttprequest"]}, ["requestBody"]);

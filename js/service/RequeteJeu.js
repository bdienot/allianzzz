/*
 * service/RequeteJeu.js
 * File d'attente globale pour les requêtes vers les pages du jeu (hors API publique).
 * Garantit un délai minimal entre deux requêtes consécutives, tous services confondus,
 * pour ne pas déclencher les protections anti-automatisation du jeu.
 **********************************************************************/

/**
* Chaque requête vers les pages du jeu (forum, messagerie, armée, ressources…) passe par RequeteJeu.fetch()
* au lieu d'appeler $.ajax ou fetch directement. Les requêtes sont exécutées une par une, avec au moins
* DELAI_MINIMAL millisecondes entre la fin d'une requête et le début de la suivante.
*
* Les requêtes prioritaires (options.priorite = true) passent devant les autres dans la file.
*
* options.suivi (Progression) reçoit le nombre de requêtes qui passent avant la sienne.
*
* L'API publique (/api/exports/) n'est pas concernée : elle est sans authentification et ne compte pas.
*
* @class RequeteJeu
*/
class RequeteJeu
{
    static async fetch({suivi = null, ...options} = {})
    {
        return new Promise((resolve, reject) => {
            const item = {options, resolve, reject, suivi};
            if(options && options.priorite){
                const i = RequeteJeu._file.findIndex((r) => !(r.options && r.options.priorite));
                if(i >= 0) RequeteJeu._file.splice(i, 0, item);
                else RequeteJeu._file.push(item);
            }else RequeteJeu._file.push(item);
            if(!RequeteJeu._active) RequeteJeu._executer();
            RequeteJeu._signaler();
        });
    }
    /**
    * Indique à chaque requête suivie combien d'autres passent avant elle, celle en cours comprise.
    */
    static _signaler()
    {
        RequeteJeu._file.forEach((item, i) => { if(item.suivi) item.suivi.attente(i + 1); });
    }
    static async _executer()
    {
        RequeteJeu._active = true;
        while(RequeteJeu._file.length){
            const {options, resolve, reject, suivi} = RequeteJeu._file.shift();
            if(suivi) suivi.attente(0);
            RequeteJeu._signaler();
            // sous un verrou commun aux onglets du serveur : deux onglets qui liraient la même date partiraient ensemble
            try{
                await Donnees.verrouiller(RequeteJeu.CLE, RequeteJeu._attendre);
            }catch(erreur){
                await RequeteJeu._attendre();
            }
            try{
                // sans durée limite, une requête restée sans réponse bloquerait toutes les suivantes
                resolve(await Promise.resolve($.ajax({timeout : RequeteJeu.DUREE_LIMITE, ...options})));
            }catch(erreur){
                reject(erreur);
            }finally{
                RequeteJeu._noter();
            }
        }
        RequeteJeu._active = false;
    }
}
/**
* Moment (ms) de la dernière requête au jeu connue : de cet onglet, d'un autre onglet du même serveur, ou chargement de la page.
*/
RequeteJeu._precedente = function()
{
    let partagee = 0;
    try{ partagee = parseInt(localStorage.getItem(RequeteJeu.CLE)) || 0; }catch(e){}
    // date en avance (horloge modifiée) : ignorée, elle bloquerait la file
    if(partagee > Date.now() + RequeteJeu.DELAI_MINIMAL) partagee = 0;
    return Math.max(RequeteJeu._derniere, partagee);
};
/**
* Attend que DELAI_MINIMAL soit passé depuis la dernière requête (de cet onglet ou d'un autre, ou chargement de la page
* elle-même), puis note le départ de celle-ci.
*/
RequeteJeu._attendre = async function()
{
    for(let essais = 0 ; essais < 5 ; essais++){
        const depuis = Date.now() - RequeteJeu._precedente();
        if(depuis >= RequeteJeu.DELAI_MINIMAL || depuis < 0) break;
        await new Promise((r) => setTimeout(r, RequeteJeu.DELAI_MINIMAL - depuis));
    }
    RequeteJeu._noter();
};
RequeteJeu._noter = function()
{
    RequeteJeu._derniere = Date.now();
    try{ localStorage.setItem(RequeteJeu.CLE, String(RequeteJeu._derniere)); }catch(e){}
};
RequeteJeu.CLE = "allianzzz_derniereRequete";
RequeteJeu.DELAI_MINIMAL = 2000;
// durée limite d'une requête qui n'en précise pas (ms)
RequeteJeu.DUREE_LIMITE = 20000;
RequeteJeu._file = [];
RequeteJeu._active = false;
// la page vient d'être demandée au jeu : la première requête de l'extension attend aussi
RequeteJeu._derniere = typeof performance !== "undefined" && performance.timeOrigin ? Math.round(performance.timeOrigin) : 0;

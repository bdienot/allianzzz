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
* L'API publique (/api/exports/) n'est pas concernée : elle est sans authentification et ne compte pas.
*
* @class RequeteJeu
*/
class RequeteJeu
{
    static async fetch(options)
    {
        return new Promise((resolve, reject) => {
            RequeteJeu._file.push({options, resolve, reject});
            if(!RequeteJeu._active) RequeteJeu._executer();
        });
    }
    static async _executer()
    {
        RequeteJeu._active = true;
        while(RequeteJeu._file.length){
            const {options, resolve, reject} = RequeteJeu._file.shift();
            const depuis = Date.now() - RequeteJeu._derniere;
            if(depuis < RequeteJeu.DELAI_MINIMAL)
                await new Promise((r) => setTimeout(r, RequeteJeu.DELAI_MINIMAL - depuis));
            try{
                resolve(await Promise.resolve($.ajax(options)));
            }catch(erreur){
                reject(erreur);
            }finally{
                RequeteJeu._derniere = Date.now();
            }
        }
        RequeteJeu._active = false;
    }
}
RequeteJeu.DELAI_MINIMAL = 2000;
RequeteJeu._file = [];
RequeteJeu._active = false;
RequeteJeu._derniere = 0;

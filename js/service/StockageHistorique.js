/*
 * service/StockageHistorique.js
 * Stockage de l'historique TDC dans le stockage de l'extension (chrome.storage.local, sans limite de taille).
 **********************************************************************/

/**
* L'historique TDC est conservé sans limite de durée ni de nombre d'entrées : il est rangé dans le stockage de
* l'extension (permission « unlimitedStorage ») et non dans le localStorage du site, limité à quelques Mo et
* partagé avec le jeu. Une clé par serveur (S1, S2…), comme l'était le localStorage (un par sous-domaine).
* Les entrées enregistrées sont déjà neutralisées et allégées par Historique (fin d'analyse) : elles sont relues telles quelles.
*
* @class StockageHistorique
*/
class StockageHistorique
{
    /**
    * Clé de l'historique du serveur courant dans chrome.storage.local.
    *
    * @private
    */
    static _cle()
    {
        return STOCKAGE.HISTORIQUE + "_" + Donnees.serveur;
    }
    /**
    * Lit l'historique enregistré.
    *
    * @return {Promise<Object>} entrées (clé : id du sous-message)
    */
    static async lire()
    {
        const cle = StockageHistorique._cle();
        return (await chrome.storage.local.get(cle))[cle] || {};
    }
    /**
    * Remplace l'historique enregistré.
    *
    * @param {Object} entrees entrées (clé : id du sous-message)
    * @return {Promise}
    */
    static async ecrire(entrees)
    {
        await chrome.storage.local.set({[StockageHistorique._cle()] : entrees});
    }
}

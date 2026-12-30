/*
 * page/Commerce.js
 * Page commerce.php : convois en cours et convois de l'alliance.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /commerce.php.
*
* @class PageCommerce
* @constructor
*/
class PageCommerce
{
    constructor(boiteComptePlus)
    {
        /**
        * Accés à la boite compte+
        */
        this._boiteComptePlus = boiteComptePlus;
    }
    executer()
    {
        // convois en cours (pour la boîte Compte+), lus avant toute modification de la page
        this._convois = PageCommerce.lireConvois();
        // convois en cours enregistrés pour la boîte Compte+ (sans le Compte+ du jeu)
        if(!Jeu.comptePlus) this.plus();
        // convois de l'alliance (forum)
        new CommerceConvois(this._convois).executer();
        return this;
    }
    /**
    * Sauvegarde les convois en cours pour la boîte Compte+.
    *
    * @private
    * @method plus
    */
    plus()
    {
        // sauvegarde des convois pour la boîte Compte+
        const listeConvoi = this._convois.map((c) => ({cible : c.joueur, envoi : c.envoi, nou : c.nourriture, mat : c.materiaux, exp : c.fin}));
        listeConvoi.sort((a, b) => moment(a.exp).diff(moment(b.exp)));
        // une liste vide (dernier convoi annulé ou rentré) doit aussi être enregistrée
        this._boiteComptePlus.enregistrer("convoi", listeConvoi, "cible");
        return this;
    }
    /**
    * Ouvrières pouvant partir en convoi, d'après le script de la page (max_ouvriere, terrain) :
    * celles qui ne sont pas sur le terrain de chasse.
    *
    * @return {Object|null} {total, terrain, disponibles}
    */
    static ouvrieresDisponibles()
    {
        const total = PageCommerce.variableScript("max_ouvriere") ?? Jeu.ouvrieres,
            terrain = PageCommerce.variableScript("terrain") ?? Jeu.terrain;
        if(isNaN(total) || isNaN(terrain)) return null;
        return {total, terrain, disponibles : Math.max(0, total - terrain)};
    }
    /**
    * Valeur entière d'une variable du script du formulaire de convoi (max_ouvriere, terrain, max_nourriture, max_materiaux).
    *
    * @param {String} nom
    * @return {Number|null}
    */
    static variableScript(nom)
    {
        const html = $("script").toArray().map((s) => s.textContent).find((t) => t.includes("max_ouvriere")) || "",
            m = html.match(new RegExp(`var ${nom}\\s*=\\s*(\\d+)`));
        return m ? parseInt(m[1]) : null;
    }
    /**
    * Lignes « Convois en cours » du jeu :
    * « - Vous allez livrer N [img] et M [img] à <a>Pseudo</a> dans 9H 38m 20s » suivi du lien Annuler.
    * La ligne est un <strong> ou un <span> (relevé sur s5, déc. 2026, pour un convoi à recevoir).
    * « dans » est l'arrivée du convoi, pour un envoi comme pour une réception (vérifié sur s5 avec les messages « Convoi reçu »).
    *
    * @return {Array} [{elt, envoi (vous livrez), joueur, nourriture, materiaux, secondes, fin}]
    */
    static lireConvois()
    {
        const entier = (t) => parseInt(String(t).replace(/\D/g, "")) || 0;
        return $("#centre > strong, #centre > span").toArray().filter((elt) => $(elt).find("a").length && /Vous allez (?:livrer|recevoir)\b[\s\S]*\bdans\b/.test($(elt).text())).map((elt) => {
            // quantités avant le pseudo, durée après : un pseudo qui contient « dans » ne coupe pas la ligne
            const texte = $(elt).text(), pseudo = $(elt).find("a").first().text(), position = pseudo ? texte.lastIndexOf(pseudo) : -1,
                charge = position >= 0 ? texte.slice(0, position) : texte.split(/\bdans\b/)[0],
                apres = position >= 0 ? texte.slice(position + pseudo.length) : texte,
                duree = (apres.match(/\bdans\b([\s\S]*)$/) || [, apres])[1],
                nombres = charge.replace(/\s/g, "").match(/\d+/g) || [],
                envoi = /Vous allez livrer/.test(texte),
                nourriture = entier(nombres[0]), materiaux = entier(nombres[1]),
                secondes = Temps.timeToInt(duree.trim());
            return {elt, envoi, joueur : $(elt).find("a").first().text().trim(), nourriture, materiaux, secondes, fin : moment().add(secondes, "s")};
        });
    }
}

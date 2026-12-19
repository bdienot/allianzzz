/*
 * commun/Texte.js
 * Textes et nombres : échappement, neutralisation, empreinte, lecture et arrondi des quantités.
 * Hraesvelg
 **********************************************************************/

/**
* Textes et nombres : échappement, neutralisation, empreinte, lecture et arrondi des quantités.
*
* @class Texte
*/
class Texte
{
    /**
    * Échappe un texte pour l'insérer dans du HTML.
    */
    static echapper(texte)
    {
        return String(texte == null ? "" : texte).replace(/[&<>"']/g, (c) => ({"&" : "&amp;", "<" : "&lt;", ">" : "&gt;", '"' : "&quot;", "'" : "&#39;"})[c]);
    }
    /**
    * Texte brut d'un fragment HTML, analysé dans un document inerte (aucun script ni image chargé).
    */
    static texteDe(html)
    {
        if(html == null) return "";
        if(typeof html !== "string") return String(html);
        return new DOMParser().parseFromString(html, "text/html").body.textContent || "";
    }
    /**
    * Neutralise un texte (ou toutes les chaînes d'un objet, clés comprises) en remplaçant les caractères
    * dangereux en HTML par des équivalents typographiques. Idempotent : peut être appliqué à chaque chargement.
    */
    static neutraliser(valeur)
    {
        if(typeof valeur === "string")
            return valeur.replace(/[<>"'`]/g, (c) => ({"<" : "‹", ">" : "›", '"' : "＂", "'" : "’", "`" : "ˋ"})[c]);
        if(Array.isArray(valeur))
            return valeur.map((v) => Texte.neutraliser(v));
        if(valeur && typeof valeur === "object"){
            const resultat = {};
            for(const cle of Object.keys(valeur)) resultat[Texte.neutraliser(cle)] = Texte.neutraliser(valeur[cle]);
            return resultat;
        }
        return valeur;
    }
    /**
    * Empreinte courte (non cryptographique) d'un texte, pour détecter un changement.
    */
    static empreinte(texte)
    {
        let h = 0x811c9dc5;
        for(let i = 0 ; i < texte.length ; i++){
            h ^= texte.charCodeAt(i);
            h = Math.imul(h, 0x01000193) >>> 0;
        }
        return h.toString(16);
    }
    /**
    * Arrondit une quantité selon les seuils (bouton « arrondir » de la page commerce).
    */
    static arrondiQuantite(val)
    {
        if(val > 10000000000) return Math.floor(val / 1000000000) * 1000000000;
        if(val > 10000000) return Math.floor(val / 1000000) * 1000000;
        if(val > 1000) return Math.floor(val / 1000) * 1000;
        return val;
    }
    /**
    * Analyse et parse un nombre avec suffixes k/m/g/t
    * @param {String|Number} nombre - Le nombre à analyser
    * @return {Number} Le nombre parsé
    */
    static analyserNombre(nombre)
    {
        if (typeof nombre === 'number') return nombre;

        nombre = String(nombre).replace(',', '.');
        const RegExpToutSaufChiffre = new RegExp("[^0-9,/.]", "g");

        const suffixe = new RegExp("[kmgt]", "gi");
        if (suffixe.test(nombre)) {
            const kilo = new RegExp("\\b([0-9]+)([.]*)([0-9]*)k\\b", "gi");
            const mega = new RegExp("\\b([0-9]+)([.]*)([0-9]*)m\\b", "gi");
            const giga = new RegExp("\\b([0-9]+)([.]*)([0-9]*)g\\b", "gi");
            const tera = new RegExp("\\b([0-9]+)([.]*)([0-9]*)t\\b", "gi");

            if (kilo.test(nombre)) {
                nombre = nombre.replace(RegExpToutSaufChiffre, '');
                return 1000 * parseFloat(nombre);
            }
            if (mega.test(nombre)) {
                nombre = nombre.replace(RegExpToutSaufChiffre, '');
                return 1000000 * parseFloat(nombre);
            }
            if (giga.test(nombre)) {
                nombre = nombre.replace(RegExpToutSaufChiffre, '');
                return 1000000000 * parseFloat(nombre);
            }
            if (tera.test(nombre)) {
                nombre = nombre.replace(RegExpToutSaufChiffre, '');
                return 1000000000000 * parseFloat(nombre);
            }
        }

        nombre = nombre.replace(RegExpToutSaufChiffre, '');
        return parseFloat(nombre) || 0;
    }
}

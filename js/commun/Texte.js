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
        // texte sans balise ni entité : rien à analyser
        if(!/[<&]/.test(html)) return html;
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
            // clés qui toucheraient au prototype des objets : écartées
            for(const cle of Object.keys(valeur)){
                if(cle === "__proto__" || cle === "constructor" || cle === "prototype") continue;
                resultat[Texte.neutraliser(cle)] = Texte.neutraliser(valeur[cle]);
            }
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
    * Analyse et parse un nombre avec suffixes k/m/g/t
    * @param {String|Number} nombre - Le nombre à analyser
    * @return {Number} Le nombre parsé
    */
    static analyserNombre(nombre)
    {
        if (typeof nombre === 'number') return nombre;

        nombre = String(nombre).replace(',', '.');

        if (/[kmgt]/i.test(nombre)) {
            const multiplicateurs = {k : 1e3, m : 1e6, g : 1e9, t : 1e12};
            const m = nombre.match(/\b([0-9]+\.?[0-9]*)\s*([kmgt])\b/i);
            if (m) return parseFloat(m[1]) * multiplicateurs[m[2].toLowerCase()];
        }

        return parseFloat(nombre.replace(/[^0-9.]/g, '')) || 0;
    }
}

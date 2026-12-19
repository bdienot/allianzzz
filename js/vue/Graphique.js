/*
 * vue/Graphique.js
 * Graphiques de l'extension (courbes et nuages de points), dessinés avec Chart.js.
 **********************************************************************/

/**
* Point d'entrée unique des graphiques : les pages décrivent leurs axes et leurs séries, cette classe en fait
* la configuration de Chart.js. Changer de bibliothèque de graphiques ne touche donc que ce fichier.
*
* Description d'un graphique :
* - titre       : titre affiché au-dessus (facultatif) ;
* - hauteur     : hauteur du conteneur en pixels (facultatif, sinon celle donnée par la feuille de style) ;
* - couleurTexte: couleur des textes (titres, graduations, légende) ;
* - x           : {titre, libelles} pour un axe de catégories, ou {titre, dates : true} pour un axe de dates ;
* - axes        : axes verticaux [{titre, couleur, log, min, max, droite, format : (valeur) => texte}] ;
* - series      : [{nom, axe (rang dans axes), couleur, masquee, nuage (points seuls), symbole, rayon, points}]
*                 points : valeurs dans l'ordre des libellés, ou, sur un axe de dates, [t, valeur] ou {x, y, …} ;
* - infobulle   : {groupee (toutes les séries du même x), titre : (x) => texte, ligne : (serie, y, point) => texte ou [textes]}.
* Les textes sont dessinés dans un canevas : rien n'y est interprété comme du HTML.
*
* @class Graphique
*/
class Graphique
{
    /**
    * Dessine le graphique dans l'élément `id`, à la place du graphique précédent de cet élément.
    *
    * @param {String} id identifiant du conteneur
    * @param {Object} description voir la classe
    * @return {Object|null} graphique Chart.js, null s'il n'a pas pu être dessiné
    */
    static tracer(id, description)
    {
        Graphique.effacer(id);
        const conteneur = document.getElementById(id);
        if(!conteneur || typeof Chart === "undefined") return null;
        try{
            const canevas = document.createElement("canvas");
            if(description.hauteur) conteneur.style.height = description.hauteur + "px";
            // Chart.js suit la taille du conteneur, qui doit être positionné
            conteneur.style.position = "relative";
            conteneur.replaceChildren(canevas);
            const graphique = new Chart(canevas, Graphique.configuration(description));
            Graphique._traces.set(id, graphique);
            return graphique;
        }catch(erreur){
            console.warn("Allianzzz : graphique « " + id + " » impossible", erreur);
            return null;
        }
    }
    /**
    * Retire le graphique de l'élément `id`, s'il y en a un.
    */
    static effacer(id)
    {
        const graphique = Graphique._traces.get(id);
        if(!graphique) return;
        Graphique._traces.delete(id);
        try{
            graphique.destroy();
        }catch(erreur){ /* canevas déjà retiré de la page */ }
    }
    /**
    * Configuration Chart.js d'un graphique.
    *
    * @param {Object} description voir la classe
    * @return {Object} configuration à passer à new Chart()
    */
    static configuration(description)
    {
        const {titre = "", couleurTexte = "#000000", x = {}, axes = [{}], series = [], infobulle = {}} = description,
            dates = !!x.dates,
            point = (p) => Array.isArray(p) ? {x : p[0], y : p[1]} : p;
        const datasets = series.map((serie, rang) => {
            const couleur = serie.couleur || Graphique.COULEURS[rang % Graphique.COULEURS.length],
                points = dates ? serie.points.map(point) : serie.points,
                rayon = serie.rayon !== undefined ? serie.rayon : serie.nuage ? 6 : points.length <= Graphique.POINTS_MARQUES ? 3 : 0;
            return {
                type : serie.nuage ? "scatter" : "line",
                label : serie.nom,
                data : points,
                yAxisID : "y" + (serie.axe || 0),
                hidden : !!serie.masquee,
                borderColor : couleur,
                backgroundColor : couleur,
                borderWidth : 2,
                tension : 0,
                showLine : !serie.nuage,
                pointStyle : serie.symbole || "circle",
                pointRotation : serie.rotation || 0,
                pointRadius : rayon,
                pointHoverRadius : rayon + 2,
                pointHitRadius : 6,
                // les nuages de points passent devant les courbes
                order : serie.nuage ? 0 : 1,
                ...(dates ? {parsing : false} : {})
            };
        });
        const scales = {x : dates ? Graphique._axeDates(x, couleurTexte, datasets) : {
            type : "category",
            title : {display : !!x.titre, text : x.titre || "", color : couleurTexte},
            ticks : {color : couleurTexte}
        }};
        axes.forEach((axe, rang) => {
            const couleur = axe.couleur || couleurTexte, format = axe.format || ((valeur) => String(valeur));
            scales["y" + rang] = {
                type : axe.log ? "logarithmic" : "linear",
                position : axe.droite ? "right" : "left",
                title : {display : !!axe.titre, text : axe.titre || "", color : couleur},
                // échelle logarithmique : seules les graduations 1, 2 et 5 × 10ⁿ portent un texte
                ticks : {color : couleur, callback : (valeur) => axe.log && !Graphique._graduationRonde(valeur) ? "" : format(valeur)},
                // une seule grille, celle du premier axe
                grid : {drawOnChartArea : rang === 0},
                ...(axe.min !== undefined ? {min : axe.min} : {}),
                ...(axe.max !== undefined ? {max : axe.max} : {})
            };
        });
        return {
            type : "line",
            data : {labels : dates ? undefined : x.libelles || [], datasets},
            options : {
                responsive : true,
                maintainAspectRatio : false,
                animation : false,
                normalized : dates,
                color : couleurTexte,
                interaction : infobulle.groupee ? {mode : "index", intersect : false} : {mode : "nearest", intersect : true},
                scales,
                plugins : {
                    title : {display : !!titre, text : titre, color : couleurTexte, font : {size : 15}},
                    legend : {labels : {color : couleurTexte, usePointStyle : true}},
                    tooltip : {
                        callbacks : {
                            title : (elements) => {
                                if(!elements.length) return "";
                                const valeur = dates ? elements[0].parsed.x : elements[0].label;
                                return infobulle.titre ? infobulle.titre(valeur) : String(valeur);
                            },
                            label : (element) => {
                                const serie = series[element.datasetIndex];
                                return infobulle.ligne ? infobulle.ligne(serie, element.parsed.y, element.raw) : serie.nom + " : " + element.parsed.y;
                            }
                        }
                    }
                }
            }
        };
    }
    /**
    * Axe horizontal des dates : échelle linéaire sur les instants (ms), bornée aux données, graduée par jours entiers.
    *
    * @private
    */
    static _axeDates(x, couleurTexte, datasets)
    {
        let min = Infinity, max = -Infinity;
        // (boucle : Math.min(...valeurs) dépasse la pile sur un très long historique)
        for(const serie of datasets)
            for(const p of serie.data){
                if(p.x < min) min = p.x;
                if(p.x > max) max = p.x;
            }
        const courte = max - min < 2 * Graphique.JOUR;
        return {
            type : "linear",
            title : {display : !!x.titre, text : x.titre || "", color : couleurTexte},
            ...(min <= max ? {min, max} : {}),
            ticks : {color : couleurTexte, callback : (valeur) => moment(valeur).format(courte ? "DD/MM HH:mm" : "DD/MM")},
            afterBuildTicks : (echelle) => {
                if(courte) return;
                const graduations = Graphique.graduationsJours(echelle.min, echelle.max);
                if(graduations.length) echelle.ticks = graduations.map((value) => ({value}));
            }
        };
    }
    /**
    * Instants (minuit, heure locale) des graduations d'un axe de dates : au plus `maximum`, espacées d'un nombre entier de jours.
    *
    * @param {Number} min premier instant de l'axe (ms)
    * @param {Number} max dernier instant de l'axe (ms)
    * @param {Integer} maximum nombre maximal de graduations
    * @return {Array} instants (ms)
    */
    static graduationsJours(min, max, maximum = 12)
    {
        const pas = Math.max(1, Math.ceil((max - min) / Graphique.JOUR / maximum)), graduations = [], jour = moment(min).startOf("day");
        if(jour.valueOf() < min) jour.add(1, "day");
        for(; jour.valueOf() <= max ; jour.add(pas, "day")) graduations.push(jour.valueOf());
        return graduations;
    }
    /**
    * La valeur est-elle de la forme 1, 2 ou 5 × 10ⁿ ?
    *
    * @private
    */
    static _graduationRonde(valeur)
    {
        if(!(valeur > 0)) return false;
        const mantisse = valeur / Math.pow(10, Math.floor(Math.log10(valeur)));
        return [1, 2, 5].some((ronde) => Math.abs(mantisse - ronde) < 1e-6);
    }
}
// graphiques dessinés, par identifiant de conteneur
Graphique._traces = new Map();
// couleurs des séries qui n'en précisent pas
Graphique.COULEURS = ["#3498db", "#e67e22", "#27ae60", "#9b59b6", "#e74c3c", "#16a085", "#7f8c8d"];
// au-delà de ce nombre de points, une courbe est tracée sans marquer chaque point
Graphique.POINTS_MARQUES = 60;
Graphique.JOUR = 86400000;

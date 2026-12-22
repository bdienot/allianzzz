/*
 * vue/Graphique.js
 * Graphiques de l'extension (courbes et nuages de points sur un axe de dates), dessinés avec Chart.js.
 **********************************************************************/

/**
* Point d'entrée unique des graphiques : les pages décrivent leurs axes et leurs séries, cette classe en fait
* la configuration de Chart.js. Changer de bibliothèque de graphiques ne touche donc que ce fichier.
*
* Description d'un graphique :
* - hauteur     : hauteur du conteneur en pixels (facultatif, sinon celle donnée par la feuille de style) ;
* - couleurTexte: couleur des textes (titres des axes, graduations, légende) ;
* - x           : {titre} : axe horizontal des dates ;
* - axes        : axes verticaux [{titre, couleur, min, max, droite, format : (valeur) => texte}] ;
* - series      : [{nom, axe (rang dans axes), couleur, masquee, nuage (points seuls), symbole, rotation, points}]
*                 points : [t (ms), valeur] ou {x, y, …} ;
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
        const {couleurTexte = "#000000", x = {}, axes = [{}], series = [], infobulle = {}} = description,
            point = (p) => Array.isArray(p) ? {x : p[0], y : p[1]} : p;
        const datasets = series.map((serie, rang) => {
            const couleur = serie.couleur || Graphique.COULEURS[rang % Graphique.COULEURS.length],
                points = serie.points.map(point),
                rayon = serie.nuage ? 6 : points.length <= Graphique.POINTS_MARQUES ? 3 : 0;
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
                parsing : false
            };
        });
        const scales = {x : Graphique._axeDates(x, couleurTexte, datasets)};
        axes.forEach((axe, rang) => {
            const couleur = axe.couleur || couleurTexte, format = axe.format || ((valeur) => String(valeur));
            scales["y" + rang] = {
                type : "linear",
                position : axe.droite ? "right" : "left",
                title : {display : !!axe.titre, text : axe.titre || "", color : couleur},
                ticks : {color : couleur, callback : (valeur) => format(valeur)},
                // une seule grille, celle du premier axe
                grid : {drawOnChartArea : rang === 0},
                ...(axe.min !== undefined ? {min : axe.min} : {}),
                ...(axe.max !== undefined ? {max : axe.max} : {})
            };
        });
        return {
            type : "line",
            data : {datasets},
            options : {
                responsive : true,
                maintainAspectRatio : false,
                animation : false,
                normalized : true,
                color : couleurTexte,
                interaction : infobulle.groupee ? {mode : "index", intersect : false} : {mode : "nearest", intersect : true},
                scales,
                plugins : {
                    // une courbe masquée (clic sur la légende) est estompée plutôt que barrée : barrée, elle passait pour une erreur
                    legend : {labels : {color : couleurTexte, usePointStyle : true, generateLabels : (chart) => {
                        const base = typeof Chart !== "undefined" && Chart.defaults && Chart.defaults.plugins.legend.labels.generateLabels;
                        if(!base) return [];
                        return base(chart).map((item) => item.hidden ? {...item, hidden : false, fontColor : Graphique.attenuer(couleurTexte),
                            fillStyle : Graphique.attenuer(item.fillStyle), strokeStyle : Graphique.attenuer(item.strokeStyle)} : item);
                    }}},
                    tooltip : {
                        callbacks : {
                            title : (elements) => {
                                if(!elements.length) return "";
                                const valeur = elements[0].parsed.x;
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
        // un seul instant (une seule photo de l'armée) : axe de largeur nulle, rien n'était dessiné. Une demi-journée de chaque côté.
        if(min === max){
            min -= Graphique.JOUR / 2;
            max += Graphique.JOUR / 2;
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
}
// graphiques dessinés, par identifiant de conteneur
Graphique._traces = new Map();
// couleurs des séries qui n'en précisent pas
/**
* Couleur « #rrggbb » rendue à demi transparente (autre format : inchangée).
*/
Graphique.attenuer = (couleur) => {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(couleur || ""));
    return m ? `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, 0.3)` : couleur;
};
Graphique.COULEURS = ["#3498db", "#e67e22", "#27ae60", "#9b59b6", "#e74c3c", "#16a085", "#7f8c8d"];
// au-delà de ce nombre de points, une courbe est tracée sans marquer chaque point
Graphique.POINTS_MARQUES = 60;
Graphique.JOUR = 86400000;

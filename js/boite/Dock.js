/*
 * boite/Dock.js
 * Dock : barre d'icônes qui ouvre les boîtes de l'outil.
 * Hraesvelg
 **********************************************************************/
/**
* Classe pour la gestion des différents outils globals à fourmizzz.
*
* @class Dock
* @constructor
*/
class Dock
{
    constructor()
    {
        /**
        * Boites du dock, par valeur de data-boite
        */
        this._boites = {convois : new BoiteConvois(), armee : new BoiteArmee(), tdc : new BoiteTdc(), parametre : new BoiteParametre()};
        /**
        * [data-boite, icône, infobulle, adresse] : avec une adresse, l'icône est un lien vers une page, sans fenêtre
        */
        const items = [["convois", "📦", "Convois de l'alliance"], ["armee", "⚔️", "Armée"], ["tdc", "📈", "Historique TDC"],
            ["synthese", "📊", "Synthèse de la fourmilière", "fourmiliere.php#o_synthese"], ["parametre", "⚙️", "Préférences"]];
        this._html = `<div id="o_bandeau" class="${Dock.estEnBas() ? "o_toolbarBas" : "o_toolbarDroite"}" ${Dock.estMasquee() ? "style='display:none'" : ""}>
            ${items.map(([boite, icone, titre, adresse], i) => { const balise = adresse ? "a" : "div"; return `<${balise} id="o_toolbarItem${i + 1}" class="o_toolbarItem" data-boite="${boite}" title="${titre}"${adresse ? ` href="${adresse}"` : ""}><span class="o_toolbarIcone">${icone}</span>${boite === "convois" ? "<span id='o_badgeConvois' class='o_toolbarBadge' style='display:none'></span>" : ""}</${balise}>`; }).join("\n            ")}
            </div>`;
    }
    /**
    * Affiche la boite.
    *
    * @private
    * @method afficher
    */
    afficher()
    {
        $("body").append(this._html);
        // membres à livrer et convois en route vers le joueur (dernier résumé lu)
        if(typeof CommerceConvois !== "undefined") CommerceConvois.dessinerResume(Donnees.lireStockage(CommerceConvois.CLE_RESUME), $());
        Dock.appliquerPosition();
        // écran étroit : la barre passe en bas, et revient quand on repasse le seuil
        Dock._ecranEtroit.addEventListener("change", () => Dock.appliquerPosition());
        window.addEventListener("resize", Dock.reserverPlace);
        // contenu ajouté après coup : barre de défilement qui apparaît, page qui se décale
        if(typeof ResizeObserver !== "undefined"){
            let prevu = false;
            new ResizeObserver(() => {
                if(prevu) return;
                prevu = true;
                requestAnimationFrame(() => { prevu = false; Dock.reserverPlace(); });
            }).observe(document.documentElement);
        }
        // selon la pref on cache l'element : il apparait quand la souris approche du bord (à moins de 60 px),
        // seulement au franchissement de ce seuil (pas d'animation relancée à chaque mouvement)
        if(Dock.estMasquee()){
            let visible = false;
            $(document).on("mousemove", (e) => {
                const enBas = Dock.estEnBas(),
                    proche = enBas ? $(window).height() - e.clientY < 60 : $(window).width() - e.clientX < 60;
                if(proche === visible) return;
                visible = proche;
                if(enBas)
                    proche ? $("#o_bandeau").slideDown(500) : $("#o_bandeau").slideUp(500);
                else
                    proche ? Effet.afficher("#o_bandeau", Dock.GLISSEMENT, null, 500) : Effet.masquer("#o_bandeau", Dock.GLISSEMENT, null, 500);
            });
        }
        // evenement sur le clic d'un item de la boite d'outil : affichage de la boite
        $(".o_toolbarItem").click((e) => {
            const boite = this._boites[$(e.currentTarget).data("boite")];
            if(boite) boite.afficher();
        });
    }
    /**
    * Applique la position de la barre (classe et position des infobulles), à l'affichage
    * comme à chaud quand la préférence change.
    */
    static appliquerPosition()
    {
        const enBas = Dock.estEnBas(),
            $items = $("#o_bandeau").toggleClass("o_toolbarBas", enBas).toggleClass("o_toolbarDroite", !enBas).find(".o_toolbarItem");
        Dock.reserverPlace();
        // écran tactile : pas de bulle, elle s'ouvrirait au toucher et resterait par-dessus la boîte
        if(Dock._tactile.matches) return;
        // barre à droite : bulles à gauche des icônes ; barre en bas : au-dessus
        Infobulle.attacher($items, {position : enBas ? "dessus" : "gauche"});
    }
    /**
    * Largeur de la page du jeu recouverte par la barre toujours visible à droite (fenêtre trop étroite), donnée aux styles
    * dans --o-reserve : les convois de la page Commerce et la synthèse s'arrêtent avant la barre.
    */
    static reserverPlace()
    {
        const barre = document.getElementById("o_bandeau"), centre = document.getElementById("centre");
        let reserve = 0;
        if(barre && centre && !Dock.estEnBas() && !Dock.estMasquee())
            // bord droit de la page sans défilement horizontal, et sans la marge déjà réservée (elle ne déplace pas #centre)
            reserve = Math.min(barre.offsetWidth, Math.max(0, Math.ceil(centre.getBoundingClientRect().right + window.scrollX - (document.documentElement.clientWidth - barre.offsetWidth))));
        if(reserve === Dock._reserve) return;
        Dock._reserve = reserve;
        $("body").toggleClass("o_barreSurPage", reserve > 0)[0].style.setProperty("--o-reserve", reserve + "px");
    }
    /**
    * Vrai si la barre n'apparaît qu'à l'approche de la souris (préférence) ; jamais sur écran tactile, où rien ne l'appellerait.
    */
    static estMasquee()
    {
        return Number(monProfil.parametre["dockVisible"].valeur) === 0 && !Dock._tactile.matches;
    }
    /**
    * Position effective : la préférence, sauf sur écran étroit où la barre est forcée en bas.
    */
    static estEnBas()
    {
        return Dock._ecranEtroit.matches || Number(monProfil.parametre["dockPosition"].valeur) === 1;
    }
}
Dock._ecranEtroit = window.matchMedia("(max-width: 768px)");
// écran tactile sans souris
Dock._tactile = window.matchMedia("(hover: none)");
// apparition de la barre à droite : glissement depuis le bord droit
Dock.GLISSEMENT = [{transform : "translateX(100%)"}, {transform : "translateX(0)"}];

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
        * [data-boite, icône, infobulle]
        */
        const items = [["convois", "📦", "Demandes de convois"], ["armee", "⚔️", "Armée"], ["tdc", "📈", "Historique TDC"], ["parametre", "⚙️", "Préférences"]];
        this._html = `<div id="o_bandeau" class="${Dock.estEnBas() ? "o_toolbarBas" : "o_toolbarDroite"}" ${Number(monProfil.parametre["dockVisible"].valeur) === 1 ? "" : "style='display:none'"}>
            ${items.map(([boite, icone, titre], i) => `<div id="o_toolbarItem${i + 1}" class="o_toolbarItem" data-boite="${boite}" title="${titre}"><span class="o_toolbarIcone">${icone}</span>${boite === "convois" ? "<span id='o_badgeConvois' class='o_toolbarBadge' style='display:none'></span>" : ""}</div>`).join("\n            ")}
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
        // nombre de demandes de convois ouvertes (dernier résumé lu)
        if(typeof CommerceConvois !== "undefined") CommerceConvois.dessinerResume(Donnees.lireStockage(CommerceConvois.CLE_RESUME), $());
        $("#o_bandeau .o_toolbarItem").tooltip({
            content : function(){return $(this).prop("title");},
            hide : {effect: "fade", duration: 10}
        });
        Dock.appliquerPosition();
        // écran étroit : la barre passe en bas, et revient quand on repasse le seuil
        Dock._ecranEtroit.addEventListener("change", () => Dock.appliquerPosition());
        // selon la pref on cache l'element : il apparait quand la souris approche du bord (à moins de 60 px),
        // seulement au franchissement de ce seuil (pas d'animation relancée à chaque mouvement)
        if(Number(monProfil.parametre["dockVisible"].valeur) === 0){
            let visible = false;
            $(document).on("mousemove", (e) => {
                const enBas = Dock.estEnBas(),
                    proche = enBas ? $(window).height() - e.clientY < 60 : $(window).width() - e.clientX < 60;
                if(proche === visible) return;
                visible = proche;
                if(enBas)
                    proche ? $("#o_bandeau").slideDown(500) : $("#o_bandeau").slideUp(500);
                else
                    proche ? $("#o_bandeau").show("slide", {direction : "right"}, 500) : $("#o_bandeau").hide("slide", {direction : "right"}, 500);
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
            position = enBas ? {my : "center top", at : "center bottom+10"} : {my : "left+10 center", at : "right center"};
        $("#o_bandeau").toggleClass("o_toolbarBas", enBas).toggleClass("o_toolbarDroite", !enBas).find(".o_toolbarItem").each((i, elt) => {
            if($(elt).tooltip("instance")) $(elt).tooltip("option", "position", position);
        });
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

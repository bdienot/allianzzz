/*
 * page/Chat.js
 * Chat d'alliance : citations et émoticônes.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour les chats.
*
* @class PageChat
* @constructor
*/
class PageChat
{
    constructor()
    {
        /**
        * Compteur pour l'autoactualisation
        */
        this._timeoutChat = -1;
    }
    executer()
    {
        // fonction plus
        if(!Jeu.comptePlus) this.plus();
        // Couleur du texte
        this.couleur();
        // Emoticone
        this.emoticone();
        // Reaffichage message
        this.afficheMessage();
        // Modification pour l'envoie du formulaire
        $("#message").on("keypress", (e) => {
            let code = e.keyCode || e.which;
            if(code === 13)
                this.parserMessage();
        });
        $("input[name='Envoyer']").click((e) => {this.parserMessage();});
        return this;
    }
    /**
    * Change l'apparance de l'affichage des messages, "Pseudo (datetime) :" au lieu de "datetime pseudo :"
    *
    * @private
    * @method afficheMessage
    */
    afficheMessage()
    {
        // ajoute du cite sur les anciens messages
        $("#anciensMessages p, #nouveauxMessages p").each((i, elt) => PageChat.ajouterCiter($(elt)));
        // « citer » : un seul gestionnaire délégué, valable aussi pour les messages ajoutés ensuite
        $(document).off("click.o_citer").on("click.o_citer", "span[id^='o_cite']", (e) => {
            let texte = this.citerMessage(e);
            texte.length && $("#message").val(`[i]${texte}[/i] // `).focus();
        });
        // ajotu du cite pour les nouveaux messages
        Dom.surAjout("#nouveauxMessages", (e) => {
            let element = $(e.target);
            if(element.is("p") && !element.hasClass("o_parsed")){
                element.addClass("o_parsed");
                PageChat.ajouterCiter(element);
            }
        });
        return this;
    }
    /**
    * Insère le lien « citer » avant le troisième « : » d'un message (celui qui suit l'heure et le pseudo).
    *
    * @static
    * @param {Object} message objet jQuery du paragraphe du message
    */
    static ajouterCiter(message)
    {
        let nth = 0;
        message.html(message.html().replace(/:/g, (match) => ++nth === 3 ? ` <span id="o_cite${message.attr("id")}" class="o_reduce o_souligne o_cursor">citer</span> :` : match));
    }
    getMessage()
    {
        return $.ajax({url : location.origin + "/appelAjax.php", data : "actualiserChat=" + ($(".titre:first").text().includes("Alliance") ? "alliance" : "general")});
    }
    /**
    * Ajoute la Couleur, options de chat.
    *
    * @private
    * @method plus
    */
    plus()
    {
        // ajout de l'auto actualisation
        $("#actualiser").after(" --- <label><input id='o_autoActualiser' type='checkbox' name='autoActualiser'/>auto</label> ");
        $("#o_autoActualiser").change(() => {
            if($("#o_autoActualiser").prop("checked"))
                this.actualiserMessage();
            else
                clearTimeout(this._timeoutChat);
        });
        // Ajout des fonctions de mise en forme
        $("#formulaireChat").append(`<div class='o_groupeBouton o_groupeBoutonChat'><span id='o_msgUp' class='option_gestion'>aA</span><span id='o_msgDown' class='option_gestion'>Aa</span></div>
            <div class='o_groupeBouton o_groupeBoutonChat'><span id='o_msgB' class='option_gestion o_gras' data-o-jeu='["miseEnForme","message","gras"]'>B</span><span id='o_msgI' class='option_gestion' data-o-jeu='["miseEnForme","message","italic"]'><em>I</em></span><span id='o_msgU' class='option_gestion' data-o-jeu='["miseEnForme","message","souligne"]' style='text-decoration:underline'>U</span></div>
            <div class='o_groupeBouton o_groupeBoutonChat'><span id='o_msgImg' class='option_gestion' data-o-jeu='["miseEnForme","message","img"]'><img height='12' src='images/BBCode/picture.png' title='Image' /></span><span id='o_msgLink' class='option_gestion' data-o-jeu='["miseEnForme","message","url"]'><img height='12' src='images/BBCode/link.png' title='Lien' /></span><span id='o_msgPlay' class='option_gestion' data-o-jeu='["miseEnForme","message","player"]'><img height='12' src='images/BBCode/membre.gif' title='Pseudo'/></span><span id='o_msgAlly' class='option_gestion' data-o-jeu='["miseEnForme","message","ally"]'><img height='12' src='images/BBCode/groupe.gif' title='Alliance'/></span></div>`);

        $("#o_msgUp").click((e) => {
            e.preventDefault();
            $("#message").val("[size=4]" + $("#message").val() + "[/size]");
            $("#message")[0].selectionStart += 8;
            $("#message")[0].selectionEnd -= 7;
            $("#message").focus();
        });
        $("#o_msgDown").click((e) => {
            e.preventDefault();
            $("#message").val("[size=2]" + $("#message").val() + "[/size]");
            $("#message")[0].selectionStart += 8;
            $("#message")[0].selectionEnd -= 7;
            $("#message").focus();
        });
        $("#o_msgB, #o_msgI, #o_msgU, #o_msgImg, #o_msgLink, #o_msgPlay, #o_msgAlly").click((e) => {e.preventDefault();});
        // Ajout des emoticone
        $("#listeSmiley20").html(LISTESMILEY1);
        $("#listeSmiley30").html(LISTESMILEY2);
        $("#listeSmiley40").html(LISTESMILEY3);
        $("#listeSmiley50").html(LISTESMILEY4);
        $("#listeSmiley60").html(LISTESMILEY5);
        $("#listeSmiley70").html(LISTESMILEY6);
    }
    actualiserMessage(nbTour = 40)
    {
        if(nbTour){
            this.getMessage().then((data) => {
                $("#anciensMessages").prepend($('#nouveauxMessages').html());
                $("#nouveauxMessages").html(data.message);
                $("#NonLuMess").html(data.NonLuMess);
                $("#NonLuRapComb").html(data.NonLuRapComb);
                $("#NonLuRapChass").html(data.NonLuRapChass);
            }, (jqXHR, textStatus, errorThrown) => {
                Toast.afficher({...TOAST_ERROR, text : "Mise à jour des messages impossible."});
            });
            this._timeoutChat = setTimeout(() => {this.actualiserMessage(--nbTour);}, 5000);
        }else
            $("#o_autoActualiser").prop("checked", false);
        return this;
    }
    citerMessage(e)
    {
        let clone = $(e.currentTarget).parent().clone();
        $("span", clone).remove();
        let texte = clone.text();
        if(texte.length > 80) texte = texte.substring(0, 80) + "...";
        return texte;
    }
    /**
    * Parse le message pour convertir les smiley par le bbcode correspondant.
    *
    * @private
    * @method parserMessage
    */
    parserMessage()
    {
        let color = $("#inputCouleur").val();
        if(color !== "000000" && color !== "0000000")
            $("#message").val("[color=#" + color + "]" + $("#message").val() + "[/color]");
        return this;
    }
    /**
    * Ajoute/modifie le color picker.
    *
    * @private
    * @method couleur
    */
    couleur()
    {
        $("#inputCouleur").val(monProfil.parametre["couleurChat"].valeur.substring(1));
        $("#boutonCouleur").remove();
        $("#smileySuivant0").after(`<span><input id='o_couleurChat' type='color' name='couleur' value='${monProfil.parametre["couleurChat"].valeur}'/></span>`);
        $("#o_couleurChat").change((e) => {
            let color = e.currentTarget.value;
            $("#inputCouleur").val(color.substring(1));
            monProfil.parametre["couleurChat"].valeur = color;
            monProfil.parametre["couleurChat"].sauvegarde();
        });
    }
    /**
    * Ajoute les emoticones de base pour les non compte+.
    *
    * @private
    * @method emoticone
    */
    emoticone()
    {
        // (les émoticônes hébergées sur un ancien site ont disparu avec lui)
        // Flèches précédente / suivante : éléments neufs (sans les attributs ni les gestionnaires du jeu)
        $("#smileyPrecedent0, #smileySuivant0").replaceWith(function(){ return `<span id="${this.id}"></span>`; });
        Jeu.flechesSmiley(0);
    }
}

/*
 * page/Messagerie.js
 * Messagerie : couleurs des titres, copie des rapports de combat et émoticônes.
 * Hraesvelg
 **********************************************************************/

/**
* Classe de fonction pour la page /messagerie.php.
*
* @class PageMessagerie
* @constructor
*/
class PageMessagerie
{
    executer()
    {
        // ajout des boutons pour les nouveaux messages
        if(!Jeu.comptePlus) this.plus(0);
        this.couleurMessage();
        // Evenement lorsque de nouveaux elements sont affiches
        this.analyseMessage();
        return this;
    }
    analyseMessage()
    {
        // Listener pour l'ouverture des rapports de combat (l'analyse des rapports n'est pas reprise ici : on n'ajoute que la copie).
        Dom.surAjout("#corps_messagerie", (e) => {
            // Si on ouvre le message pour la première fois
            if($(e.target).hasClass("contenu_conversation")){
                // correction pour chrome
                $(".message").removeAttr("colspan");
                let titreMess = $(e.target).prev().prev().find(".td_objet").text();
                // Si on est sur des rapports de combat
                if(titreMess.includes("Attaque réussie") || titreMess.includes("Attaque échouée") || titreMess.includes("Invasion") || titreMess.includes("Rebellion"))
                    this.optionMessage($(e.target).find(".message:first").parent().attr("id"));
                // Ajout des balises de mise en forme pour envoyer des messages
                if($(e.target).find("div[id^='champ_bbcode_']").length && !Jeu.comptePlus)
                    this.plus($(e.target).find("div[id^='champ_bbcode_']").attr("id").match(/\d+$/));
            }
            if($(e.target).attr("id") && $(e.target).attr("id").includes("liste_conversations"))
                this.couleurMessage();
        });
    }
    plus(id)
    {
        let champsReponse = Number(id) !== 0 ? "champ_reponse_" + id : "message_envoi";
        $("#smileySuivant" + id).after(` <span style='cursor:pointer;position:relative;top:3px;'>
            <span style="position:relative;top:-4px"><input id="o_colorMess${champsReponse}" type="color" name="couleur" value="${monProfil.parametre["couleurMessagerie"].valeur}"/></span>
            <img data-o-jeu='["miseEnForme","${champsReponse}","gras"]' title='Gras' src='images/BBCode/bold.png'>
            <img data-o-jeu='["miseEnForme","${champsReponse}","italic"]' title='Italique' src='images/BBCode/italic.png'>
            <img data-o-jeu='["miseEnForme","${champsReponse}","souligne"]' title='Souligné' src='images/BBCode/underline.png'>
            <img data-o-jeu='["miseEnForme","${champsReponse}","img"]' title='Image' src='images/BBCode/picture.png'>
            <img data-o-jeu='["miseEnForme","${champsReponse}","url"]' title='Lien' src='images/BBCode/link.png'>
            <img data-o-jeu='["miseEnForme","${champsReponse}","player"]' title='Pseudo' src='images/BBCode/membre.gif' height='15'>
            <img data-o-jeu='["miseEnForme","${champsReponse}","ally"]' title='Alliance' src='images/BBCode/groupe.gif' height='15'>
            </span>`);
        // event sur le changement de couleur
        $("#o_colorMess" + champsReponse).change((e) => {
            let color = e.currentTarget.value;
            monProfil.parametre["couleurMessagerie"].valeur = color;
            monProfil.parametre["couleurMessagerie"].sauvegarde();
        });
        $(`#${Number(id) !== 0 ? "repondre_tous_" + id : "bt_envoi_message"}`).click((e) => {
            let color = $("#o_colorMess" + champsReponse).val(), idChamps = `#${Number(id) !== 0 ? "champ_reponse_" + id : "message_envoi"}`;
            if(color !== "#000000")
                $(idChamps).val("[color=" + color + "]" + $(idChamps).val() + "[/color]");
        });
        // Ajoute des emoticones
        $("#listeSmiley2" + id).html(LISTESMILEY1.replace(/message/g, champsReponse));
        $("#listeSmiley3" + id).html(LISTESMILEY2.replace(/message/g, champsReponse));
        $("#listeSmiley4" + id).html(LISTESMILEY3.replace(/message/g, champsReponse));
        $("#listeSmiley5" + id).html(LISTESMILEY4.replace(/message/g, champsReponse));
        $("#listeSmiley6" + id).html(LISTESMILEY5.replace(/message/g, champsReponse));
        $("#listeSmiley7" + id).html(LISTESMILEY6.replace(/message/g, champsReponse));
        // event pour selectionner les listes de smiley
        if(Number(id) !== 0){
            if($("#tousLesSmiley" + id).find("div:visible").length)
                $("#smileySuivant" + id + ", #smileyPrecedent" + id).toggle();
            $("#smileySuivant" + id).prev().click((e) => {$("#smileySuivant" + id + ", #smileyPrecedent" + id).toggle();});
        }
        // event pour selectionner la liste precedente / suivante
        Jeu.flechesSmiley(id);
        return this;
    }
    /**
    * Bouton de copie d'une conversation de rapports de combat, mise en forme pour le forum.
    *
    * @param {String} id_conv id de la conversation
    */
    optionMessage(id_conv)
    {
        $("#" + id_conv + " td:eq(0)").append(`<div class="o_cursor_copy o_groupeBoutonMess"><img id="o_copier_${id_conv}" src="${IMG_COPIER}" height="16" alt="copy" title="copier dans le presse papier"/></div>`);
        copierAuClic("#o_copier_" + id_conv, () => this.formatMessage(id_conv), "Le rapport a été correctement copié dans le presse papier.", "Une erreur a été rencontrée, la copie a échoué.");
    }
    /**
    * Ajout d'un code couleur sur les messages : rouge pour une perte, vert pour une victoire.
    * Un vol ou une invasion est vert si son auteur est membre de l'alliance (liste des membres en cache).
    *
    * @param {Object} membres membres de l'alliance par pseudo (Alliance.chargerMembres)
    */
    couleurMessage(membres = Alliance.chargerMembres())
    {
        const contient = (titre, mots) => mots.some((mot) => titre.includes(mot));
        $("tr[id^='conversation_']").each((i, elt) => {
            let titre = $(elt).find("td:eq(3) .intitule_message").text(), color = "";
            // une colonie perdue est toujours rouge
            // Attaque échouée contre xXx : votre armée...
            if(contient(titre, ["Colonie perdue", "conquis par", "Attaque échouée contre", "Rebellion échouée"]))
                color = "o_red";
            // Colonie conquise est toujours verte
            // Butin chez Verratti : ...
            // Attaque réussie contre xXx : votre armée...
            else if(contient(titre, ["Colonie conquise", "Butin chez", "Attaque réussie contre", "Rebellion réussie"]))
                color = "o_green";
            // Vol par XxX : .
            // Invasion de xXx: votre armée
            // pseudo de l'auteur : le jeu colle « : » au pseudo dans les invasions (« Invasion de xXx: »)
            else if(contient(titre, ["Vol par", "Invasion"])){
                const auteur = (/(?:Vol par|Invasion de) ([^\s:]+)/.exec(titre) || [])[1];
                color = auteur && Object.prototype.hasOwnProperty.call(membres, auteur) ? "o_green" : "o_red";
            }
            if(color) $(elt).find("td:eq(3)").children().addClass(color);
        });
        return this;
    }
    formatMessage(id_conv)
    {
        let html = ``;
        // pour chaque message de la conversation (attaque terrain + dome + loge par exemple)
        $("#" + id_conv).parent().find("tr[id^='message_']").each((i, elt) => {
            let message = $(elt).find(".message").clone(), pseudo = "";
            // on remplace les br par des retours à la ligne
            message.find("br").replaceWith("\n");
            // en fonction du rc on on met en evidence l'ennemie
            let texte = message.text();
            if(texte.includes("Vous attaquez")){
                pseudo = texte.split("e de ")[1].split("\nTroupes")[0].split(",")[0];
                // on met en gras l'armée
                texte = texte.replace("Troupes en défense : ", "Troupes en défense : [b]");
                texte = texte.replace("Vous infligez", "[/b]Vous infligez");
            }else{
                pseudo = texte.split(" attaque")[0];
                // on met en gras l'armée
                texte = texte.replace("Troupes en attaque : ", "Troupes en attaque : [b]");
                texte = texte.replace("Troupes en défense : ", "[/b]Troupes en défense : ");
            }
            // on met le lien sur le joueur
            texte = texte.replace(pseudo, "[player]" + pseudo + "[/player]");
            // on met en gras le lieu
            texte = texte.replace(/Terrain de Chasse/gi, "[b]Terrain de Chasse[/b]").replace(/fourmilière/gi, "[b]fourmilière[/b]").replace(/Loge Impériale/gi, "[b]Loge Impériale[/b]");
            // on ajoute l'heure du RC
            html += "[b]" + $(elt).find(".expe span > span").text() + "[/b] " + texte + "\n";
        });
        return html;
    }
}

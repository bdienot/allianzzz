// Forum d'alliance simulé : une section « Convois Allianzzz » (970), des sujets et des messages, avec le rendu du jeu.
// L'auteur d'un envoi est w.monProfil.pseudo.
module.exports = (w) => {
    const xml = (html, cible = "alliance") => new w.DOMParser().parseFromString(`<?xml version="1.0" encoding="utf-8" ?><xjx><cmd n="as" t="xiti" p="innerHTML"><![CDATA[]]></cmd><cmd n="as" t="${cible}" p="innerHTML"><![CDATA[${html}]]></cmd></xjx>`, "text/xml"),
        reponse = (html, cible) => Promise.resolve(xml(html, cible)), echappe = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    let message = 9000, sujet = 600;
    const forum = {
        sujets : [], ecritures : [], lus : [], listes : 0, perdre : false, panneSujet : null, panneEcriture : false, date : "aujourd'hui à 10h00",
        _message(texte){ return {id : ++message, auteur : w.monProfil.pseudo, texte, date : forum.date}; },
        // sujet déjà là, d'un auteur et d'une date donnés
        poser(titre, messages, auteur = messages[0].auteur){
            const id = String(++sujet);
            forum.sujets.push({id, titre, auteur, messages : messages.map((m, i) => ({id : i ? ++message : Number(id), date : forum.date, auteur, premier : !i, ...m}))});
            return id;
        },
        client : {
            creerSujet(titre, texte, section, type = "normal", modifiable = true){
                if(forum.panneEcriture) return Promise.reject(new Error("réseau"));
                forum.ecritures.push("creer:" + titre);
                if(!forum.perdre){
                    forum.poser(titre, [{texte}], w.monProfil.pseudo);
                    Object.assign(forum.sujets.at(-1), {important : type === "important", modifiable});
                }
                return Promise.resolve();
            },
            envoyerMessage(id, texte){
                if(forum.panneEcriture) return Promise.reject(new Error("réseau"));
                forum.ecritures.push("msg" + id + ":" + texte);
                if(!forum.perdre) forum.sujets.find((x) => x.id === String(id)).messages.push(forum._message(texte));
                return Promise.resolve();
            },
            modifierMessage(id, texte){
                forum.ecritures.push("modif" + id);
                const m = forum.sujets.flatMap((x) => x.messages).find((y) => String(y.id) === String(id));
                if(m.premier || m.auteur !== w.monProfil.pseudo) throw new Error("message d'un autre");
                m.texte = texte;
                return Promise.resolve();
            },
            modifierSujet(titre, texte, id, {important = false, modifiable = true} = {}){
                forum.ecritures.push("titre:" + titre);
                const x = forum.sujets.find((y) => y.id === String(id));
                x.titre = titre; Object.assign(x, {important, modifiable}); x.messages[0].texte = texte;
                return Promise.resolve();
            },
            consulterSection(){
                forum.listes++;
                return reponse('<span class="forum970 ligne_paire">Convois Allianzzz</span><form id="form_cat"><table>' + forum.sujets.map((x) => `<tr><td rowspan=2></td><td><a class="topic_forum" href="#" onclick="xajax_callGetTopic(${x.id}); return false;">${echappe(x.titre)}</a></td><td rowspan=2><div>${x.messages.at(-1).date}</div></td></tr><tr><td><div>par <a href="Membre.php?Pseudo=x">${x.auteur}</a> | <strong>${x.messages.length - 1}</strong> réponse</div></td></tr>`).join("") + "</table></form>");
            },
            consulterSujet(id){
                forum.lus.push(String(id));
                if(forum.panneSujet === String(id)) return reponse("", "forum");
                const x = forum.sujets.find((y) => y.id === String(id));
                return reponse(`<h2>${echappe(x.titre)}</h2>` + x.messages.map((m) => `<div class="auteurForum"><a href="Membre.php?Pseudo=x">${m.auteur}</a><br/><span> ${m.date}</span></div><div class="messageForum contenuJoueur"><div id="${m.premier ? "editTopic" : "editMessage"}${m.id}">${echappe(m.texte).replace(/\n/g, "<br />")}</div></div><hr/>`).join(""), "forum");
            }
        },
        // section connue et vérifiée, caches vides
        ouvrir(){
            w.localStorage.setItem(w.ForumConvois.CLE_SECTION, "970");
            w.localStorage.setItem(w.ForumConvois.CLE_VERIFIEE, String(Date.now()));
        }
    };
    return forum;
};

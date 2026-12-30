/*
 * service/ConvoisRecus.js
 * Convois reçus par le joueur, lus dans les messages du jeu (« Convoi reçu de … ») : les convois vraiment livrés.
 **********************************************************************/

/**
* Le jeu envoie au destinataire de chaque convoi arrivé un message de « Fourmizzz », titré « Convoi reçu de Pseudo : N »,
* dont le texte est « 23/12/26 à 18h37 Pseudo vient de vous livrer 0 et 6 695 070 . » (pommes, puis bois ; heure de
* Paris, celle de l'arrivée). Les convois d'un même expéditeur sont rangés dans une même conversation. Les conversations
* déjà lues sont gardées (CLE) : une conversation n'est relue que si sa ligne de la liste a changé (nouveau convoi).
* Ouvrir une conversation la marque comme lue dans le jeu.
*
* @class ConvoisRecus
*/
class ConvoisRecus
{
    /**
    * Convoi reçu d'un message du jeu ; null pour un autre message.
    *
    * @param {String} texte texte du sous-message, date comprise
    * @return {Object|null} {date (ms), de, nourriture, materiaux}
    */
    static lireMessage(texte)
    {
        const t = String(texte || "").replace(/[\s\u00a0\u202f]+/g, " "),
            m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{2}) à (\d{1,2})h(\d{2}) ?(.+?) vient de vous livrer ([\d .]+?) et ([\d .]+?) ?\./);
        if(!m) return null;
        const jour = `20${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`, nombre = (v) => parseInt(v.replace(/\D/g, "")) || 0,
            date = Chaine.instantParis(jour, m[4], m[5]);
        if(!date) return null;
        return {date, de : m[6].trim(), nourriture : nombre(m[7]), materiaux : nombre(m[8])};
    }
    /**
    * Convois reçus déjà lus par ce navigateur, sans requête (affichage immédiat).
    */
    static gardes(depuis = 0)
    {
        return Object.entries(Donnees.lireStockage(ConvoisRecus.CLE, {}).recus || {}).map(([id, c]) => ({id, ...c})).filter((c) => c.date >= depuis);
    }
    /**
    * Convois reçus depuis un instant, d'après la messagerie (première page de la liste, la plus récente).
    * À appeler sous le verrou ConvoisRecus.CLE, sans le reprendre ici : un verrou repris par son détenteur l'attend sans fin.
    *
    * @param {Number} depuis ms : les convois arrivés avant sont ignorés
    * @param {Progression} progression avancement des lectures
    * @return {Promise<Object>} {recus : [{id, date, de, nourriture, materiaux}] triés par date, incomplet (une conversation illisible)}
    */
    static async lire(depuis = 0, maintenant = Date.now(), progression = null)
    {
        const garde = Donnees.lireStockage(ConvoisRecus.CLE, {}), conversations = garde.conversations || {}, recus = garde.recus || {};
        const resultat = (r, incomplet) => ({recus : Object.entries(r).map(([id, c]) => ({id, ...c})).filter((c) => c.date >= depuis).sort((a, b) => a.date - b.date), incomplet});
        // messagerie lue il y a moins de PAUSE_LISTE : les convois gardés suffisent (la vue est relue après chaque action)
        if(garde.lu && maintenant - garde.lu >= 0 && maintenant - garde.lu < ConvoisRecus.PAUSE_LISTE) return resultat(recus, false);
        progression?.prevoir(1, "Messages de convois reçus");
        const liste = Dom.parseHtml(await RequeteJeu.fetch({url : `${location.origin}/messagerie.php`, type : "GET", dataType : "html"}));
        progression?.avancer();
        // page sans la liste (maintenance, session expirée) : rien n'est conclu, les conversations lues ne sont pas oubliées
        if(!liste.find("#table_liste_conversations").length) throw new Error("liste des messages absente de la page reçue");
        let incomplet = false;
        const lignes = liste.find("tr[id^='conversation_']").toArray().filter((tr) => /Convoi reçu de/.test($(tr).text()));
        const signer = (tr) => $(tr).text().replace(/\s+/g, " ").trim();
        progression?.prevoir(lignes.filter((tr) => conversations[tr.id.replace(/\D/g, "")] !== signer(tr)).length, "Messages de convois reçus");
        for(const tr of lignes){
            const id = tr.id.replace(/\D/g, ""), signature = signer(tr);
            if(conversations[id] === signature) continue;
            let page;
            try{
                page = Dom.parseHtml(await RequeteJeu.fetch({url : `${location.origin}/messagerie.php`, type : "POST", data : {traitement : "afficher", conversation : id}, dataType : "html"}));
            }catch(erreur){
                incomplet = true;
                continue;
            }finally{
                progression?.avancer();
            }
            const messages = page.find("tr[id^='message_']");
            if(!messages.length){
                incomplet = true;
                continue;
            }
            messages.each((i, m) => {
                // date (cellule de l'expéditeur) puis texte, séparés : les cellules collées ne se confondent pas
                const expe = $(m).find("td.expe").text(), corps = $(m).find("td.message").text(),
                    recu = ConvoisRecus.lireMessage(expe && corps ? expe + " " + corps : $(m).text());
                if(recu) recus[m.id.replace(/\D/g, "")] = recu;
            });
            conversations[id] = signature;
        }
        // convois de plus de DUREE jours oubliés ; conversations disparues de la liste aussi
        const gardes = Object.fromEntries(Object.entries(recus).filter(([, r]) => maintenant - r.date < ConvoisRecus.DUREE));
        const presentes = new Set(lignes.map((tr) => tr.id.replace(/\D/g, "")));
        try{
            const actuel = Donnees.lireStockage(ConvoisRecus.CLE, {});
            Donnees.ecrireStockage(ConvoisRecus.CLE, {...actuel, conversations : Object.fromEntries(Object.entries(conversations).filter(([id]) => presentes.has(id))),
                recus : gardes, lu : incomplet ? 0 : maintenant});
        }catch(e){}
        return resultat(gardes, incomplet);
    }
}
// convois reçus et conversations lues
ConvoisRecus.CLE = "allianzzz_convoisRecus";
// durée de garde d'un convoi reçu (ms)
ConvoisRecus.DUREE = 15 * 24 * 3600 * 1000;
// délai minimal entre deux lectures de la liste des messages (ms)
ConvoisRecus.PAUSE_LISTE = 2 * 60 * 1000;
// (la pause entre requêtes est assurée par RequeteJeu)

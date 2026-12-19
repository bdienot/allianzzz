/*
 * service/HorlogeJeu.js
 * Adapté d'un code de GuiEpi (GPL-3.0).
 **********************************************************************/

/**
* Heure du serveur du jeu, à la seconde près.
*
* Le serveur date chaque réponse (en-tête HTTP Date, à la seconde, tronquée). Une réponse datée D,
* reçue entre t0 (envoi) et t1 (réception) en heure du PC, dit que l'écart serveur − PC est compris
* entre D − t1 et D + 1 s − t0. Chaque mesure resserre cet intervalle : les mesures suivantes sont
* envoyées pour que la date du serveur tombe pile sur un changement de seconde d'après l'estimation,
* ce qui coupe l'intervalle à peu près en deux à chaque fois.
*
* On interroge en HEAD une image statique du jeu : rien n'est téléchargé, aucune page n'est exécutée.
* L'écart est gardé une heure (l'horloge du PC dérive très peu entre-temps).
*
* @class HorlogeJeu
*/
class HorlogeJeu
{
    /**
    * Écart mémorisé {ecart (ms, serveur − PC), marge (ms), quand}, ou null s'il est absent ou trop vieux.
    */
    static memorise()
    {
        try{
            const m = Donnees.lireStockage(HorlogeJeu.CLE);
            const age = m ? Date.now() - m.quand : -1;
            // âge négatif : l'horloge du PC a reculé depuis la mesure
            if(age >= 0 && age < HorlogeJeu.DUREE) return m;
        }catch(e){}
        return null;
    }
    /**
    * Intervalle [bas, haut] de l'écart serveur − PC donné par une réponse envoyée à t0 et reçue à t1.
    *
    * @private
    */
    static _intervalle(t0, t1, xhr)
    {
        const date = Date.parse((xhr && xhr.getResponseHeader && xhr.getResponseHeader("Date")) || "");
        if(isNaN(date)) return null;
        return {bas : date - t1, haut : date + 1000 - t0, trajet : t1 - t0};
    }
    /**
    * Mesure l'écart serveur − PC.
    *
    * @return {Promise<Object>} {ecart, marge, quand}
    */
    static synchroniser()
    {
        let bas = -Infinity, haut = Infinity, trajet = 0;
        const mesure = (n) => new Promise((resolve, reject) => {
            const t0 = Date.now();
            $.ajax({type : "HEAD", url : location.origin + HorlogeJeu.URL, cache : false}).always((a, s, b) => {
                // jqXHR : 3e argument en succès, 1er en échec
                const xhr = a && a.getResponseHeader ? a : b, i = HorlogeJeu._intervalle(t0, Date.now(), xhr);
                if(!i) return reject(new Error("réponse du serveur sans date"));
                // intervalles incompatibles (horloge du PC changée en cours) : on repart de cette mesure
                if(i.bas > haut || i.haut < bas){
                    bas = i.bas;
                    haut = i.haut;
                }else{
                    bas = Math.max(bas, i.bas);
                    haut = Math.min(haut, i.haut);
                }
                trajet = i.trajet;
                resolve();
            });
        }).then(() => {
            if(n <= 1) return;
            // prochain changement de seconde du serveur, d'après l'estimation, atteint par la requête à mi-trajet
            const ecart = (bas + haut) / 2, cible = Math.ceil((Date.now() + ecart + trajet / 2 + 50) / 1000) * 1000, attente = cible - ecart - trajet / 2 - Date.now();
            return new Promise((r) => setTimeout(r, Math.max(0, attente))).then(() => mesure(n - 1));
        });
        return mesure(HorlogeJeu.MESURES).then(() => {
            const m = {ecart : Math.round((bas + haut) / 2), marge : Math.round((haut - bas) / 2), quand : Date.now()};
            Donnees.ecrireStockage(HorlogeJeu.CLE, m);
            return m;
        });
    }
    /**
    * Heure du jeu (Paris) au format 17:16:01.
    */
    static format(ms)
    {
        return new Date(ms).toLocaleTimeString("fr-FR", {timeZone : "Europe/Paris", hour12 : false});
    }
    /**
    * « 1,2 s de retard » / « 0,3 s d'avance » sur le serveur.
    */
    static decalage(ecart)
    {
        const s = (Math.abs(ecart) / 1000).toLocaleString("fr-FR", {maximumFractionDigits : 1});
        return ecart >= 0 ? `${s} s de retard` : `${s} s d'avance`;
    }
    /**
    * Place l'horloge en tête du contenu de la boîte d'infos du jeu, si elle n'y est pas
    * (la ponte depuis la boîte Ponte remplace ce contenu : l'horloge y revient à la seconde suivante).
    *
    * @private
    * @return {Boolean} false si la boîte d'infos est absente
    */
    static _placer(texte, titre)
    {
        const $contenu = $("#boiteInfo .contenu_boite_info");
        if(!$contenu.length) return false;
        if(!$("#o_horlogeJeu").length){
            $contenu.prepend(`<div id="o_horlogeJeu" class="o_centre o_cursor"><span class="o_gras"></span></div>`);
            HorlogeJeu._suivre($contenu[0]);
        }
        $("#o_horlogeJeu").attr("title", titre).find("span").text(texte);
        return true;
    }
    /**
    * Suit la hauteur de la boîte d'infos pour que la boîte du dessous (Compte+) ne la chevauche pas.
    *
    * @private
    */
    static _suivre(contenu)
    {
        if(!HorlogeJeu._observateur){
            HorlogeJeu._observateur = new ResizeObserver(() => HorlogeJeu._decaler());
            $(window).on("resize", () => HorlogeJeu._decaler());
        }
        HorlogeJeu._observateur.disconnect();
        HorlogeJeu._observateur.observe(contenu);
        HorlogeJeu._decaler();
    }
    /**
    * Descend la boîte Compte+ de ce qu'il faut pour laisser quelques pixels sous la boîte d'infos.
    *
    * @private
    */
    static _decaler()
    {
        const contenu = $("#boiteInfo .contenu_boite_info")[0], boite = document.getElementById("boiteComptePlus");
        if(!contenu || !boite || !contenu.offsetHeight) return;
        boite.style.marginTop = "";
        const ecart = Math.ceil(contenu.getBoundingClientRect().bottom + 4 - boite.getBoundingClientRect().top);
        if(ecart > 0) boite.style.marginTop = ecart + "px";
    }
    /**
    * Affiche l'horloge sous le titre de la boîte d'infos, mise à jour au changement de seconde du serveur.
    * Un clic la resynchronise.
    */
    static afficher()
    {
        let m = null, minuterie = null, enCours = false, texte = "…", titre = "Heure du jeu : synchronisation avec le serveur…";
        const tic = () => {
            const ms = Date.now() + m.ecart;
            texte = HorlogeJeu.format(ms);
            HorlogeJeu._placer(texte, titre);
            // resynchronisation quand l'écart a vieilli (page laissée ouverte)
            if(Date.now() - m.quand > HorlogeJeu.DUREE) return lancer(true);
            minuterie = setTimeout(tic, 1000 - (ms % 1000) + 5);
        };
        const lancer = (forcer) => {
            if(enCours) return;
            enCours = true;
            clearTimeout(minuterie);
            const memo = !forcer && HorlogeJeu.memorise();
            titre = "Heure du jeu : synchronisation avec le serveur…";
            HorlogeJeu._placer(texte, titre);
            Promise.resolve(memo || HorlogeJeu.synchroniser()).finally(() => enCours = false).then((r) => {
                m = r;
                titre = `Heure du jeu, à ±${m.marge} ms près (votre PC a ${HorlogeJeu.decalage(m.ecart)}). Clic : resynchroniser.`;
                tic();
            }, () => {
                texte = "Heure indisponible";
                titre = "Heure du jeu : le serveur n'a pas donné son heure. Clic : réessayer.";
                HorlogeJeu._placer(texte, titre);
            });
        };
        if(!HorlogeJeu._placer(texte, titre)) return;
        $(document).on("click", "#o_horlogeJeu", () => lancer(true));
        lancer(false);
    }
}
HorlogeJeu.CLE = "allianzzz_horlogeJeu";
HorlogeJeu.DUREE = 60 * 60 * 1000; // la dérive d'une horloge de PC reste négligeable sur une heure
HorlogeJeu.MESURES = 8;
HorlogeJeu.URL = "/images/icone/horloge.png";

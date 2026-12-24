/*
 * service/Chaine.js
 * Chaîne de l'alliance, version simple : la part du jour de chaque membre.
 **********************************************************************/

/**
* La production de bois de l'alliance (terrain de chasse × Chaine.BOIS_PAR_CM2 par jour) est partagée en parts égales :
* chacun reçoit la différence entre la part et sa production, ou envoie son excédent. Calculée par l'extension de chaque
* membre, à partir des terrains de la liste des membres (Alliance) : pas de calcul central, pas d'assignation. Les
* receveurs publient une demande (bouton « Demander ma part »), les donneurs servent les demandes ouvertes.
* Simplifications : seul le bois compte, la part de la colonie d'un membre colonisé n'est pas reportée.
* Le bois envoyé pour les demandes est compté par jour (Chaine.compter), pour le compteur du donneur.
* Pas de préférence pour la masquer : un membre ne doit pas pouvoir sortir de la chaîne (ni lever la limite de « Livrer »).
*
* @class Chaine
*/
class Chaine
{
    /**
    * Terrain lu dans la liste des membres : nombre (API) ou cellule HTML « 12 345 » (page des membres).
    *
    * @return {Number} 0 s'il est illisible
    */
    static terrain(valeur)
    {
        if(typeof valeur === "number") return valeur > 0 ? valeur : 0;
        const texte = typeof Texte !== "undefined" ? Texte.texteDe(String(valeur ?? "")) : String(valeur ?? "");
        const nombre = parseInt(texte.replace(/\D/g, ""));
        return nombre > 0 ? nombre : 0;
    }
    /**
    * Part du jour de chaque membre. Un membre au terrain inconnu n'entre pas dans le partage.
    *
    * @param {Object} membres {pseudo : {terrain}} (Alliance.membresActuels)
    * @param {Object} moi {pseudo, terrain} : le terrain du joueur, plus frais que celui de la liste (0 : celui de la liste)
    * @return {Object|null} {base, membres : [{pseudo, terrain, production, part}]} (part > 0 : à recevoir, < 0 : à envoyer),
    * triés du plus gros donneur au plus gros receveur ; null sans membre au terrain connu
    */
    static parts(membres, moi = {})
    {
        const cherche = String(moi.pseudo || "").toLowerCase();
        const liste = Object.entries(membres || {}).map(([pseudo, m]) => {
            const nom = (m && m.pseudo) || pseudo,
                terrain = nom.toLowerCase() === cherche && moi.terrain > 0 ? moi.terrain : Chaine.terrain(m && m.terrain);
            return {pseudo : nom, terrain, production : terrain * Chaine.BOIS_PAR_CM2};
        }).filter((m) => m.terrain > 0);
        // aucun membre connu (liste jamais lue) : pas de part, plutôt qu'une part de 0 calculée sur le joueur seul
        if(!liste.length) return null;
        // joueur pas encore dans la liste enregistrée (arrivée récente) : il entre dans le partage avec son terrain
        if(cherche && moi.terrain > 0 && !liste.some((m) => m.pseudo.toLowerCase() === cherche))
            liste.push({pseudo : moi.pseudo, terrain : moi.terrain, production : moi.terrain * Chaine.BOIS_PAR_CM2});
        if(!liste.length) return null;
        const base = Math.round(liste.reduce((somme, m) => somme + m.production, 0) / liste.length);
        for(const m of liste) m.part = base - m.production;
        liste.sort((a, b) => a.part - b.part);
        return {base, membres : liste};
    }
    /**
    * Parts du jour de l'alliance du joueur (liste des membres enregistrée).
    */
    static partsAlliance()
    {
        const membres = typeof Alliance !== "undefined" && Alliance.membresActuels ? Alliance.membresActuels() : {},
            terrain = typeof Alliance !== "undefined" && Alliance.monTerrain ? Alliance.monTerrain() : 0;
        return Chaine.parts(membres, {pseudo : typeof monProfil !== "undefined" && monProfil ? monProfil.pseudo : "", terrain});
    }
    /**
    * La part du joueur parmi `parts` (null s'il n'y est pas).
    */
    static maPart(parts, pseudo)
    {
        if(!parts) return null;
        const cherche = String(pseudo || "").toLowerCase();
        return parts.membres.find((m) => m.pseudo.toLowerCase() === cherche) || null;
    }
    /**
    * Bois à demander : la part, limitée à la place libre de l'entrepôt de matériaux (inconnue : la part entière).
    *
    * @param {Number} part
    * @param {Number|null} placeLibre
    */
    static aDemander(part, placeLibre)
    {
        if(!(part > 0)) return 0;
        return Number.isFinite(placeLibre) && placeLibre >= 0 ? Math.min(part, Math.floor(placeLibre)) : part;
    }
    /**
    * Place libre de l'entrepôt de matériaux (niveau connu et stock lisible), sinon null.
    */
    static placeLibre()
    {
        const niveau = parseInt(typeof monProfil !== "undefined" && monProfil && monProfil.niveauConstruction ? monProfil.niveauConstruction[CONSTR.ENTREPOT_MATERIAUX] : NaN),
            stock = typeof Jeu !== "undefined" ? Jeu.materiaux : NaN;
        if(!Number.isInteger(niveau) || niveau < 0 || !Number.isFinite(stock)) return null;
        return Math.max(0, Couts.capaciteEntrepot(niveau) - stock);
    }
    /**
    * Jour courant à Paris (heure du jeu), clé du compteur.
    */
    static jour(instant = Date.now())
    {
        // heure de Paris (celle du jeu), quel que soit le fuseau de l'ordinateur
        const p = {};
        for(const {type, value} of new Intl.DateTimeFormat("en-US", {timeZone : "Europe/Paris", year : "numeric", month : "2-digit", day : "2-digit"}).formatToParts(new Date(instant))) p[type] = value;
        return `${p.year}-${p.month}-${p.day}`;
    }
    /**
    * Date et heure de Paris d'un instant : {jour (YYYY-MM-DD), jj, mm, hh, mi}.
    */
    static dateParis(instant)
    {
        const p = {};
        for(const {type, value} of new Intl.DateTimeFormat("en-US", {timeZone : "Europe/Paris", hourCycle : "h23", year : "numeric", month : "2-digit", day : "2-digit",
            hour : "2-digit", minute : "2-digit"}).formatToParts(new Date(instant))) p[type] = value;
        return {jour : `${p.year}-${p.month}-${p.day}`, jj : p.day, mm : p.month, hh : p.hour, mi : p.minute};
    }
    /**
    * Heure de Paris d'une arrivée : « 14h05 » le jour même, « 24/12 14h05 » un autre jour (heure du jeu, quel que soit le
    * fuseau de l'ordinateur).
    */
    static heureParis(instant, maintenant = Date.now())
    {
        const d = Chaine.dateParis(instant), h = `${d.hh}h${d.mi}`;
        return d.jour === Chaine.jour(maintenant) ? h : `${d.jj}/${d.mm} ${h}`;
    }
    /**
    * « 24/12 à 14h05 » (heure de Paris).
    */
    static dateHeureParis(instant)
    {
        const d = Chaine.dateParis(instant);
        return `${d.jj}/${d.mm} à ${d.hh}h${d.mi}`;
    }
    /**
    * Instant (ms) d'une heure de Paris : jour YYYY-MM-DD, heure et minute (heure d'été comprise). Le décalage est lu à
    * l'heure prise comme UTC, puis relu à l'instant corrigé (heure qui précède un changement d'heure).
    */
    static instantParis(jour, heure, minute)
    {
        const [a, m, j] = String(jour).split("-").map(Number), murale = Date.UTC(a, m - 1, j, Number(heure), Number(minute));
        if(isNaN(murale)) return null;
        const format = new Intl.DateTimeFormat("en-US", {timeZone : "Europe/Paris", hourCycle : "h23", year : "numeric", month : "2-digit", day : "2-digit", hour : "2-digit", minute : "2-digit"});
        const decalage = (instant) => {
            const p = {};
            for(const {type, value} of format.formatToParts(new Date(instant))) p[type] = Number(value);
            return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - instant;
        };
        return murale - decalage(murale - decalage(murale));
    }
    /**
    * Bois envoyé aujourd'hui pour les demandes de l'alliance (0 un autre jour).
    */
    static envoyeAujourdhui(instant = Date.now())
    {
        const compteur = Donnees.lireStockage(Chaine.CLE_JOUR);
        return compteur && compteur.jour === Chaine.jour(instant) ? Math.max(0, Number(compteur.bois) || 0) : 0;
    }
    /**
    * Ajoute (ou retire, quantité négative : convoi annulé) du bois au compteur du jour.
    */
    static compter(bois, instant = Date.now())
    {
        if(!Number.isFinite(bois) || !bois) return;
        Donnees.ecrireStockage(Chaine.CLE_JOUR, {jour : Chaine.jour(instant), bois : Math.max(0, Chaine.envoyeAujourdhui(instant) + bois)});
    }
    /**
    * Part déjà demandée aujourd'hui (« Demander ma part ») : une fois la demande close, le bouton ne revient que le
    * lendemain (sinon la part du jour serait reçue deux fois).
    */
    static demandeeAujourdhui(instant = Date.now())
    {
        return String(localStorage.getItem(Chaine.CLE_DEMANDE) || "").split("|")[0] === Chaine.jour(instant);
    }
    /**
    * Note la part demandée aujourd'hui (« jour|instant ») : l'instant laisse au forum le temps de montrer la demande.
    */
    static noterDemande(instant = Date.now())
    {
        localStorage.setItem(Chaine.CLE_DEMANDE, Chaine.jour(instant) + "|" + instant);
    }
    /**
    * Oublie la part notée quand le forum, lu en entier, ne montre aucune demande de part faite aujourd'hui (sujets
    * supprimés, publication finalement refusée) : le forum fait foi. Une note de moins de DELAI_DEMANDE est gardée.
    */
    static oublierDemande(instant = Date.now())
    {
        const [jour, quand] = String(localStorage.getItem(Chaine.CLE_DEMANDE) || "").split("|");
        if(!jour) return;
        if(jour === Chaine.jour(instant) && Number(quand) && instant - Number(quand) >= 0 && instant - Number(quand) < Chaine.DELAI_DEMANDE) return;
        localStorage.removeItem(Chaine.CLE_DEMANDE);
    }
}
// bois produit par cm² de terrain de chasse et par jour (règle de la feuille de l'alliance)
Chaine.BOIS_PAR_CM2 = 48;
// compteur du bois envoyé pour les demandes : {jour, bois}
Chaine.CLE_JOUR = "allianzzz_chaineJour";
// jour de la dernière part demandée
Chaine.CLE_DEMANDE = "allianzzz_chaineDemande";
// délai pendant lequel une part notée est gardée même si le forum ne montre pas encore la demande (ms)
Chaine.DELAI_DEMANDE = 5 * 60 * 1000;
// commentaire des demandes publiées par « Demander ma part »
Chaine.COMMENTAIRE = "Part du jour (chaîne)";

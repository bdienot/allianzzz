/*
 * service/Chaine.js
 * Chaîne de l'alliance, version simple : la part du jour de chaque membre.
 **********************************************************************/

/**
* La production de bois de l'alliance (terrain de chasse × Chaine.BOIS_PAR_CM2 par jour) est partagée en parts égales :
* chacun reçoit la différence entre la part et sa production, ou envoie son excédent. Calculée par l'extension de chaque
* membre, à partir des terrains de la liste des membres (Alliance) : pas de calcul central, pas d'assignation, pas de
* demande. La part n'est qu'indicative : ce qui est livré est compté tel quel, en dessous ou au-dessus.
* Simplifications : seul le bois compte, la part de la colonie d'un membre colonisé n'est pas reportée.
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
    * Place libre probable dans l'entrepôt d'un membre : celle de sa fiche, moins sa production et les convois arrivés
    * depuis. null sans fiche, ou si elle a plus de DUREE_FICHE.
    */
    static placeEstimee(fiche, production, arriveDepuis, maintenant = Date.now())
    {
        if(!fiche || maintenant - fiche.date > Chaine.DUREE_FICHE) return null;
        return Math.max(0, Math.floor(fiche.libre - production * Math.max(0, maintenant - fiche.date) / 86400000 - arriveDepuis));
    }
    /**
    * État du jour de chaque membre : reçu aujourd'hui (convois arrivés aujourd'hui, heure de Paris), en route (quel que soit
    * leur jour d'arrivée), envoyé (arrivé aujourd'hui ou en route), et bois qu'il est encore utile de lui livrer.
    *
    * À livrer : le plus petit de « part − reçu − en route » et « place libre − en route ». Tout ce qui est en route est
    * déduit, même ce qui arrive demain : le soir, plusieurs livreurs enverraient sinon la même part. Place inconnue : rien,
    * la part seule ne dit pas si l'entrepôt peut la contenir (bois perdu).
    *
    * @param {Object} donnees {parts (Chaine.parts), convois (ForumConvois), fiches (Map), moi, placeLibre et capacite (entrepôt du joueur, null si inconnues),
    *   releve (ms, lecture de placeLibre)}
    * @return {Array} [{pseudo, part, production, mien, libre (null : inconnue), capacite, equipe (a une fiche), recu, enRoute : [convois], route, envoye, aLivrer}]
    */
    static etats({parts, convois = [], fiches = new Map(), moi = "", placeLibre = null, capacite = null, releve = null}, maintenant = Date.now())
    {
        if(!parts) return [];
        const jour = Chaine.jour(maintenant), somme = (liste) => liste.reduce((t, c) => t + c.bois, 0), enRoute = (c) => c.arrivee > maintenant;
        return parts.membres.map((m) => {
            const cle = m.pseudo.toLowerCase(), mien = cle === String(moi).toLowerCase(),
                // le joueur : son stock affiché, qui date du chargement de la page
                fiche = mien && placeLibre !== null ? {libre : placeLibre, capacite, date : releve ?? maintenant} : fiches.get(cle) || null,
                siens = convois.filter((c) => String(c.destinataire).toLowerCase() === cle), route = siens.filter(enRoute).sort((a, b) => a.arrivee - b.arrivee),
                recu = somme(siens.filter((c) => !enRoute(c) && c.jour === jour)), bois = somme(route),
                libre = Chaine.placeEstimee(fiche, m.production, fiche ? somme(siens.filter((c) => !enRoute(c) && c.arrivee > fiche.date)) : 0, maintenant),
                aLivrer = libre === null ? 0 : Math.max(0, Math.floor(Math.min(m.part - recu - bois, libre - bois)));
            return {pseudo : m.pseudo, part : m.part, production : m.production, mien, libre, capacite : fiche ? fiche.capacite : null, equipe : !!fiche || mien, recu, enRoute : route, route : bois,
                envoye : somme(convois.filter((c) => String(c.donneur).toLowerCase() === cle && (enRoute(c) || c.jour === jour))), aLivrer};
        });
    }
    /**
    * Capacité d'un entrepôt du joueur (matériaux par défaut), null si son niveau est inconnu.
    */
    static capacite(entrepot = CONSTR.ENTREPOT_MATERIAUX)
    {
        const niveau = parseInt(typeof monProfil !== "undefined" && monProfil && monProfil.niveauConstruction ? monProfil.niveauConstruction[entrepot] : NaN);
        return Number.isInteger(niveau) && niveau >= 0 ? Couts.capaciteEntrepot(Chaine.niveauAffiche(niveau, entrepot)) : null;
    }
    /**
    * Niveau d'un entrepôt, corrigé d'après la jauge du jeu : agrandi depuis la dernière visite de la page Construction, il est
    * plus haut que le niveau retenu. Un niveau double presque la capacité : la jauge (en %) suffit à le reconnaître, sauf
    * presque vide. Le niveau retenu reste s'il convient ou si aucun autre ne convient.
    */
    static niveauAffiche(niveau, entrepot = CONSTR.ENTREPOT_MATERIAUX)
    {
        if(typeof Jeu === "undefined" || !Jeu.jauge) return niveau;
        const nourriture = entrepot === CONSTR.ENTREPOT_NOURRITURE, stock = nourriture ? Jeu.nourriture : Jeu.materiaux, jauge = Jeu.jauge(nourriture ? "nourriture" : "materiaux"),
            convient = (n) => Math.abs(Math.min(100, stock / Couts.capaciteEntrepot(n) * 100) - jauge) <= 1.5;
        if(!(jauge >= 5) || !(stock > 0) || convient(niveau)) return niveau;
        for(let n = niveau + 1 ; n <= niveau + 5 ; n++) if(convient(n)) return n;
        return niveau;
    }
    /**
    * Place libre d'un entrepôt (niveau connu et stock lisible), sinon null.
    */
    static placeLibre(entrepot = CONSTR.ENTREPOT_MATERIAUX)
    {
        const capacite = Chaine.capacite(entrepot), stock = typeof Jeu === "undefined" ? NaN : entrepot === CONSTR.ENTREPOT_NOURRITURE ? Jeu.nourriture : Jeu.materiaux;
        return capacite === null || !Number.isFinite(stock) ? null : Math.max(0, capacite - stock);
    }
    /**
    * Un entrepôt du joueur : {libre, capacite}, null si l'un des deux est inconnu.
    */
    static entrepot(entrepot)
    {
        const capacite = Chaine.capacite(entrepot), libre = Chaine.placeLibre(entrepot);
        return capacite === null || libre === null ? null : {libre, capacite};
    }
    /**
    * Jour (YYYY-MM-DD) d'un instant à Paris (heure du jeu).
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
}
// bois produit par cm² de terrain de chasse et par jour (règle de la feuille de l'alliance)
Chaine.BOIS_PAR_CM2 = 48;
// lecture du stock affiché par le jeu : au chargement de la page, il ne change plus ensuite (ms)
Chaine.RELEVE = Date.now();
// place libre publiée depuis plus longtemps : trop ancienne pour compter dessus (ms)
Chaine.DUREE_FICHE = 24 * 3600 * 1000;

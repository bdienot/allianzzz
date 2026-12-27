/*
 * service/StockageArmee.js
 * Historique de l'armée dans le stockage de l'extension (chrome.storage.local, sans limite de taille).
 **********************************************************************/

/**
* Historique de l'armée, gardé sans limite de durée, une clé par serveur (comme l'historique TDC) :
* - journal : les chasses et attaques terminées (archivées par TroupesDehors quand elles rentrent ou sont annulées) ;
* - photos : l'état de l'armée, une photo par jour au plus (la dernière lecture du jour remplace les précédentes).
*
* Entrée du journal : {type, id, unite (null si inconnue), lancee, retour, fin ("rentree"|"annulee"), terrain, cible, lieu, saisie,
*                      rapport (id du sous-message lu), pertes, apres (armée revenue, expérience comprise), echec (chasse)}
* Les rapports de chasse et d'attaque lus par AnalyseMessagerie complètent la sortie correspondante (même type, même
* heure à TOLERANCE_RAPPORT_ARMEE près, même surface ou même cible, même composition si elle est connue) ; un rapport
* sans sortie connue (lancée ailleurs, ou avant l'installation) devient une entrée à lui seul.
* Photo : {t, terrain, dome, loge, chasse, attaque, colonie} (nombre par unité, ordre d'Armee.unite)
*
* @class StockageArmee
*/
class StockageArmee
{
    /**
    * Clé de l'historique de l'armée du serveur courant.
    *
    * @private
    */
    static _cle()
    {
        return STOCKAGE_ARMEE + "_" + Donnees.serveur;
    }
    /**
    * Le stockage de l'extension est-il disponible ?
    *
    * @private
    */
    static _disponible()
    {
        return typeof chrome !== "undefined" && !!chrome.storage && !!chrome.storage.local;
    }
    /**
    * Lit l'historique de l'armée.
    *
    * @return {Promise<Object>} {journal : [...], photos : {"AAAA-MM-JJ" : photo}}
    */
    static async lire()
    {
        if(!StockageArmee._disponible()) return {journal : [], photos : {}};
        const cle = StockageArmee._cle(), lu = (await chrome.storage.local.get(cle))[cle] || {};
        return {
            journal : StockageArmee.sansDoublons(Array.isArray(lu.journal) ? lu.journal : []),
            photos : lu.photos && typeof lu.photos === "object" ? lu.photos : {}
        };
    }
    /**
    * Même sortie rapportée deux fois (rapport relu sous un autre identifiant, après une réinstallation ou un import) :
    * une entrée née d'un rapport seul (sans id ni départ) est écartée quand une autre entrée correspond (même type,
    * même heure à TOLERANCE_RAPPORT_ARMEE près, même surface ou cible, même composition) avec les mêmes pertes.
    *
    * @param {Array} journal
    * @return {Array} le journal sans ces doublons
    */
    static sansDoublons(journal)
    {
        // candidates d'une entrée : même numéro de rapport, ou retour dans la fenêtre de tolérance (index triés par retour,
        // recherche dichotomique) ; sans cela, la comparaison de chaque entrée à toutes les autres devenait très lente
        const parRapport = new Map(), fenetre = TOLERANCE_RAPPORT_ARMEE * 1000;
        journal.forEach((j, k) => {
            if(!j.rapport) return;
            const cle = String(j.rapport);
            if(!parRapport.has(cle)) parRapport.set(cle, []);
            parRapport.get(cle).push(k);
        });
        const ordre = journal.map((j, k) => k).filter((k) => journal[k].rapport && Number.isFinite(journal[k].retour))
            .sort((a, b) => journal[a].retour - journal[b].retour);
        const voisines = (retour) => {
            if(!Number.isFinite(retour)) return [];
            let bas = 0, haut = ordre.length;
            while(bas < haut){
                const milieu = (bas + haut) >> 1;
                if(journal[ordre[milieu]].retour < retour - fenetre) bas = milieu + 1;
                else haut = milieu;
            }
            const resultat = [];
            for(let n = bas; n < ordre.length && journal[ordre[n]].retour <= retour + fenetre; n++) resultat.push(ordre[n]);
            return resultat;
        };
        const ecartees = new Set();
        journal.forEach((e, i) => {
            if(e.id || e.lancee || !e.rapport) return;
            const candidates = new Set([...parRapport.get(String(e.rapport)), ...voisines(e.retour)]);
            for(const k of candidates){
                // entre deux entrées nées d'un rapport seul, la première est gardée
                if(k === i || ecartees.has(k) || !(journal[k].id || journal[k].lancee || k < i)) continue;
                if(StockageArmee._memeRapport(journal[k], e)){
                    ecartees.add(i);
                    break;
                }
            }
        });
        return ecartees.size ? journal.filter((e, i) => !ecartees.has(i)) : journal;
    }
    /**
    * Le rapport `entree` (né d'un rapport seul) est-il déjà dans le journal ? Même règle que sansDoublons, pour une
    * seule entrée : un parcours du journal, au lieu de le dédoublonner en entier à chaque rapport lu.
    *
    * @param {Object} entree
    * @param {Array} journal
    * @return {Boolean}
    */
    static dejaRapportee(entree, journal)
    {
        return journal.some((j) => StockageArmee._memeRapport(j, entree));
    }
    /**
    * `j` rapporte-t-elle la même sortie que `e` : même numéro de rapport (numéro unique du message dans le jeu), ou
    * même sortie (StockageArmee._correspond) aux mêmes pertes ?
    *
    * @private
    */
    static _memeRapport(j, e)
    {
        if(!j.rapport) return false;
        if(String(j.rapport) === String(e.rapport)) return true;
        return Array.isArray(j.unite) && Array.isArray(e.unite) && Array.isArray(j.pertes) && Array.isArray(e.pertes)
            && j.pertes.join() === e.pertes.join() && StockageArmee._correspond(j, e);
    }
    /**
    * Applique une modification à l'historique, l'une après l'autre : les écritures de la page ne se chevauchent pas, et
    * celles des autres onglets attendent la fin de la lecture-écriture (Donnees.avecVerrou).
    *
    * @private
    * @param {Function} modifier (historique) -> false si rien n'a changé
    * @return {Promise<Boolean>} false si la modification n'a pas pu être enregistrée (stockage de l'extension
    * indisponible compris)
    */
    static _modifier(modifier)
    {
        if(!StockageArmee._disponible()) return Promise.resolve(false);
        StockageArmee._file = StockageArmee._file.then(() => Donnees.avecVerrou(StockageArmee._cle(), async () => {
            const historique = await StockageArmee.lire();
            if(modifier(historique) !== false) await chrome.storage.local.set({[StockageArmee._cle()] : historique});
        })).then(() => true, (erreur) => {
            console.warn("Allianzzz : historique de l'armée non enregistré", erreur);
            return false;
        });
        return StockageArmee._file;
    }
    /**
    * Ajoute des sorties terminées au journal (une sortie déjà archivée n'est pas ajoutée deux fois).
    *
    * @param {Array} sorties entrées de TroupesDehors, avec fin ("rentree" ou "annulee")
    * @return {Promise}
    */
    static archiver(sorties)
    {
        return StockageArmee._modifier((historique) => {
            let ajout = false;
            sorties.forEach((s) => {
                if(!s.id || historique.journal.some((j) => j.type === s.type && String(j.id) === String(s.id))) return;
                const {type, id, unite, lancee, retour, fin, terrain, cible, lieu, saisie} = s,
                    sortie = Texte.neutraliser({type, id, unite : unite || null, lancee, retour, fin, terrain, cible, lieu, saisie}),
                    // son rapport a pu être lu avant : on complète l'entrée qu'il a créée
                    rapport = fin === "rentree" ? StockageArmee._trouver(historique.journal.filter((j) => !j.id && j.rapport), sortie) : null;
                if(rapport){
                    Object.assign(rapport, {id, lancee, fin, saisie}, sortie.terrain ? {terrain : sortie.terrain} : {}, sortie.lieu ? {lieu : sortie.lieu} : {});
                    if(!rapport.cible && sortie.cible) rapport.cible = sortie.cible;
                }else
                    historique.journal.push(sortie);
                ajout = true;
            });
            return ajout;
        });
    }
    /**
    * Deux sorties (entrée du journal, rapport ou sortie archivée) peuvent-elles être la même ?
    *
    * @private
    */
    static _correspond(a, b)
    {
        const meme = (x, y) => x == null || y == null || x === "" || y === "" || String(x).trim().toLowerCase() === String(y).trim().toLowerCase();
        return a.type === b.type && Math.abs(a.retour - b.retour) <= TOLERANCE_RAPPORT_ARMEE * 1000
            && (!a.terrain || !b.terrain || Number(a.terrain) === Number(b.terrain)) && meme(a.cible, b.cible)
            && (!a.unite || !b.unite || a.unite.every((nb, i) => Number(nb) === Number(b.unite[i] || 0)));
    }
    /**
    * Entrée de `entrees` qui correspond à `sortie` : de préférence celle de même composition, puis la plus proche dans le temps.
    *
    * @private
    */
    static _trouver(entrees, sortie)
    {
        const candidates = entrees.filter((e) => StockageArmee._correspond(e, sortie));
        candidates.sort((a, b) => (!!b.unite - !!a.unite) || (Math.abs(a.retour - sortie.retour) - Math.abs(b.retour - sortie.retour)));
        return candidates[0] || null;
    }
    /**
    * Complète le journal avec les rapports de chasse et d'attaque (AnalyseMessagerie.rapportsArmee) : pertes et
    * armée revenue de la sortie correspondante, ou nouvelle entrée si aucune ne correspond. Un rapport déjà lu est ignoré.
    *
    * @param {Array} rapports
    * @return {Promise<Boolean>} false si les rapports n'ont pas pu être enregistrés
    */
    static ajouterRapports(rapports)
    {
        return StockageArmee._modifier((historique) => {
            let change = false;
            rapports.forEach((brut) => {
                const r = Texte.neutraliser(brut);
                if(!r.rapport || historique.journal.some((j) => String(j.rapport) === String(r.rapport))) return;
                const {rapport, type, date, unite, pertes, apres, terrain, cible, lieu, echec} = r,
                    lu = {rapport, pertes, apres, ...(echec ? {echec} : {})},
                    entree = StockageArmee._trouver(historique.journal.filter((j) => !j.rapport && j.fin !== "annulee"), {type, retour : date, unite, terrain, cible});
                // déjà rapportée sous un autre identifiant (relu après une réinstallation ou un import) : pas de seconde entrée
                if(!entree && StockageArmee.dejaRapportee({type, unite, retour : date, terrain, cible, rapport, pertes}, historique.journal)) return;
                if(entree){
                    Object.assign(entree, lu);
                    if(!entree.unite) entree.unite = unite;
                    if(!entree.cible && cible) entree.cible = cible;
                    if(!entree.lieu && lieu) entree.lieu = lieu;
                }else
                    historique.journal.push({type, id : null, unite, lancee : null, retour : date, fin : "rentree", terrain, cible, lieu, ...lu});
                change = true;
            });
            return change;
        });
    }
    /**
    * Garde la photo du jour de l'armée (au plus une écriture toutes les INTERVALLE_PHOTO_ARMEE secondes).
    *
    * @param {Object} etat {terrain, dome, loge, chasse, attaque, colonie} (nombre par unité)
    * @return {Promise}
    */
    static photographier(etat)
    {
        const jour = moment().format("YYYY-MM-DD"), t = Date.now();
        return StockageArmee._modifier((historique) => {
            const photo = historique.photos[jour];
            if(photo && t - photo.t < INTERVALLE_PHOTO_ARMEE * 1000) return false;
            historique.photos[jour] = {t, terrain : etat.terrain, dome : etat.dome, loge : etat.loge, chasse : etat.chasse, attaque : etat.attaque, colonie : etat.colonie};
        });
    }
}
/**
* File des écritures de la page.
*/
StockageArmee._file = Promise.resolve();
// clé de l'historique de l'armée dans chrome.storage.local (suivie du serveur)
const STOCKAGE_ARMEE = "allianzzz_armee";
// écart maximal (s) entre l'heure d'un rapport (à la minute) et le retour d'une sortie
const TOLERANCE_RAPPORT_ARMEE = 150;
// délai minimal (s) entre deux écritures de la photo du jour
const INTERVALLE_PHOTO_ARMEE = 600;

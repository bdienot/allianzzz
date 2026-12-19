// Faux chrome.storage.local pour les tests jsdom : rangé dans le localStorage de la fenêtre sous « chrome:<clé> »
// (l'historique TDC du serveur s1 est donc lisible sous « chrome:allianzzz_historique_S1 »).
module.exports = function installer(w)
{
    const PREFIXE = 'chrome:';
    const toutes = () => Array.from({length: w.localStorage.length}, (_, i) => w.localStorage.key(i)).filter((c) => c.startsWith(PREFIXE)).map((c) => c.slice(PREFIXE.length));
    const local = {
        // get(clé), get([clés]) ou get(null) pour tout lire, comme chrome.storage.local
        async get(cles) {
            const resultat = {};
            for (const cle of cles == null ? toutes() : [].concat(cles)) {
                const v = w.localStorage.getItem(PREFIXE + cle);
                if (v != null) resultat[cle] = JSON.parse(v);
            }
            return resultat;
        },
        async set(objet) { for (const [cle, v] of Object.entries(objet)) w.localStorage.setItem(PREFIXE + cle, JSON.stringify(v)); },
        async remove(cles) { for (const cle of [].concat(cles)) w.localStorage.removeItem(PREFIXE + cle); }
    };
    w.chrome = Object.assign(w.chrome || {}, {storage: {local}});
    return w;
};
module.exports.CLE_HISTO = 'chrome:allianzzz_historique_S1';

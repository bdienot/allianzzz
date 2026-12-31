// Démonstration du partage : même règle que l'extension (48 bois par cm² et par jour, parts égales).
const BOIS_PAR_CM2 = 48;
const nombre = new Intl.NumberFormat("fr-FR");
const membres = document.getElementById("demo-membres");

if(membres){
    const lignes = [...membres.querySelectorAll("tr")];
    const partager = () => {
        const productions = lignes.map((ligne) => Math.min(99999999, Math.max(0, parseInt(ligne.querySelector("input").value) || 0)) * BOIS_PAR_CM2),
            part = Math.floor(productions.reduce((total, p) => total + p, 0) / lignes.length);
        lignes.forEach((ligne, i) => {
            const ecart = part - productions[i], cellule = ligne.querySelector("td:last-child");
            cellule.className = ecart > 0 ? "recoit" : ecart < 0 ? "envoie" : "";
            cellule.textContent = ecart === 0 ? "à l'équilibre" : `${ecart > 0 ? "reçoit" : "envoie"} ${nombre.format(Math.abs(ecart))}`;
        });
        document.getElementById("demo-total").textContent = `Une part : ${nombre.format(part)} bois par jour.`;
    };
    membres.addEventListener("input", partager);
    partager();
}

// le bouton du navigateur utilisé est mis en avant
const navigateur = navigator.userAgent.includes("Firefox/") ? "firefox" : "chrome";
const conseille = document.querySelector(`[data-navigateur="${navigateur}"]`);
if(conseille){
    conseille.classList.add("conseille");
    conseille.parentElement.prepend(conseille);
}

const {JSDOM}=require('jsdom');const fs=require('fs');
const R=(process.argv[2] || require("path").join(__dirname, ".."));
const dom=new JSDOM('<!DOCTYPE html><body></body>',{runScripts:'outside-only',url:'https://s1.fourmizzz.fr/fourmiliere.php'});const w=dom.window;
w.eval(fs.readFileSync(require.resolve('jquery'),'utf8'));
// lot L5 : la lecture des pages est passée de PageFourmiliere à SyntheseFourmiliere (service/SyntheseFourmiliere.js)
w.eval(['Texte','Temps','Dom','Jeu'].map(c=>fs.readFileSync(R+'/js/commun/'+c+'.js','utf8')+';window.'+c+'='+c+';').join('\n')+'\n'+fs.readFileSync(R+'/js/service/RequeteJeu.js','utf8')+'\n'+fs.readFileSync(R+'/js/service/SyntheseFourmiliere.js','utf8')+'\n'+fs.readFileSync(R+'/js/page/Fourmiliere.js','utf8')+'\n;window.PageFourmiliere=PageFourmiliere;window.SyntheseFourmiliere=SyntheseFourmiliere;');
let ok=0,ko=0;const chk=(n,c)=>{c?ok++:ko++;console.log((c?'OK ':'KO ')+n)};
const $=w.jQuery, pages={
 'Ressources.php':'<html><body><img src="https://externe.example/x.png"><input id="RecolteNourriture" value="120"><input id="RecolteMateriaux" value="80"></body></html>',
 'Reine.php':'<html><body><table class="tableau_leger"><tr><th>h</th></tr><tr><td>10 JSN</td><td>5</td><td>1h</td><td>30m</td></tr></table></body></html>',
 'construction.php':'<html><body><nav id="menu"></nav><strong>- Couveuse se termine dans : 1H 2m reste</strong><div class="desciption_amelioration"><h2>Couveuse</h2><span class="niveau_amelioration">Niveau 12</span><div class="pas_sur_telephone">x<br>Temps : 3h</div></div></body></html>',
 'laboratoire.php':'<html><body><nav id="menu"></nav><div class="desciption_amelioration"><h2>Armes</h2><span class="niveau_amelioration">Niveau 7</span><div class="pas_sur_telephone">x<br>info</div></div></body></html>'};
let requetes=[], images=0;
$.ajax=(o)=>{const p=o.url.split('/').pop();requetes.push(p);return $.Deferred().resolve(pages[p]).promise();};
// une image chargée par jQuery créerait un élément img dans le document courant : on compte les img du document actif
const P=w.SyntheseFourmiliere, page=Object.create(P.prototype);
page.analyserProductionLocale=function(){this.donneesRessources={stockNourriture:1}};
(async()=>{
 await page.chargerDonneesRessources(); await page.chargerDonneesReine(); await page.chargerDonneesConstruction(); await page.chargerDonneesRecherche();
 chk('4 pages lues, une requête chacune', JSON.stringify(requetes)==='["Ressources.php","Reine.php","construction.php","laboratoire.php"]');
 chk('ressources fusionnées', page.donneesRessources.stockNourriture===1 && page.donneesRessources.ouvrieresNourriture===120 && page.donneesRessources.ouvrieresMateriaux===80);
 chk('reine', page.donneesReine[1] && page.donneesReine[1].unites==='10 JSN' && page.donneesReine[1].temps_restant==='30m');
 chk('construction : en cours + liste', page.donneesConstruction.encours.encours==='Couveuse' && page.donneesConstruction.liste[0].niveau===12 && page.donneesConstruction.liste[0].infos==='Temps : 3h');
 chk('recherche : liste, rien en cours', page.donneesRecherche.liste[0].titre==='Armes' && page.donneesRecherche.encours.encours==='');
 requetes=[];
 const p2=Object.create(P.prototype); p2.analyserProductionLocale=page.analyserProductionLocale;
 await p2.chargerDonneesRessources(); await p2.chargerDonneesReine(); await p2.chargerDonneesConstruction(); await p2.chargerDonneesRecherche();
 chk('seconde visite : aucune requête (cache)', requetes.length===0 && p2.donneesConstruction.liste[0].niveau===12);
 w.SyntheseFourmiliere.oublierPage('construction.php'); requetes=[];
 await p2.chargerDonneesConstruction(); await p2.chargerDonneesReine();
 chk('visite de construction.php : seule cette page est relue', JSON.stringify(requetes)==='["construction.php"]');
 const c=P.lireCache(); for(const k in c) c[k].t-=200000; w.sessionStorage.setItem(P.CLE_CACHE,JSON.stringify(c)); requetes=[];
 await p2.chargerDonneesReine(); chk('cache expiré après 2 min', JSON.stringify(requetes)==='["Reine.php"]');
 $.ajax=()=>$.Deferred().reject().promise(); w.sessionStorage.clear();
 const p3=Object.create(P.prototype); await p3.chargerDonneesRecherche();
 chk('page inaccessible : données vides', p3.donneesRecherche.liste.length===0);
 // adresse : la synthèse n'est servie que sur fourmiliere.php#o_… ; sans marqueur, la page du jeu reste intacte
{
    const P = w.PageFourmiliere, o = (h) => P.ongletDemande(h);
    const okAdr = o("") === null && o("#") === null && o("#synthese") === null && o("#autre") === null
        && o("#o_synthese") === "synthese" && o("#o_armee") === "armee" && o("#o_historique") === "historique"
        && o("#armee") === "armee" && o("#historique") === "historique" && o("#o_chaine") === "chaine" && o("#chaine") === null;
    const nom = "adresse : synthèse seulement sur fourmiliere.php#o_synthese / #o_armee / #o_historique (anciens #armee, #historique acceptés)";
    if(typeof verifier === "function") verifier(nom, okAdr); else if(typeof chk === "function") chk(nom, okAdr); else { console.log((okAdr ? "OK  " : "KO  ") + nom); if(!okAdr) process.exitCode = 1; }
}
// navigation de l'extension : seulement vers les pages du jeu
{
    const J = w.Jeu, p = (u) => J.estPageDuJeu(u);
    chk("navigation : pages du jeu acceptées, autres adresses refusées (javascript:, autre site, chemin absolu)",
        p("Membre.php?Pseudo=Bob%20Le") && p("alliance.php?Membres") && p("fourmiliere.php#o_armee") && p("ennemie.php?Attaquer=12&lieu=1") && p("classementAlliance.php?alliance=GDD")
        && !p("javascript:alert(1)") && !p("https://exemple.org/x.php") && !p("//exemple.org/a.php") && !p("/Armee.php") && !p("a.php?x=javascript:1") && !p("") && !p(null)
        && J.naviguer("javascript:alert(1)") === false);
}
console.log(`\n${ok} OK, ${ko} KO`);
})();

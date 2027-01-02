const {JSDOM}=require('jsdom');const fs=require('fs');
const R=(process.argv[2] || require("path").join(__dirname, ".."));
const dom=new JSDOM('<!DOCTYPE html><body></body>',{runScripts:'outside-only'});const w=dom.window;
for(const f of [require.resolve('jquery'),require.resolve('moment')]) w.eval(fs.readFileSync(f,'utf8'));
w.eval(fs.readFileSync(require.resolve('numeral'),'utf8'));
w.eval(['Texte','Temps','Dom','Jeu'].map(c=>fs.readFileSync(R+'/js/commun/'+c+'.js','utf8')+';window.'+c+'='+c+';').join('\n'));
w.eval(fs.readFileSync(R+'/js/boite/ComptePlus.js','utf8')+';window.BoiteComptePlus=BoiteComptePlus;');
let ok=0,ko=0;const chk=(n,c)=>{c?ok++:ko++;console.log((c?'OK ':'KO ')+n)};
const B=w.BoiteComptePlus, m=w.moment;
const t=m(), l=[{cible:'A',exp:t.clone().add(60,'s')}];
chk('aChange : rien mémorisé', B.aChange(undefined,l,'cible'));
chk('aChange : identique', !B.aChange([{cible:'A',exp:t.clone().add(60,'s').toISOString()}],l,'cible'));
chk('aChange : autre cible', B.aChange([{cible:'B',exp:t.clone().add(60,'s')}],l,'cible'));
chk('aChange : autre échéance', B.aChange([{cible:'A',exp:t.clone().add(90,'s')}],l,'cible'));
chk('aChange : deux listes vides', !B.aChange([],[],'cible'));
chk('aChange : liste vidée', B.aChange(l,[],'cible'));
{
    const e = (cible, s) => ({cible, exp : t.clone().add(s, 's').toISOString()});
    chk('aChange : second élément remplacé', B.aChange([e('A',60),e('B',90)],[e('A',60),e('C',90)],'cible') && B.aChange([e('A',60),e('B',90)],[e('A',60),e('B',300)],'cible'));
    chk('aChange : deux éléments identiques', !B.aChange([e('A',60),e('B',90)],[e('A',60),e('B',90)],'cible'));
}
chk('timeToInt 1J 2h 3m 4s', w.Temps.timeToInt('1J 2h 3m 4s')===93784);
chk('timeToInt 2h30m', w.Temps.timeToInt('2h30m')===9000);
// années (texte réel de Reine.php), majuscules, décimales, mots entiers, texte autour de la durée
const T=w.Temps.timeToInt, cas=[['42A 4J 21H 27m 44s',42*31536000+4*86400+21*3600+27*60+44],['1.5 jour',129600],['1,5 jours',129600],
    ['1j 12h',129600],['36h',129600],['1h 2m 3s - Annuler',3723],['dans 2 heures 5 min',7500],['12 matériaux',0],['',0],[null,0],[undefined,0]];
const fauxCas=cas.filter(([t,s])=>T(t)!==s).map(([t,s])=>`${t} → ${T(t)} (attendu ${s})`);
chk('timeToInt : années, décimales, mots, texte autour'+(fauxCas.length?' : '+fauxCas.join(' ; '):''), !fauxCas.length);
chk('timeToInt relit intToTime (avec années)', [59, 3600, 93784, 400*86400+7].every((s)=>T(w.Temps.intToTime(s))===s || (s>=31536000 && Math.abs(T(w.Temps.intToTime(s))-s)<=86400)));
w.document.body.innerHTML='<span id="c"></span>';
w.Temps.decreaseTime(5,'c'); w.Temps.decreaseTime(7,'c');
chk('decreaseTime : un seul compte par élément', w.Temps._comptes.size===1 && w.document.getElementById('c').textContent.length>0);
clearInterval(w.Temps._intervalleComptes);
// ligne Compte+ : l'élément suivi change ou disparaît, l'ancien compte à rebours et la surbrillance s'arrêtent
w.document.body.innerHTML='<span id="o_resteX"></span><span id="o_tempsX"></span><div id="o_progressX"></div>';
const ligne=(o)=>B.prototype.majLigne.call({},'X',o), maintenant=m();
ligne({actif:true,libelle:'Attaque sur A',debut:maintenant.clone().subtract(30,'m'),fin:maintenant.clone().add(5,'m')});
const suivi=w.Temps._comptes.has('o_tempsX') && w.$('#o_progressX').hasClass('o_highlight_success');
ligne({actif:false,vide:'Aucune attaque'}); w.Temps._majComptes();
chk('ligne vidée : plus de compte à rebours ni de surbrillance', suivi && !w.Temps._comptes.has('o_tempsX') && w.$('#o_tempsX').text()==='' && !w.$('#o_progressX').hasClass('o_highlight_success'));
ligne({actif:true,libelle:'Attaque sur A',debut:maintenant.clone().subtract(30,'m'),fin:maintenant.clone().add(5,'m')});
ligne({actif:true,libelle:'Attaque sur B',debut:maintenant.clone(),fin:maintenant.clone().add(3,'h')}); w.Temps._majComptes();
chk('élément suivant à plus d\'une heure : temps affiché fixe, ancien compte arrêté', !w.Temps._comptes.has('o_tempsX') && w.$('#o_tempsX').text()===w.Temps.shortcutTime(m(maintenant).add(3,'h').diff(m())/1000) && !w.$('#o_progressX').hasClass('o_highlight_success'));
clearInterval(w.Temps._intervalleComptes);
// icônes reprises du jeu (relevées sur s5, déc. 2026) : boîte Compte+ (classes mini_icone_* de design7.css) et page des membres
chk('boîte recréée : les six icônes de la boîte Compte+ du jeu', B.LIGNES.map((l)=>l[2]).join()==='mini_icone_ponte,mini_icone_construction,mini_icone_recherche,mini_icone_chasse,mini_icone_attaque,mini_icone_convoi');
chk('membres : icône « Colonisé » de la page des membres du jeu', B.IMG_COLONISE.includes('images/attention.gif') && B.IMG_COLONISE.includes('Colonisé'));
chk('membres : icônes de portée de la page des membres du jeu', B.IMG_ATTAQUABLE.includes('images/icone/icone_degat_attaque.gif') && B.IMG_MENACE.includes('images/icone/icone_degat_defense.gif'));
// icône « Attaquable » cliquable, comme sur la page des membres ; lien douteux ou absent : simple image
const icA=(l)=>w.$('<div>'+B.iconeAttaquable({lienAttaque:l})+'</div>');
chk('membres : icône « Attaquable » ouvre l\'attaque du membre', icA('ennemie.php?Attaquer=4242&lieu=1').find('.o_membreAttaquer').attr('data-o-href')==='ennemie.php?Attaquer=4242&lieu=1' && icA('ennemie.php?Attaquer=4242&lieu=1').find('img[src*="icone_degat_attaque"]').length===1);
chk('membres : sans lien sûr, icône « Attaquable » non cliquable', [undefined,'','javascript:x','ennemie.php?Attaquer=1&lieu=1\' onclick=\'x'].every((l)=>!icA(l).find('[data-o-href]').length && icA(l).find('img').length===1));
// titre de la liste des membres : « Alliance » suivi du tag lu dans l'entête du jeu (#tag_alliance)
w.eval("var Alliance = {membresActuels : () => ({Bob : {etat : 'Actif', terrain : 1000}}), portee : (p, m) => ({terrain : String(m.terrain), attaque : false, defense : false}), tagActuel : () => String(Jeu.alliance || '').trim()}; var monProfil = {pseudo : 'Moi'};");
const titreMembres=(tag)=>{w.document.body.innerHTML=(tag===null?'':'<span id="tag_alliance">'+tag+'</span>')+'<div id="boiteComptePlus"></div>';
    B.prototype.creerBoiteAlliance.call(Object.assign(Object.create(B.prototype),{afficherRappelConvois(){return this;},surveillerPlacement(){}}));
    return w.$('#o_boiteAlliance').css('display')==='none' ? null : w.$('#o_titreAlliance').text();};
chk('boîte Alliance : à part, juste après la boîte Compte+, titre « Alliance GDD », tag échappé ; sans alliance, cachée et vide',
    titreMembres('GDD')==='Alliance GDD' && w.$('#boiteComptePlus').next().is('#o_boiteAlliance') && !w.$('#boiteComptePlus #o_membresAlliance').length
    && titreMembres('&lt;b&gt;')==='Alliance <b>' && !w.$('#o_titreAlliance b').length
    && titreMembres(null)===null && w.$('#o_membresAlliance').html()==='');
// troisième ligne d'un membre : terrain, entrepôts de bois et de nourriture, version ; d'après le stockage gardé
w.eval("var Chaine = {DUREE_FICHE : 86400000, dateHeureParis : () => '02/01 à 10h00', entrepot : (e) => e === CONSTR.ENTREPOT_MATERIAUX ? {capacite : 2500000, libre : 100} : {capacite : 640000, libre : 5}}; var CONSTR = {ENTREPOT_NOURRITURE : 1, ENTREPOT_MATERIAUX : 2}; var ForumConvois = {fichesConnues : () => new Map([['bob', {capacite : 39322100, libre : 27469886, nourriture : {capacite : 5000000, libre : 1200}, version : '1.0.6', date : Date.now() - 3600000}], ['lea', {capacite : 1000000, libre : 5, nourriture : null, version : '1.0.4', date : Date.now() - 2 * 86400000}]])}; Alliance.membresActuels = () => ({Bob : {etat : 'Actif', terrain : 1000}, Zoe : {etat : 'Actif', terrain : 2000}, Lea : {etat : 'Actif', terrain : 3000}, Moi : {etat : 'Actif', terrain : 4000}}); Alliance.portee = (p, m) => ({terrain : '1,00 k', exact : '1 000', attaque : false, defense : false});");
w.eval(fs.readFileSync(require('path').join(__dirname,'..','js/lib/numeral-locale-fr.js'),'utf8'));
w.numeral.locale('fr');
w.document.body.innerHTML='<span id="tag_alliance">GDD</span><div id="o_membresAlliance"></div>';
B.prototype.afficherMembresAlliance.call(Object.assign(Object.create(B.prototype),{afficherRappelConvois(){return this;}}));
const l3=(i)=>w.$('.o_membre').eq(i).find('.o_membreLigne3 > span').map((k,e)=>w.$(e).text().replace(/\s+/g,' ').trim()).get().join('|');
const e0=w.$('.o_membre').eq(0).find('.o_membreEntrepot');
chk('membres : troisième ligne terrain en cm², entrepôts bois et pommes avec leurs icônes, enveloppe pour écrire', l3(0)==='1,00 k cm²|39,3M 5,0M'
    && e0.find('img').map((k,e)=>w.$(e).attr('src')).get().join()==='images/icone/icone_bois.gif,images/icone/icone_pomme.gif'
    && w.$('.o_membre').eq(0).find('.o_membrePseudo > .o_membreEcrire:first-child').attr('data-o-href')==='messagerie.php?defaut=Ecrire&destinataire=Bob'
    && /39 322 100 \(27 469 886 libres\).*5 000 000 \(1 200 libres\)/.test(e0.attr('title')) && /1 000 cm²/.test(w.$('.o_membreTerrain').eq(0).attr('title')), l3(0)+' / '+e0.attr('title'));
chk('membres : icônes de portée sur la ligne du pseudo, niveaux T et F en clair sur la deuxième', w.$('.o_membre').eq(0).find('.o_membrePseudo > .o_membreIcones').length===1 && w.$('.o_membre').eq(0).children('.o_membreTechno').text().replace(/\s+/g,' ').trim()==='T ? · F ?' && !w.$('.o_membrePastille').length, w.$('.o_membre').eq(0).html());
chk('membres : toujours deux épées, grises quand elles ne s\'appliquent pas, aucune sur ma tuile', w.$('.o_membre').not(':eq(3)').get().every(e=>w.$(e).find('.o_membreIcones img.o_membreIcone').length===2) && !w.$('.o_membre').eq(3).find('.o_membreIcone').length && w.$('.o_membreIconeGrise').length>0 && !w.$('.o_membreAttaquer .o_membreIconeGrise').length, w.$('.o_membreIconeGrise').length+' / '+w.$('.o_membre').eq(1).find('.o_membreIcones').html());
chk('membres : mes entrepôts, lus dans la page sans stockage publié', l3(3)==='1,00 k cm²|2,5M 640k', l3(3));
chk('membres : sans stockage publié, pas d\'entrepôt ; stockage de plus de 24 h : « ancienne » ; enveloppe pour tous', l3(1)==='1,00 k cm²' && l3(2)==='1,00 k cm²|ancienne' && w.$('.o_membreEcrire').length===3 && !w.$('.o_membre').eq(3).find('.o_membreEcrire').length && !w.$('.o_membre').eq(2).find('.o_membreEntrepot img').length, l3(1)+' / '+l3(2));
// défilement de la liste des membres : gardé dans l'onglet, repris à la page suivante
const faux={};Object.defineProperty(w,'sessionStorage',{configurable:true,value:{getItem:(k)=>k in faux?faux[k]:null,setItem:(k,v)=>{faux[k]=String(v);}}});
w.$('.o_membresListe').scrollTop(120).trigger('scroll');
const garde=w.sessionStorage.getItem(B.CLE_DEFILEMENT);
w.document.body.innerHTML='<span id="tag_alliance">GDD</span><div id="o_membresAlliance"></div>';
B.prototype.afficherMembresAlliance.call(Object.assign(Object.create(B.prototype),{afficherRappelConvois(){return this;}}));
chk('membres : défilement de la liste gardé et repris à la page suivante', garde==='120' && w.$('.o_membresListe').scrollTop()===120, garde+' / '+w.$('.o_membresListe').scrollTop());
// infobulle de la ponte : le nom d'unité (lu sur la page, puis enregistré) est échappé
w.eval("var TEMPS_UNITE = [1, 1]; var indiceNomUnite = () => 1; monProfil.getTDP = () => 0;");
let titrePonte = null;
B.prototype.majPonte.call({_ponte : [{unite : '<img src=x onerror=alert(1)>', nombre : 5, exp : m().add(1, 'h')}], _startPonte : m(),
    majLigne(suffixe, o){ titrePonte = o.titre; return this; }});
chk('ponte : nom d\'unité échappé dans l\'infobulle', titrePonte && !titrePonte.includes('<img') && titrePonte.includes('&lt;img'));

// placement : sous la boîte Compte+, alignée sur elle ; liste arrêtée au bas de la fenêtre et à la partie unie du fond
w.document.body.innerHTML='<div id="boiteComptePlus" style="position:absolute"><div class="contenu_boite_compte_plus"></div></div><div id="o_boiteAlliance"><div class="contenu_boite_compte_plus"><div class="o_membresListe"></div></div></div>';
const cp=w.document.getElementById('boiteComptePlus'), cpc=cp.firstChild, ba=w.document.getElementById('o_boiteAlliance'), bac=ba.firstChild, li=bac.firstChild;
const taille={bas:0,haut:0,cl:200};
const fixer=(e,p,f)=>Object.defineProperty(e,p,{get:f,configurable:true});
fixer(cp,'offsetTop',()=>200); fixer(cp,'offsetLeft',()=>15); fixer(cpc,'offsetTop',()=>25); fixer(cpc,'offsetHeight',()=>300);
fixer(bac,'offsetHeight',()=>taille.haut); fixer(li,'clientHeight',()=>taille.cl);
bac.getBoundingClientRect=()=>({bottom:taille.bas});
const placer=()=>{B.prototype.placerBoiteAlliance.call({}); return li.style.maxHeight;};
taille.bas=w.innerHeight-B.MARGE_BAS+40; taille.haut=250;
const p1=placer();
chk('placement : boîte Alliance sous le Compte+ (bas du contenu + écart), à la même gauche',
    ba.style.top===(200+25+300+B.ECART_BOITES)+'px' && ba.style.left==='15px');
taille.bas=w.innerHeight-B.MARGE_BAS-60; taille.cl=160; const p2=placer();
taille.bas=w.innerHeight-B.MARGE_BAS-500; taille.haut=B.HAUTEUR_FOND-20; taille.cl=180; const p3=placer();
taille.bas=w.innerHeight+800; taille.haut=900; const p4=placer();
cp.style.position='relative'; cp.style.left='165px'; cp.style.order='3'; placer();
chk('placement : colonne du jeu (boîtes empilées) : la boîte Alliance y entre au rang du Compte+, même décalage, sans position imposée',
    ba.style.position==='relative' && ba.style.order==='3' && ba.style.left==='165px' && ba.style.top==='');
chk('placement : liste raccourcie au bas de la fenêtre, rallongée quand la place revient, bornée par le fond, jamais sous le minimum',
    p1==='160px' && p2==='220px' && p3==='200px' && p4===B.HAUTEUR_LISTE_MIN+'px');

// molette au-dessus de la boîte Alliance : jamais la page ; la liste seulement quand elle a de quoi défiler
w.document.body.innerHTML='<div id="o_boiteAlliance"><div class="titre_colonne_cliquable"><span>Alliance</span></div><div class="o_membresListe"><button class="o_membre"><span class="o_membrePseudo">A</span></button></div></div>';
const bA=w.document.getElementById('o_boiteAlliance'), lA=bA.querySelector('.o_membresListe'), dim={sc:600,cl:200};
fixer(lA,'scrollHeight',()=>dim.sc); fixer(lA,'clientHeight',()=>dim.cl);
B.bloquerDefilementPage(bA);
const molette=(cible)=>{const e=new w.WheelEvent('wheel',{deltaY:100,bubbles:true,cancelable:true}); cible.dispatchEvent(e); return e.defaultPrevented;};
const surTitre=molette(bA.querySelector('span')), surListe=molette(bA.querySelector('.o_membrePseudo'));
dim.sc=200; const listeCourte=molette(bA.querySelector('.o_membrePseudo'));
chk('molette sur la boîte Alliance : titre bloqué, liste qui défile laissée à la liste, liste trop courte bloquée',
    surTitre && !surListe && listeCourte);

/* ---------- pages Reine, construction, laboratoire : la page du jeu fait foi ---------- */
w.eval(['js/page/Construction.js','js/page/Reine.js'].map((f)=>fs.readFileSync(R+'/'+f,'utf8')).join('\n')+';window.PageConstruction=PageConstruction;window.PageReine=PageReine;');
const enregistres=[], boiteFaux={enregistrer(type,liste){enregistres.push([type,liste.length]);return this;}};
w.document.body.innerHTML='<form method="post" action="Reine.php"></form>';
w.eval('Jeu.comptePlus=false;');
new w.PageReine(boiteFaux).plus();
chk('Reine : plus aucune ponte (dernière annulée) : liste vide enregistrée', enregistres.some(([t,n])=>t==='ponte' && n===0));
enregistres.length=0; w.document.body.innerHTML='<p>Page de connexion</p>'; new w.PageReine(boiteFaux).plus();
chk('Reine : page sans formulaire de ponte (session expirée) : rien d\'enregistré', !enregistres.length);
// construction : l'évolution relue sur la page remplace une autre évolution retenue (annulée depuis un autre appareil)
w.document.body.innerHTML='<div id="boiteComptePlus"></div><div id="centre"><strong>- Champignonnière 12 se termine dans <span>(7200, 1)</span></strong></div>';
const boiteC={construction:'Entrepôt 5',expConstruction:m().add(5,'h'),startConstruction:m().subtract(1,'h'),sauvegarder(){this.sauve=true;return this;},majConstruction(){return this;}};
w.PageConstruction.suivreEvolution(boiteC,'Construction','#centre > strong','se termine','Annuler');
chk('construction : une autre évolution sur la page remplace celle retenue', boiteC.sauve && boiteC.construction.startsWith('Champignonnière') && Math.abs(m(boiteC.expConstruction).diff(m(),'s')-7200)<5);
boiteC.sauve=false;
w.PageConstruction.suivreEvolution(boiteC,'Construction','#centre > strong','se termine','Annuler');
chk('construction : même évolution, même échéance : rien n\'est réécrit', !boiteC.sauve);

console.log(`\n${ok} OK, ${ko} KO`);

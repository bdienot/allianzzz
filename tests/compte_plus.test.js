const {JSDOM}=require('jsdom');const fs=require('fs');
const R=(process.argv[2] || require("path").join(__dirname, ".."));
const dom=new JSDOM('<!DOCTYPE html><body></body>',{runScripts:'outside-only'});const w=dom.window;
for(const f of [require.resolve('jquery'),require.resolve('moment')]) w.eval(fs.readFileSync(f,'utf8'));
w.eval(fs.readFileSync(require.resolve('numeral'),'utf8'));
w.eval(fs.readFileSync(R+'/js/lib/moment-duration-format.js','utf8'));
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
w.eval("var Alliance = {chargerMembres : () => ({Bob : {etat : 'Actif', terrain : 1000}})}; var monProfil = {pseudo : 'Moi'};");
const titreMembres=(tag)=>{w.document.body.innerHTML=(tag===null?'':'<span id="tag_alliance">'+tag+'</span>')+'<div id="o_membresAlliance"></div>';
    B.prototype.afficherMembresAlliance.call({afficherRappelConvois(){return this;}}); return w.$('.o_membresTitre').text();};
chk('membres : titre « Alliance GDD », simplement « Alliance » sans tag, tag échappé',
    titreMembres('GDD')==='Alliance GDD' && titreMembres(null)==='Alliance' && titreMembres('&lt;b&gt;')==='Alliance <b>' && !w.$('.o_membresTitre b').length);
console.log(`\n${ok} OK, ${ko} KO`);

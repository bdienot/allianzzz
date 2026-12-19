const {JSDOM}=require('jsdom');const fs=require('fs');
const R=(process.argv[2] || require("path").join(__dirname, ".."));
const m=JSON.parse(fs.readFileSync(R+'/manifest.json','utf8'));
const dom=new JSDOM('<!DOCTYPE html><body></body>',{runScripts:'outside-only',pretendToBeVisual:true,url:'https://s1.fourmizzz.fr/Reine.php'});const w=dom.window;
let ok=0,ko=0;const chk=(n,c)=>{c?ok++:ko++;console.log((c?'OK ':'KO ')+n)};
w.chrome={runtime:{id:'x',getURL:p=>p,getManifest:()=>({version:m.version})}};
const libs=m.content_scripts.find(cs=>cs.js.includes('js/content.js')).js.filter(f=>f!=='js/content.js');
let erreurs=[];
w.matchMedia=()=>({matches:false,addEventListener(){},addListener(){}});
// Chrome partage la portée globale entre les scripts de contenu : on les concatène en un seul bloc
const bloc=libs.map(f=>fs.readFileSync(R+'/'+f,'utf8')+'\n;\n').join('')+'\nwindow.__classes={Boite:typeof Boite,BoiteChasse:typeof BoiteChasse,TraceurJoueur:typeof TraceurJoueur,Production:typeof Production};';
try{w.eval(bloc)}catch(e){erreurs.push(e.message)}
console.log('   classes :',JSON.stringify(w.__classes));
chk('tous les scripts du manifeste se chargent ('+libs.length+')', erreurs.length===0); erreurs.forEach(e=>console.log('   ',e));
chk('Chart.js 4.6.3, Highcharts retiré', w.Chart && w.Chart.version==='4.6.3' && typeof w.Highcharts==='undefined');
chk('DataTables 3.1.8 + Buttons + Responsive', w.jQuery.fn.dataTable && w.jQuery.fn.dataTable.version==='3.1.8' && !!w.jQuery.fn.dataTable.Buttons && !!w.jQuery.fn.dataTable.Responsive && !!w.JSZip);
chk('datetimepicker retiré avec la boîte Combat', typeof w.jQuery.fn.datetimepicker!=='function' && !libs.some(f=>/datetimepicker/.test(f)));
chk('jQuery 4.1.0 et jQuery UI 1.14.2', w.jQuery.fn.jquery==='4.1.0' && w.jQuery.ui.version==='1.14.2');
chk('moment 2.31.0 + fr + duration.format', w.moment.version==='2.31.0' && w.moment.locales().includes('fr') && typeof w.moment.duration(90,'s').format==='function');
chk('format durée', w.moment.duration(3725,'s').format('h[h] m[m] s[s]')==='1h 2m 5s');
chk('Globalize et Clipboard absents', !w.Globalize && !w.Clipboard);
// spinners
const $=w.jQuery; w.document.body.innerHTML='<input id="a"><input id="b"><input id="c">';
$('#a').spinner({min:0,numberFormat:'i'}); $('#b').spinner({min:0,max:50,numberFormat:'d2'}); $('#c').spinner({min:0});
$('#a').spinner('value',12345);
chk('spinner i : affichage avec séparateur ('+$('#a').val()+')', $('#a').val()===(12345).toLocaleString());
chk('spinner i : relit "12 345"', ($('#a').val('12 345'), $('#a').spinner('value')===12345));
chk('spinner i : relit "12\u202f345"', ($('#a').val('12\u202f345'), $('#a').spinner('value')===12345));
chk('spinner i : relit "12,345"', ($('#a').val('12,345'), $('#a').spinner('value')===12345));
$('#b').spinner('value',7); chk('spinner d2 : "07"', $('#b').val()==='07');
$('#c').spinner('value',42); chk('spinner sans format', $('#c').val()==='42' && $('#c').spinner('value')===42);
chk('spinner : texte invalide -> null', ($('#a').val('abc'), $('#a').spinner('value')===null));
// copie
w.TOAST_SUCCESS={}; w.TOAST_ERROR={}; const toasts=[]; $.toast=o=>toasts.push(o.text);
let copie=null; Object.defineProperty(w.navigator,'clipboard',{value:{writeText:t=>{copie=t;return Promise.resolve()}},configurable:true});
w.document.body.innerHTML+='<a id="copier_1"><span>x</span></a><a id="copier_hof_1">y</a>';
w.copierAuClic('#copier_1',()=>'texte A','copié');
w.copierAuClic('#copier_hof_1',()=>'texte B','copié B');
w.copierAuClic('#copier_1',()=>'texte A2','copié');
w.document.querySelector('#copier_1 span').click();
setTimeout(()=>{
  chk('copie au clic (élément enfant, sélecteur mis à jour)', copie==='texte A2' && toasts[0]==='copié');
  w.document.getElementById('copier_hof_1').click();
  setTimeout(()=>{chk('copie : bon sélecteur, un seul déclenchement', copie==='texte B' && toasts.length===2);
  console.log(`\n${ok} OK, ${ko} KO`); process.exit(0);},10);
},10);

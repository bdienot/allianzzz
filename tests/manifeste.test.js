const {JSDOM}=require('jsdom');const fs=require('fs');
const R=(process.argv[2] || require("path").join(__dirname, ".."));
const m=JSON.parse(fs.readFileSync(R+'/manifest.json','utf8'));
const dom=new JSDOM('<!DOCTYPE html><body></body>',{runScripts:'outside-only',pretendToBeVisual:true,url:'https://s1.fourmizzz.fr/Reine.php'});const w=dom.window;
let ok=0,ko=0;const chk=(n,c)=>{c?ok++:ko++;console.log((c?'OK ':'KO ')+n)};
w.chrome={runtime:{id:'x',getURL:p=>p,getManifest:()=>({version:m.version})}};
// la page de synthèse reçoit les deux entrées du manifeste (Chart.js d'abord), les autres pages seulement la seconde
const libs=m.content_scripts.flatMap(cs=>cs.js).filter(f=>f!=='js/content.js');
let erreurs=[];
w.matchMedia=()=>({matches:false,addEventListener(){},addListener(){}});
// Chrome partage la portée globale entre les scripts de contenu : on les concatène en un seul bloc
const bloc=libs.map(f=>fs.readFileSync(R+'/'+f,'utf8')+'\n;\n').join('')+'\nwindow.__classes={Boite:typeof Boite,BoiteChasse:typeof BoiteChasse,TraceurJoueur:typeof TraceurJoueur,Production:typeof Production}; window.__Toast=Toast; window.__TOAST_SUCCESS=TOAST_SUCCESS;';
try{w.eval(bloc)}catch(e){erreurs.push(e.message)}
console.log('   classes :',JSON.stringify(w.__classes));
chk('tous les scripts du manifeste se chargent ('+libs.length+')', erreurs.length===0); erreurs.forEach(e=>console.log('   ',e));
chk('Chart.js 4.6.3, Highcharts retiré', w.Chart && w.Chart.version==='4.6.3' && typeof w.Highcharts==='undefined');
chk('DataTables retiré', !w.jQuery.fn.dataTable && typeof w.DataTable==='undefined' && !libs.some(f=>/datatables/i.test(f)));
chk('datetimepicker retiré avec la boîte Combat', typeof w.jQuery.fn.datetimepicker!=='function' && !libs.some(f=>/datetimepicker/.test(f)));
chk('jQuery 4.1.0, sans jQuery UI ni jquery-toast', w.jQuery.fn.jquery==='4.1.0' && !w.jQuery.ui && typeof w.jQuery.toast!=='function' && !libs.some(f=>/jquery-ui|jquery-toast/.test(f)));
chk('moment 2.31.0 + fr, sans moment-duration-format', w.moment.version==='2.31.0' && w.moment.locales().includes('fr') && typeof w.moment.duration(90,'s').format!=='function' && !libs.some(f=>/duration-format/.test(f)));
chk('Chart.js chargé sur la seule page de synthèse', m.content_scripts.length===2 && m.content_scripts[0].matches.join()==='https://*.fourmizzz.fr/fourmiliere.php*' && m.content_scripts[0].js.join()==='js/compat.js,js/lib/chart.min.js' && !m.content_scripts[1].js.some(f=>/chart|compat/.test(f)));
chk('Globalize et Clipboard absents', !w.Globalize && !w.Clipboard);
const $=w.jQuery; w.document.body.innerHTML='';
// notifications affichées (module Toast du manifeste)
const toastsAffiches=()=>[...w.document.querySelectorAll('#o_toasts .o_toastTexte')].map(e=>e.textContent);
w.__Toast.afficher({...w.__TOAST_SUCCESS, text : 'enregistré'});
chk('notification affichée par le module du manifeste', toastsAffiches()[0]==='enregistré');
console.log(`\n${ok} OK, ${ko} KO`); process.exit(0);

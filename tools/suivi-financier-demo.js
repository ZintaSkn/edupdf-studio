// Démonstration publique du Suivi financier : node tools/suivi-financier-demo.js <chemin du index.html du Suivi financier>
//   →  site/logiciels/suivi-financier/demo/index.html
// La source est le fichier vendu (dépôt privé ZintaSkn/Suivi-financierDjaty, branche main). La démonstration :
//   - affiche des données fictives, calculées sur l'année scolaire en cours au moment de l'ouverture ;
//   - n'enregistre rien (stockage en mémoire, tout revient à zéro au rechargement) ;
//   - bloque la sauvegarde, la restauration, l'export CSV et le relais Google (réservés à la version achetée) ;
//   - ne contient ni le code du relais Google, ni le nom, l'adresse ou les clés de l'établissement d'origine.
// Sa politique de sécurité propre (scripts et styles en ligne, aucune connexion) est écrite par tools/site.js dans _headers.
const fs = require('fs');
const path = require('path');

const SRC = process.argv[2];
if (!SRC) { console.error('Usage : node tools/suivi-financier-demo.js <chemin du index.html du Suivi financier>'); process.exit(1); }
const OUT = path.join(__dirname, '..', 'site', 'logiciels', 'suivi-financier', 'demo', 'index.html');
const C = require('../package.json').commercial;
const WA = String(C.whatsapp).replace(/[^\d]/g, '');
const ACHAT = `https://wa.me/${WA}?text=${encodeURIComponent('Bonjour, je souhaite acheter le logiciel Suivi financier (5 000 FCFA).')}`;
const NOM = 'Établissement de démonstration';

let s = fs.readFileSync(SRC, 'utf8').replace(/\r\n/g, '\n');
s = s.replace('</style>', '@media(max-width:600px){#classTable{display:block;overflow-x:auto}}</style>'); // tableau des classes : défilement sur téléphone
function rep(old, neu, count = 1) {
  const n = s.split(old).length - 1;
  if (n !== count) throw new Error(`${n} occurrence(s) au lieu de ${count} pour : ${old.slice(0, 90)}`);
  s = s.split(old).join(neu);
}
function cut(from, to) { // retire le texte de « from » (inclus) jusqu'à « to » (exclu)
  const a = s.indexOf(from), b = s.indexOf(to, a);
  if (a < 0 || b < 0 || s.indexOf(from, a + 1) >= 0) throw new Error('Bloc introuvable ou ambigu : ' + from.slice(0, 60));
  s = s.slice(0, a) + s.slice(b);
}

// En-tête de page : titre, pas d'indexation, nom neutre
rep('<title>Suivi financier · Collège Privé Djaty</title>',
  '<title>Démonstration · Suivi financier · ZintaServices</title><meta name="robots" content="noindex"><meta name="description" content="Démonstration du Suivi financier ZintaServices avec des données fictives.">');
rep('<small id=brandSchool>Collège Privé Djaty · FCFA</small>', `<small id=brandSchool>${NOM} · FCFA</small>`);
rep("function schoolName(){return db.school||'Collège Privé Djaty'}", `function schoolName(){return db.school||'${NOM}'}`);

// Bandeau de démonstration
rep('<main><div id=warn hidden></div>', `<main><div id=demoBar role=note style="background:#fff6df;border:1px solid #e4c382;color:#5b3a00;padding:12px 16px;border-radius:12px;margin-bottom:16px;display:flex;gap:10px 16px;align-items:center;justify-content:space-between;flex-wrap:wrap;line-height:1.45"><span><b>Démonstration</b> avec des données fictives. Essayez librement : rien n’est enregistré, tout revient à zéro en rechargeant la page.</span><span style="display:flex;gap:8px;flex-wrap:wrap"><a href="${ACHAT}" target="_blank" rel="noopener" style="background:#087669;color:white;padding:9px 14px;border-radius:9px;font-weight:650;text-decoration:none">Acheter · 5 000 FCFA</a><a href="/logiciels/#suivi-financier" style="background:white;color:#17344b;border:1px solid #ccdbe1;padding:9px 14px;border-radius:9px;font-weight:600;text-decoration:none">Retour au site</a></span></div><div id=warn hidden></div>`);
rep('<small id=footHint>Données conservées dans ce navigateur. Téléchargez une sauvegarde après chaque journée et avant de déplacer le fichier.</small>',
  '<small id=footHint>Démonstration : la sauvegarde, la restauration, l’export CSV et l’envoi par courriel sont réservés à la version achetée.</small>');
rep(`<button onclick="$('file').click()">Restaurer</button>`, `<button onclick="achat()">Restaurer</button>`);

// Stockage en mémoire : déclaré en premier, il remplace celui du navigateur pour tout le script
rep('<script>\nconst $=id=>', `<script>
const localStorage=(()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>{m.set(String(k),String(v))},removeItem:k=>{m.delete(k)}}})();
const $=id=>`);

// Pas de reprise d'une ancienne version dans la démonstration
cut('// Reprise unique des données enregistrées par la version Djaty', 'const abidjan=');

// Données fictives de l'année scolaire en cours
rep("const abidjan=()=>new Date().toISOString().slice(0,10);", `const abidjan=()=>new Date().toISOString().slice(0,10);
(function(){
 const T=abidjan(),y=yearOf(T),d0=new Date(y,8,1,12),span=Math.max(0,Math.round((new Date(T+'T12:00:00')-d0)/864e5));
 const at=f=>iso(new Date(d0.getTime()+Math.floor(Math.min(1,Math.max(0,f))*span)*864e5));
 const round=v=>Math.round(v/5000)*5000,rate=Math.min(.85,.25+span/330),ops=[],classes=[];
 [['6e A',42,95000],['6e B',39,95000],['5e A',41,95000],['4e A',37,105000],['3e A',40,115000],['2nde C',34,135000],['1re D',31,145000],['Tle D',29,150000]].forEach(([name,n,f],i)=>{
  const id='DEMO'+i;classes.push({id,y,name,log:[{d:first(y),n:n-3,f,lock:false,delta:null},{d:at(.3),n,f,lock:false,delta:3}]});
  const total=round(n*f*rate*(.82+.04*(i%5)));let left=total;
  [.35,.2,.15,.12,.1,.08].forEach((p,k)=>{const v=k===5?left:Math.min(left,round(total*p));if(v<=0)return;left-=v;ops.push({d:at((k+.4+i*.07)/6),cid:id,l:'Scolarité • '+(k?(k+1)+'e versement':'1er versement'),v})});
 });
 ops.push({d:at(.01),cid:'',l:'Frais d’inscription',v:1250000},{d:at(.08),cid:'',l:'Vente de tenues scolaires',v:385000},{d:at(.4),cid:'',l:'Fournitures de bureau',v:-47500},{d:at(.55),cid:'',l:'Craie et marqueurs',v:-18000},{d:at(.8),cid:'',l:'Réparation de tables-bancs',v:-125000});
 for(let m=0;m<12;m++){
  const mid=iso(new Date(y,8+m,15,12)),end=iso(new Date(y,8+m,28,12));
  if(mid<=T)ops.push({d:mid,cid:'',l:'Électricité',v:-85000},{d:mid,cid:'',l:'Eau',v:-32000},{d:mid,cid:'',l:'Cantine • participation des familles',v:640000});
  if(end<=T)ops.push({d:end,cid:'',l:'Salaires du personnel',v:-2850000});
 }
 localStorage.setItem(key,JSON.stringify({initial:1500000,goals:{[T.slice(0,7)]:4500000},ops:ops.filter(o=>o.d<=T).sort((a,b)=>a.d.localeCompare(b.d)),classes,inbox:[],school:'${NOM}'}));
})();`);

// Le code du relais Google n'est pas livré dans la démonstration
const r0 = s.indexOf('const RELAY="'), r1 = s.indexOf('";\nconst FORM_VIEW="', r0);
if (r0 < 0 || r1 < 0) throw new Error('Relais introuvable');
s = s.slice(0, r0) + 'const RELAY=""' + s.slice(r1 + 1);
cut(' // Le rappel de l’ancien numéro d’agent ne sert qu’au Collège Privé Djaty', ' return text\n}');
rep("||localStorage.getItem('djaty.operator.v1')", '');
rep(";localStorage.removeItem('djaty.operator.v1')", '');

// Fonctions réservées à la version achetée (les déclarations suivantes remplacent les précédentes)
rep('</script></body></html>', `
const ACHAT=${JSON.stringify(ACHAT)};
function achat(){if(confirm('Cette fonction est réservée à la version achetée : 5 000 FCFA, paiement unique, fichier envoyé après paiement Wave ou MTN MoMo.\\n\\nCommander sur WhatsApp ?'))window.open(ACHAT,'_blank','noopener')}
function saveFile(){achat()}
function exportCSV(){achat()}
function showRelay(){achat();return false}
function prepareScript(){achat()}
function enableMail(){achat()}
function connectForm(){achat()}
function syncNow(){}
function clearTrial(){if(confirm('Revenir aux données de démonstration d’origine ?'))location.reload()}
</script></body></html>`);

// Contrôles : rien de l'établissement d'origine, pas de relais, script valide
const bad = s.match(/djaty|cspdjaty|MailApp|SpreadsheetApp/gi);
if (bad) throw new Error('Contenu interdit dans la démonstration : ' + [...new Set(bad)].join(', '));
new Function(s.split('<script>')[1].split('</script></body>')[0]);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, s);
console.log(`Démonstration écrite : ${path.relative(path.join(__dirname, '..'), OUT)} (${(s.length / 1024).toFixed(0)} Kio)`);

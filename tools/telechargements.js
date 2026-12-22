// Fichiers téléchargeables proposés sur zintaservices.com (page « Logiciels », pages Télécharger).
//
//   node tools/telechargements.js liste             relit les dernières versions sur GitHub et met à jour tools/telechargements.json
//   node tools/telechargements.js envoyer [id…]     montre ce qui serait copié vers Cloudflare R2 (aucun envoi)
//   node tools/telechargements.js envoyer [id…] --oui   copie vraiment : télécharge depuis GitHub, vérifie l'empreinte SHA-256,
//                                                    envoie dans R2, vérifie l'adresse publique, puis met à jour la liste
//   node tools/telechargements.js verifier          vérifie que chaque adresse de la liste répond, avec la bonne taille
//
// Ensuite : node tools/site.js, puis publication du site (voir l'en-tête de tools/site.js).
// L'envoi utilise wrangler (compte Cloudflare connecté avec « npx wrangler login »). Les mises à jour automatiques
// de SknEDU-studio ne passent pas par ici : elles restent sur GitHub.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const LISTE = path.join(__dirname, 'telechargements.json');
const BUCKET = 'zintaservices-telechargements';
const R2_BASE = 'https://telechargements.zintaservices.com';
const TMP = path.join(os.tmpdir(), 'zinta-telechargements'); // hors du dépôt
const GARDER = 2; // versions conservées dans R2 par logiciel (rappel affiché, rien n'est supprimé automatiquement)

// Logiciels publiés sur GitHub et fichiers retenus pour le public (règles identiques à site/assets/site.js)
const LOGICIELS = {
  'sknedu-studio': {
    nom: 'SknEDU-studio', depot: 'ZintaSkn/edupdf-studio',
    fichiers: {
      'win-setup': /setup[^/]*\.exe$/i,
      'win-zip': /-win\.zip$/i,
      'mac-arm': /-arm64\.dmg$/i,
      'mac-x64': /^(?!.*arm64).*\.dmg$/i,
      linux: /\.appimage$/i,
    },
  },
  'sknia-detector': {
    nom: 'SknIADetector', depot: 'ZintaSkn/SknIADetector',
    fichiers: {
      'win-zip': /-windows\.zip$/i, // le code source n'est plus distribué (dépôt privé depuis le 15/12/2026)
    },
  },
};
const TYPES = { '.exe': 'application/vnd.microsoft.portable-executable', '.zip': 'application/zip', '.dmg': 'application/x-apple-diskimage', '.appimage': 'application/octet-stream' };

const lire = () => (fs.existsSync(LISTE) ? JSON.parse(fs.readFileSync(LISTE, 'utf8')) : { logiciels: {} });
const ecrire = (l) => fs.writeFileSync(LISTE, JSON.stringify(l, null, 2) + '\n');
const mo = (n) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${Math.round(n / 1048576)} Mo`);
const surR2 = (f) => f.url.startsWith(R2_BASE + '/');

// La liste est un fichier : on n'accepte que des adresses attendues (fichiers publiés dans les dépôts ZintaSkn sur GitHub,
// ou le domaine R2) et des noms de fichier simples, pour qu'une liste modifiée ne puisse ni viser un autre serveur
// ni écrire hors du dossier temporaire.
const ADRESSES = [
  /^https:\/\/github\.com\/ZintaSkn\/[\w.-]+\/releases\/download\/v[\w.-]+\/[\w.-]+$/,
  /^https:\/\/telechargements\.zintaservices\.com\/[\w-]+\/[\w.-]+\/[\w.-]+$/, // = R2_BASE, écrit en clair
];
function adresseSure(u) {
  const s = String(u);
  if (!ADRESSES.some((re) => re.test(s))) throw new Error(`Adresse refusée (ni GitHub ZintaSkn ni ${R2_BASE}) : ${s}`);
  return new URL(s).href;
}
function nomSur(n) {
  if (!/^[\w][\w.-]*$/.test(String(n))) throw new Error(`Nom de fichier refusé : ${n}`);
  return String(n);
}
// npx lancé directement avec Node, sans interpréteur de commandes : aucun argument n'est réinterprété.
function npx(args) {
  const dir = path.dirname(process.execPath);
  const cli = [path.join(dir, 'node_modules', 'npm', 'bin', 'npx-cli.js'), path.join(dir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npx-cli.js')].find((p) => fs.existsSync(p));
  if (!cli) throw new Error('npx introuvable à côté de Node.js');
  return spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit' });
}

// Jeton GitHub : variable GITHUB_TOKEN, sinon la connexion de « gh » sur ce PC (nécessaire pour les dépôts privés, comme SknIADetector).
let jetonLu = null;
function jeton() {
  if (jetonLu === null) {
    jetonLu = process.env.GITHUB_TOKEN || '';
    if (!jetonLu) { const r = spawnSync('gh', ['auth', 'token'], { encoding: 'utf8', windowsHide: true }); if (r.status === 0) jetonLu = String(r.stdout).trim(); }
  }
  return jetonLu;
}
function entetes(accept) {
  const h = { Accept: accept || 'application/vnd.github+json', 'User-Agent': 'zintaservices-telechargements' };
  if (jeton()) h.Authorization = `Bearer ${jeton()}`;
  return h;
}
async function github(depot, route) {
  const r = await fetch(`https://api.github.com/repos/${depot}/releases/${route || 'latest'}`, { headers: entetes() });
  if (!r.ok) throw new Error(`GitHub ${depot} : HTTP ${r.status}${r.status === 404 && !jeton() ? ' (dépôt privé ? connectez « gh » ou définissez GITHUB_TOKEN)' : ''}`);
  return r.json();
}
// Fichier d'une publication GitHub : passe par l'API, seule voie qui marche aussi pour un dépôt privé.
async function ouvrirGithub(url) {
  const m = /^https:\/\/github\.com\/(ZintaSkn\/[\w.-]+)\/releases\/download\/(v[\w.-]+)\/([\w.-]+)$/.exec(url);
  const rel = await github(m[1], 'tags/' + encodeURIComponent(m[2]));
  const a = rel.assets.find((x) => x.name === m[3]); if (!a) throw new Error(`${m[3]} : absent de la publication ${m[2]}`);
  return fetch(a.url, { headers: entetes('application/octet-stream'), redirect: 'follow' });
}

async function liste() {
  const avant = lire();
  const apres = { note: 'Fichier produit par tools/telechargements.js : ne pas modifier à la main.', logiciels: {} };
  for (const [id, L] of Object.entries(LOGICIELS)) {
    const rel = await github(L.depot);
    const version = rel.tag_name.replace(/^v/, '');
    const ancien = (avant.logiciels[id] && avant.logiciels[id].version === version) ? avant.logiciels[id] : null;
    const fichiers = [];
    for (const [cle, re] of Object.entries(L.fichiers)) {
      const a = rel.assets.find((x) => re.test(x.name) && !/\.blockmap$/i.test(x.name));
      if (!a) { console.warn(`  ${L.nom} ${version} : aucun fichier pour « ${cle} »`); continue; }
      if (!a.digest || !a.digest.startsWith('sha256:')) throw new Error(`${a.name} : GitHub ne donne pas d'empreinte SHA-256`);
      const f = { cle, nom: a.name, taille: a.size, sha256: a.digest.slice(7), url: a.browser_download_url };
      const deja = ancien && ancien.fichiers.find((x) => x.cle === cle && x.sha256 === f.sha256 && surR2(x));
      if (deja) f.url = deja.url; // déjà copié dans R2 : on garde l'adresse zintaservices.com
      fichiers.push(f);
    }
    apres.logiciels[id] = { nom: L.nom, version, date: rel.published_at.slice(0, 10), depot: `https://github.com/${L.depot}`, fichiers };
    const n = fichiers.filter(surR2).length;
    console.log(`${L.nom} ${version} (${rel.published_at.slice(0, 10)}) : ${fichiers.length} fichiers, ${n} sur zintaservices.com`);
  }
  ecrire(apres);
  console.log(`Liste écrite : ${path.relative(process.cwd(), LISTE)}`);
}

async function telecharger(f, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size === f.taille && await empreinte(dest) === f.sha256) return;
  const u = adresseSure(f.url);
  const r = u.startsWith('https://github.com/') ? await ouvrirGithub(u) : await fetch(u, { redirect: 'follow' });
  if (!r.ok) throw new Error(`${f.nom} : HTTP ${r.status}`);
  await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(dest));
  const h = await empreinte(dest);
  if (h !== f.sha256) { fs.rmSync(dest, { force: true }); throw new Error(`${f.nom} : empreinte SHA-256 différente de celle publiée sur GitHub, envoi annulé`); }
}
function empreinte(fichier) {
  return new Promise((ok, ko) => { const h = crypto.createHash('sha256'); fs.createReadStream(fichier).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', ko); });
}
async function enLigne(url, taille) {
  const r = await fetch(adresseSure(url), { method: 'HEAD', redirect: 'follow' });
  return r.ok && Number(r.headers.get('content-length')) === taille;
}

async function envoyer(ids, oui) {
  const l = lire();
  const choix = ids.length ? ids : Object.keys(l.logiciels);
  for (const id of choix) if (!l.logiciels[id]) throw new Error(`Logiciel inconnu : ${id} (connus : ${Object.keys(l.logiciels).join(', ')})`);
  const aFaire = choix.flatMap((id) => l.logiciels[id].fichiers.filter((f) => !surR2(f)).map((f) => ({ id, f, cle: `${id}/${l.logiciels[id].version}/${f.nom}` })));
  if (!aFaire.length) { console.log('Tout est déjà sur zintaservices.com.'); return; }
  console.log(`${oui ? 'Envoi' : 'Essai (aucun envoi)'} vers R2 « ${BUCKET} » :`);
  for (const { f, cle } of aFaire) console.log(`  ${cle}  (${mo(f.taille)})`);
  console.log(`  total ${mo(aFaire.reduce((s, x) => s + x.f.taille, 0))}`);
  if (!oui) { console.log('\nPour envoyer vraiment, ajoutez --oui.'); return; }

  fs.mkdirSync(TMP, { recursive: true });
  for (const x of aFaire) {
    const local = path.join(TMP, nomSur(x.f.nom));
    process.stdout.write(`\n${x.f.nom} : téléchargement et vérification… `);
    await telecharger(x.f, local);
    console.log('empreinte conforme.');
    const ext = path.extname(x.f.nom).toLowerCase();
    const args = ['--yes', 'wrangler@4', 'r2', 'object', 'put', `${BUCKET}/${x.cle}`, '--remote', '--file', local,
      '--content-type', TYPES[ext] || 'application/octet-stream',
      '--content-disposition', `attachment; filename="${x.f.nom}"`,
      '--cache-control', 'public, max-age=31536000, immutable'];
    const r = npx(args);
    if (r.status !== 0) throw new Error(`${x.f.nom} : wrangler a échoué (code ${r.status}). La liste n'a pas été modifiée pour ce fichier.`);
    const url = `${R2_BASE}/${x.cle}`;
    if (!(await enLigne(url, x.f.taille))) throw new Error(`${url} ne répond pas avec la bonne taille : vérifiez le domaine personnalisé du compartiment R2.`);
    x.f.url = url;
    ecrire(l); // enregistré fichier par fichier : une coupure n'oblige pas à tout renvoyer
    console.log(`  en ligne : ${url}`);
  }
  console.log(`\nTerminé. Lancez node tools/site.js puis publiez le site. Gardez au plus ${GARDER} versions par logiciel dans R2 (suppression à la main dans le tableau de bord Cloudflare).`);
}

async function verifier() {
  const l = lire(); let ko = 0;
  for (const L of Object.values(l.logiciels)) for (const f of L.fichiers) {
    const ok = await enLigne(f.url, f.taille).catch(() => false);
    if (!ok) ko++;
    console.log(`${ok ? 'OK ' : 'ÉCHEC'}  ${L.nom} ${L.version}  ${f.nom}  ${surR2(f) ? 'zintaservices.com' : 'GitHub'}`);
  }
  if (ko) { console.error(`${ko} fichier(s) injoignable(s).`); process.exitCode = 1; }
}

module.exports = { telecharger, empreinte, enLigne };
if (require.main !== module) return;
const [cmd = 'liste', ...reste] = process.argv.slice(2);
const oui = reste.includes('--oui');
const ids = reste.filter((a) => !a.startsWith('--'));
({ liste: () => liste(), envoyer: () => envoyer(ids, oui), verifier: () => verifier() }[cmd] || (() => { console.error(`Commande inconnue : ${cmd}`); process.exitCode = 1; }))()
  .catch((e) => { console.error(`Erreur : ${e.message}`); process.exitCode = 1; });

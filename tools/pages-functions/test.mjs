// Tests de l'espace admin : node tools/pages-functions/test.mjs  (aucune connexion, base en mémoire, clés de test)
import assert from 'node:assert';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { traiter } from './lib/app.js';
import { administrateur } from './lib/acces.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('OK   ' + m); };
const base = new DatabaseSync(':memory:');
base.exec(fs.readFileSync(new URL('./migrations/0001_contenus.sql', import.meta.url), 'utf8'));
const req = (sql, a = []) => ({
  bind: (...b) => req(sql, b),
  // les paramètres numérotés (?1) sont passés par nom, les autres dans l'ordre
  faire(f) { const s = base.prepare(sql); return /\?1/.test(sql) ? s[f](Object.fromEntries(a.map((v, i) => ['?' + (i + 1), v]))) : s[f](...a); },
  async first() { return this.faire('get') || null; },
  async all() { return { results: this.faire('all') }; },
  async run() { return { meta: { changes: Number(this.faire('run').changes) } }; },
});
const DB = { prepare: (s) => req(s), async batch(l) { const r = []; for (const x of l) r.push(await x.all()); return r; } };
const seau = new Map();
const MEDIAS = {
  async put(k, v) { const o = v instanceof ReadableStream ? new Uint8Array(await new Response(v).arrayBuffer()) : new Uint8Array(v); seau.set(k, o); return { size: o.length }; },
  async get(k) { const o = seau.get(k); return o ? { size: o.length, body: o, httpEtag: '"x"', writeHttpMetadata() {}, arrayBuffer: async () => o.buffer } : null; },
  async head(k) { const o = seau.get(k); return o ? { size: o.length } : null; },
  async list({ prefix }) { return { objects: [...seau].filter(([k]) => k.startsWith(prefix)).map(([key, o]) => ({ key, size: o.length })) }; },
  async delete(k) { for (const x of [].concat(k)) seau.delete(x); },
};
const local = { DB, MEDIAS, ADMIN_LOCAL: 'oui' }, O = 'http://localhost', V = 'https://zintaservices.com';
const appel = (env, chemin, o = {}, origine = O) => traiter({
  env, next: async () => new Response('PAGE ADMIN', { headers: { 'content-type': 'text/html' } }),
  request: new Request(origine + chemin, { method: o.m || 'GET', headers: { ...(o.c ? { 'content-type': 'application/json' } : {}), ...o.h }, body: o.c ? (typeof o.c === 'string' ? o.c : JSON.stringify(o.c)) : o.b }),
});
const admin = (chemin, m, c, h = {}) => appel(local, '/api/admin/' + chemin, { m, c, h: { origin: O, 'x-zinta': '1', ...h } });

// 1. Connexion : jeton Cloudflare Access
const algo = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const gen = () => crypto.subtle.generateKey({ ...algo, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
const vraie = await gen(), fausse = await gen(), jwk = { ...(await crypto.subtle.exportKey('jwk', vraie.publicKey)), kid: 'k1' };
const certs = async () => Response.json({ keys: [jwk] }), T = Date.now() / 1000;
const env = { DB, MEDIAS, ACCESS_EQUIPE: 'equipe', ACCESS_AUD: 'aud1', ADMIN_EMAILS: 'chef@exemple.test' };
const jeton = async (c = {}, { cle = vraie, tete = {} } = {}) => {
  const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const d = e({ alg: 'RS256', kid: 'k1', ...tete }) + '.' + e({ iss: 'https://equipe.cloudflareaccess.com', aud: ['aud1'], exp: T + 600, email: 'chef@exemple.test', ...c });
  return d + '.' + Buffer.from(await crypto.subtle.sign(algo, cle.privateKey, Buffer.from(d))).toString('base64url');
};
const qui = async (j, e = env) => administrateur(new Request(V + '/admin/', { headers: j ? { 'Cf-Access-Jwt-Assertion': j } : {} }), e, certs);
ok(await qui(await jeton()) === 'chef@exemple.test', 'jeton valide et adresse autorisée : accès');
ok(await qui(await jeton({ email: 'autre@exemple.test' })) === null, 'adresse non autorisée : refus');
ok(await qui(await jeton({}, { cle: fausse })) === null, 'jeton signé par une autre clé : refus');
ok(await qui(await jeton({ exp: T - 5 })) === null, 'jeton expiré : refus');
ok(await qui(await jeton({ aud: ['autre'] })) === null, 'jeton d’une autre application : refus');
ok(await qui(await jeton({ iss: 'https://pirate.cloudflareaccess.com' })) === null, 'jeton d’une autre équipe : refus');
const sansSignature = (await jeton({}, { tete: { alg: 'none' } })).replace(/[^.]+$/, '');
ok(await qui(sansSignature) === null && await qui('x.y.z') === null && await qui('') === null, 'jeton sans signature, illisible ou absent : refus');
for (const k of ['ACCESS_EQUIPE', 'ACCESS_AUD', 'ADMIN_EMAILS']) ok(await qui(await jeton(), { ...env, [k]: '' }) === null, `réglage ${k} manquant : refus`);
ok(await qui('', { ...env, ADMIN_LOCAL: 'oui' }) === null, 'le mode d’essai local ne marche pas sur le vrai site');
let r = await appel(env, '/admin/', {}, V);
ok(r.status === 403 && !(await r.text()).includes('admin.js'), 'page admin sans connexion : 403');
for (const [m, c] of [['GET', 'etat'], ['POST', 'elements'], ['DELETE', 'elements/x'], ['PUT', 'medias/x/480.webp'], ['PUT', 'reglages/education']]) {
  const s = (await appel(env, '/api/admin/' + c, { m, ...(m === 'GET' || m === 'DELETE' ? {} : { c: {} }), h: { origin: V, 'x-zinta': '1' } }, V)).status;
  ok(s === 401, `${m} ${c} sans connexion : 401`);
}
for (const [c, type, extrait] of [['/admin/', 'text/html', 'admin.js'], ['/admin/admin.css', 'text/css', '{'], ['/admin/admin.js', 'text/javascript', '/api/admin/']]) {
  r = await appel(local, c); ok(r.status === 200 && r.headers.get('content-type').startsWith(type) && (await r.text()).includes(extrait), `${c} : servi à l’administrateur connecté`);
}
ok((await appel(local, '/admin/constructor')).status === 404, 'fichier admin inconnu : 404');
ok(!fs.existsSync(new URL('../../site/admin', import.meta.url)), 'aucun fichier de l’admin parmi les fichiers publics du site');

// 2. Demandes venant d'un autre site
const P = { section: 'electronique', type: 'produit', titre_fr: 'Clé USB', prix: 4500, statut: 'publie' };
ok((await admin('elements', 'POST', P, { origin: 'https://pirate.test' })).status === 403, 'modification lancée depuis un autre site : 403');
ok((await admin('elements', 'POST', P, { 'x-zinta': '' })).status === 403, 'modification sans l’en-tête de la page admin : 403');

// 3. Contenus
r = await admin('elements', 'POST', P); const { id } = await r.json(); ok(r.status === 200 && id, 'produit créé');
const mauvais = [['titre vide', { titre_fr: ' ' }], ['section inconnue', { section: 'x' }], ['type inconnu', { type: 'x' }], ['prix négatif', { prix: -1 }], ['promo plus chère que le prix', { prix_promo: 9000 }], ['lien javascript:', { lien: 'javascript:alert(1)' }], ['lien //pirate', { lien: '//pirate.test' }], ['photo inexistante', { medias: ['aaaaaaaaaaaaaaaaaaaaaaaa'] }]];
for (const [quoi, x] of mauvais) { const s = (await admin('elements', 'POST', { ...P, ...x })).status; ok([400, 404, 409].includes(s), `${quoi} : refusé`); }
const etat = async () => (await admin('etat', 'GET')).json();
const e = (await etat()).elements.find((x) => x.id === id);
ok((await admin('elements/' + id, 'PUT', { ...P, titre_fr: 'Clé 64 Go', version: e.version })).status === 200, 'produit modifié');
ok((await admin('elements/' + id, 'PUT', { ...P, titre_fr: 'Ancienne page', version: e.version })).status === 409, 'modification depuis une page périmée : refusée, rien n’est écrasé');
ok((await admin('elements/' + id, 'DELETE')).status >= 400, 'suppression directe d’un contenu en ligne : refusée');
const chercher = async () => JSON.stringify(await (await appel(env, '/api/recherche?lang=fr', {}, V)).json());
ok((await chercher()).includes('Clé 64 Go'), 'produit en ligne : trouvé par la recherche');
await admin(`elements/${id}/statut`, 'POST', { statut: 'archive' });
ok(!(await chercher()).includes('Clé 64 Go'), 'archivé : absent du site');
ok((await admin('elements/' + id, 'DELETE')).status === 200 && !(await etat()).elements.length, 'archivé puis supprimé');

// 4. Fichiers
r = await admin('medias', 'POST', { genre: 'image', nom: 'a.jpg', largeur: 900, hauteur: 600 }); const med = (await r.json()).id;
const depot = (f, b) => appel(local, `/api/admin/medias/${med}/${f}`, { m: 'PUT', b, h: { origin: O, 'x-zinta': '1', 'content-length': String(b.length) } });
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Array(60).fill(1)]);
ok((await depot('480.jpg', new TextEncoder().encode('<html><script>alert(1)</script></html>                 '))).status >= 400, 'page web déguisée en photo : refusée');
for (const f of ['480.svg', '480.html', '..%2f..%2fx.jpg', '9999.jpg', 'film.mp4']) ok((await depot(f, jpg)).status >= 400, `fichier « ${f} » : refusé`);
ok((await depot('480.jpg', jpg)).status === 200, 'vraie photo : acceptée');
ok((await admin(`medias/${med}/fini`, 'POST', {})).status === 200, 'photo prête');
ok((await depot('480.jpg', jpg)).status >= 400, 'photo déjà en ligne : non remplaçable');
r = await appel(env, `/medias/${med}/480.jpg`, {}, V);
ok(r.status === 200 && r.headers.get('content-type') === 'image/jpeg' && r.headers.get('x-content-type-options') === 'nosniff', 'photo servie avec le bon type');
ok((await appel(env, `/medias/${med}/..%2fetat`, {}, V)).status === 404 && (await appel(env, `/medias/${med}/960.jpg`, {}, V)).status === 404, 'fichier absent ou chemin détourné : 404');

// 5. Commentaires
const com = (c, h = {}, o = V) => appel(env, '/api/commentaires', { m: 'POST', c: { section: 'sante', nom: 'Awa', texte: 'Bonjour', langue: 'fr', site: '', ...c }, h: { origin: o, 'cf-connecting-ip': '192.0.2.1', ...h } }, V);
ok((await com({})).status === 200, 'commentaire reçu');
const d = await etat();
ok(d.commentaires.length === 1 && d.commentaires[0].statut === 'attente' && !JSON.stringify(d).includes('192.0.2.1'), 'en attente de validation, adresse IP non enregistrée');
ok(!('empreinte' in d.commentaires[0]), 'empreinte jamais renvoyée');
ok((await com({}, {}, 'https://pirate.test')).status === 403, 'commentaire envoyé depuis un autre site : 403');
await com({ site: 'http://spam.test' }); ok((await etat()).commentaires.length === 1, 'robot (champ piège rempli) : ignoré');
ok((await com({ texte: '' })).status === 400 && (await com({ texte: 'x'.repeat(5000) })).status === 400 && (await com({ texte: 'x'.repeat(9000) })).status === 413, 'commentaire vide ou trop long : refusé');
let dernier; for (let i = 0; i < 6; i++) dernier = (await com({ texte: 'n° ' + i })).status;
ok(dernier === 429, 'envois en série : bloqués');
ok((await com({ texte: 'autre' }, { 'cf-connecting-ip': '192.0.2.9' })).status === 200, 'un autre visiteur n’est pas bloqué');
ok((await appel(env, '/api/commentaires', { m: 'POST', c: '{', h: { origin: V } }, V)).status === 400, 'demande illisible : 400');

// 6. Panne de la base : la page fixe reste servie
const muet = console.error; console.error = () => {};
r = await traiter({ env: {}, next: async () => new Response('PAGE FIXE', { headers: { 'content-type': 'text/html' } }), request: new Request(V + '/bio/') });
console.error = muet;
ok(r.status === 200 && (await r.text()) === 'PAGE FIXE' && r.headers.get('content-security-policy'), 'base indisponible : page fixe servie, avec ses protections');
console.log(`\n${n} contrôles réussis.`);

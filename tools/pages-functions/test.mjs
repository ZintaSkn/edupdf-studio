// Tests de l'espace admin : node tools/pages-functions/test.mjs  (aucune connexion, base en mémoire, clés de test)
import assert from 'node:assert';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { traiter } from './lib/app.js';
import { administrateur } from './lib/acces.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('OK   ' + m); };
const base = new DatabaseSync(':memory:');
for (const f of fs.readdirSync(new URL('./migrations/', import.meta.url)).sort()) base.exec(fs.readFileSync(new URL('./migrations/' + f, import.meta.url), 'utf8'));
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
for (const [m, c] of [['GET', 'etat'], ['POST', 'elements'], ['DELETE', 'elements/x'], ['PUT', 'medias/x/480.webp'], ['PUT', 'reglages/education'], ['PUT', 'commandes/CMD-20261223-AAAA']]) {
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

// 6. Commandes
const cmd = (c, h = {}) => appel(env, '/api/commandes', { m: 'POST', c, h: { origin: V, 'cf-connecting-ip': '198.51.100.1', ...h } }, V);
const cmds = async () => (await (await admin('etat', 'GET')).json()).commandes, une = async (ref) => (await cmds()).find((c) => c.ref === ref);
const pa = { ref: 'CMD-20261223-ABC234', nom: 'Awa', tel: '0506070809', postes: ['1A2B-3C4D-5E6F-7A8B', 'AB2B-3C4D-5E6F-7A8B'], articles: [{ id: 'logiciel:sknia-detector', nom: 'x', prix: 1, qte: 2 }, { id: 'zz:libre', nom: 'Cahiers', prix: 0, qte: 12 }] };
ok((await cmd(pa, { origin: 'https://pirate.test' })).status === 403, 'commande envoyée par un autre site : 403');
ok((await cmd(pa)).status === 200, 'commande du panier enregistrée');
let k = await une(pa.ref); ok(k.postes.join() === 'AB2B-3C4D-5E6F-7A8B', 'code d’exemple retiré de la commande');
ok(k.total === 6000 && k.devis === 1 && k.articles[0].vu === 1 && k.articles[0].nom.startsWith('SknIADetector') && k.statut === 'recue', 'prix recalculé par le serveur, prix falsifié signalé');
ok(!('empreinte' in k) && !JSON.stringify(k).includes('198.51.100'), 'commande : adresse IP jamais renvoyée');
ok((await cmd({ ...pa, nom: 'Pirate' }, { 'cf-connecting-ip': '198.51.100.7' })).status === 409 && (await une(pa.ref)).nom === 'Awa', 'commande non modifiable par un autre visiteur');
ok((await cmd({ ...pa, ville: 'Abidjan' })).status === 200 && (await cmds()).length === 1 && (await une(pa.ref)).ville === 'Abidjan', 'même référence, même visiteur : commande corrigée, pas de doublon');
for (const [m, x] of [['quantité', { articles: [{ ...pa.articles[0], qte: 0 }] }], ['panier vide', { articles: [] }], ['code du poste', { postes: ['ZZ'] }], ['référence', { ref: "CMD-1'; rm" }], ['nom absent', { nom: '' }]]) ok((await cmd({ ...pa, ...x })).status === 400, 'commande refusée : ' + m);
const sknc = (x = {}) => 'SKNC.' + Buffer.from(JSON.stringify({ v: 1, ref: 'CMD-20261223-LIC234', offre: 'ens-1a', edition: 'enseignant', jours: 365, qte: 1, email: 'prof@ecole.test', nom: 'Aïcha Koné', org: '', date: '2026-12-23', ...x })).toString('base64url');
ok((await cmd({ code: sknc(), declare: 'Wave' })).status === 200, 'commande de licence enregistrée');
k = await une('CMD-20261223-LIC234');
ok(k.total === 15000 && k.nom === 'Aïcha Koné' && JSON.parse(Buffer.from(k.code.slice(5), 'base64url')).jours === 365, 'commande de licence : montant officiel et code vérifié');
for (const [m, x] of [['durée falsifiée', { jours: 3660 }], ['offre inconnue', { offre: 'gratuit' }], ['3 postes pour une école', { offre: 'etab-1a', edition: 'etablissement', qte: 3 }], ['e-mail piégé', { email: "a'b@c.ci" }]]) ok((await cmd({ code: sknc({ ...x, ref: 'CMD-20261223-FAUX23' }) })).status === 400, 'licence refusée : ' + m);
const suivi = (ref, c) => admin('commandes/' + ref, 'PUT', c);
ok((await suivi(k.ref, { statut: 'payee', version: k.version })).status === 400, 'payée sans montant reçu : refusé');
ok((await suivi(k.ref, { statut: 'payee', montant: 15000, moyen: 'Wave', version: k.version })).status === 200 && (await une(k.ref)).payee_le > 0, 'commande payée, date gardée');
ok((await suivi(k.ref, { statut: 'livree', montant: 15000, version: k.version })).status === 409, 'deux fenêtres ouvertes : pas d’écrasement');
ok((await cmd({ code: sknc({ nom: 'Autre' }) })).status === 409 && (await une(k.ref)).nom === 'Aïcha Koné', 'commande payée : le client ne peut plus la modifier');
ok((await suivi(k.ref, { statut: 'livree', montant: 15000, version: k.version + 1 })).status === 200 && (await une(k.ref)).livree_le > 0, 'commande livrée');
ok((await admin('commandes/' + k.ref, 'DELETE')).status === 409, 'commande livrée : suppression refusée');
ok((await admin('commandes', 'POST', { nom: 'Kofi', article: 'Clé USB', prix: 4000, qte: 2 })).status === 200 && (await cmds()).some((x) => x.origine === 'admin' && x.total === 8000), 'commande ajoutée à la main');
ok((await admin('commandes', 'POST', { code: 'Bonjour ' + sknc() })).status === 409, 'commande déjà au registre : pas de doublon');
k = await une(pa.ref); await suivi(pa.ref, { statut: 'annulee', version: k.version });
ok((await admin('commandes/' + pa.ref, 'DELETE')).status === 200 && !(await une(pa.ref)), 'commande annulée puis supprimée');
let der; for (let i = 0; i < 21; i++) der = (await cmd({ ...pa, ref: 'CMD-20261223-SER' + (100 + i) })).status;
ok(der === 429, 'commandes en série : bloquées');

// Coffre des licences (service séparé, simulé ici ; ses propres tests : coffre/test.mjs)
{
  ok((await (await admin('etat', 'GET')).json()).coffre === null && (await admin('coffre/preparer', 'POST', {})).status === 503, 'coffre absent : admin utilisable, création refusée');
  const vus = [], avec = { ...local, COFFRE: { async fetch(u, o) { vus.push(o.headers['Cf-Access-Jwt-Assertion']); return u.endsWith('/creer') ? Response.json({ nom: 'SknEDU-studio', ref: 'CMD-X', total: 1, cles: ['SKN1.secret'] }) : Response.json({ erreur: 'non' }, { status: 403 }); } } };
  const co = (op, h = {}, e = avec) => appel(e, '/api/admin/coffre/' + op, { m: 'POST', c: { a: 1 }, h: { origin: O, 'x-zinta': '1', ...h } });
  ok((await co('creer', { origin: 'https://pirate.test' })).status === 403 && (await co('etat')).status === 404 && !vus.length, 'coffre : autre site et opération inconnue refusés');
  ok((await appel({ ...avec, ADMIN_LOCAL: undefined }, '/api/admin/coffre/creer', { m: 'POST', c: {}, h: { origin: O, 'x-zinta': '1' } })).status === 401 && !vus.length, 'coffre : injoignable sans connexion');
  ok((await co('preparer')).status === 403 && (await co('creer', { 'cf-access-jwt-assertion': 'jeton' })).status === 200 && vus.length === 2 && vus[1] === 'jeton', 'coffre : jeton de connexion, réponses et refus transmis');
  const j = JSON.stringify((await (await admin('etat', 'GET')).json()).journal); ok(j.includes('création de licence demandée') && !j.includes('SKN1.'), 'licence créée : notée au journal, sans la clé');
}

// 7. Panne de la base : la page fixe reste servie
const muet = console.error; console.error = () => {};
r = await traiter({ env: {}, next: async () => new Response('PAGE FIXE', { headers: { 'content-type': 'text/html' } }), request: new Request(V + '/bio/') });
console.error = muet;
ok(r.status === 200 && (await r.text()) === 'PAGE FIXE' && r.headers.get('content-security-policy'), 'base indisponible : page fixe servie, avec ses protections');
console.log(`\n${n} contrôles réussis.`);

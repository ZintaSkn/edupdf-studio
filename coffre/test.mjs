// Tests du coffre : node coffre/test.mjs  (aucune connexion, clés jetables). Les licences sont relues par les vrais contrôles de SknEDU-studio.
import assert from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { creerCoffre } from './coeur.js';
const require = createRequire(import.meta.url);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('OK   ' + m); };
const refuse = async (p, statut, m) => { let e; try { await p; } catch (x) { e = x; } ok(e && e.statut === statut, `${m} : ${e ? e.message : 'accepté !'}`); };

const sha = (d) => crypto.createHash('sha256').update(d).digest(), u = (b) => Buffer.from(b).toString('base64url');
/** Appareil simulé : même format qu'un navigateur. */
function appareil(alg = -7) {
  const k = alg === -7 ? crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }) : crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), id = crypto.randomBytes(32); let compteur = 0;
  const cl = (type, defi, o) => Buffer.from(JSON.stringify({ type, challenge: defi, origin: o.origine || 'https://zintaservices.com', crossOrigin: false }));
  const tete = (drap, o) => { const c = Buffer.alloc(4); c.writeUInt32BE(o.compteur ?? ++compteur); return Buffer.concat([sha(o.rpId || 'zintaservices.com'), Buffer.from([o.drap ?? drap]), c]); };
  return {
    id: u(id),
    creer: (defi, o = {}) => ({ id: u(id), cle: u(k.publicKey.export({ type: 'spki', format: 'der' })), alg, client: u(cl('webauthn.create', defi, o)), auth: u(Buffer.concat([tete(0x45, o), Buffer.alloc(16), Buffer.from([0, 32]), id, Buffer.from([0xa0])])) }),
    signer: (defi, o = {}) => { const c = cl(o.type || 'webauthn.get', defi, o), a = tete(0x05, o); return { id: u(id), client: u(c), auth: u(a), sig: u(crypto.sign('sha256', Buffer.concat([a, sha(c)]), k.privateKey)) }; },
  };
}
const CODE = 'ABCDE-FGHJK-LMNPQ-RSTUV-WXYZ2', cles = { CLE_SKNEDU: crypto.generateKeyPairSync('ed25519'), CLE_SKNIA: crypto.generateKeyPairSync('ed25519') };
const cmd = (ref, x = {}) => ({ ref, statut: 'payee', nom: 'Aïcha Koné', org: '', email: 'prof@ecole.ci', articles: [{ id: 'offre:ens-1a', nom: 'Enseignant', prix: 15000, qte: 1 }], total: 15000, montant: 15000, ...x });
const commandes = new Map(), alertes = []; let t = Date.parse('2026-12-27T10:00:00Z');
const sknia = { articles: [{ id: 'logiciel:sknia-detector', nom: 'SknIADetector', prix: 3000, qte: 1 }], total: 3000, montant: 3000 };
for (const c of [cmd('CMD-20261227-AAAA'), cmd('CMD-20261227-RECU', { statut: 'recue' }), cmd('CMD-20261227-PEU', { montant: 5000 }), cmd('CMD-20261227-FAUX', { articles: [{ id: 'offre:gratuit', nom: 'x', prix: 0, qte: 1 }] }),
  cmd('CMD-20261227-ECOLE', { org: 'Lycée X', articles: [{ id: 'offre:etab-1a', nom: 'École', prix: 7000, qte: 12 }], total: 84000, montant: 84000 }), cmd('CMD-20261227-IADT', sknia)]) commandes.set(c.ref, c);
const { OFFRES } = await import('../tools/pages-functions/lib/prix.js'), ecole = OFFRES.find((o) => o.parPoste); commandes.get('CMD-20261227-ECOLE').articles[0].id = 'offre:' + ecole.id;
const nouveau = (r = {}, actives = Object.keys(cles)) => { const m = new Map(); return creerCoffre({ store: { get: async (k) => structuredClone(m.get(k)), put: async (k, v) => void m.set(k, structuredClone(v)), delete: async (k) => m.delete(k), list: async (p) => [...m].filter(([k]) => k.startsWith(p)) },
  now: () => t, lireCommande: async (ref) => structuredClone(commandes.get(ref)), aCle: (k) => actives.includes(k), signer: async (k, s) => crypto.sign(null, Buffer.from(s), cles[k].privateKey).toString('base64url'), alerter: async (x) => void alertes.push(x),
  reglages: { origine: 'https://zintaservices.com', rpId: 'zintaservices.com', code: CODE, limite: 20, ...r } }); };

// 1. Appareils de confirmation
const c = nouveau(), a = appareil(), enroler = async (co, ap, x = {}, o) => { const { defi } = await co.defi(); return co.enroler({ code: CODE, nom: 'PC', defi, reponse: ap.creer(defi, o), ...x }); };
await refuse(c.preparer({ ref: 'CMD-20261227-AAAA', logiciel: 'sknedu' }), 409, 'aucun appareil enregistré');
await refuse(enroler(c, a, { code: 'mauvais' }), 403, 'appareil sans le bon code');
await refuse(enroler(c, a, {}, { origine: 'https://pirate.test' }), 403, 'appareil enregistré depuis un autre site');
await refuse(enroler(c, a, {}, { drap: 0x41 }), 403, 'appareil sans empreinte ni code');
await refuse(enroler(c, a, { defi: 'inconnu' }), 409, 'défi inventé');
ok((await enroler(c, a)).nom === 'PC' && (await enroler(c, appareil(-257), { code: CODE.toLowerCase().replaceAll('-', ' ') })).nom === 'PC', 'appareils ES256 et RS256 enregistrés avec le code');
await refuse(enroler(c, a), 409, 'appareil enregistré deux fois');
{ const x = nouveau(); for (let i = 0; i < 5; i++) await x.retirer({ code: 'non' + i, id: 'x' }).catch(() => {}); await refuse(enroler(x, a), 429, 'cinq mauvais codes : bloqué même avec le bon'); t += 3601e3; ok(await enroler(x, a), 'débloqué après une heure'); }
await refuse(enroler(nouveau({ code: '' }), a, { code: '' }), 503, 'coffre sans code configuré');

// 2. Commandes
for (const [ref, s, m] of [['CMD-20261227-RECU', 409, 'commande non payée'], ['CMD-20261227-PEU', 409, 'montant insuffisant'], ['CMD-20261227-FAUX', 400, 'offre inventée'], ['CMD-20261227-RIEN', 404, 'commande inconnue'], ['CMD-20261227-IADT', 400, 'mauvais logiciel']]) await refuse(c.preparer({ ref, logiciel: 'sknedu' }), s, m);
await refuse(c.preparer({ ref: 'CMD-20261227-AAAA', logiciel: 'constructor' }), 400, 'logiciel inventé');
await refuse(nouveau({}, ['CLE_SKNIA']).preparer({ ref: 'CMD-20261227-AAAA', logiciel: 'sknedu' }), 503, 'logiciel sans clé : désactivé');
for (const postes of [[], ['1A2B'], ['1A2B-3C4D-5E6F-7A8B', '1A2B-3C4D-5E6F-7A8C']]) await refuse(c.preparer({ ref: 'CMD-20261227-IADT', logiciel: 'sknia', postes }), 400, 'SknIADetector, codes de poste');

// 3. Confirmation
const prep = (ref = 'CMD-20261227-AAAA', logiciel = 'sknedu', postes, co = c) => co.preparer({ ref, logiciel, postes });
let p = await prep(); await refuse(c.creer({ defi: p.defi, reponse: appareil().signer(p.defi) }), 403, 'appareil inconnu');
await refuse(c.creer({ defi: p.defi, reponse: a.signer(p.defi) }), 409, 'défi déjà consommé');
for (const [m, o] of [['autre site', { origine: 'https://djaty.zintaservices.com' }], ['autre domaine', { rpId: 'pirate.test' }], ['sans empreinte ni code', { drap: 0x01 }], ['mauvaise action', { type: 'webauthn.create' }], ['appareil copié (compteur)', { compteur: 1 }]]) { p = await prep(); await refuse(c.creer({ defi: p.defi, reponse: a.signer(p.defi, o) }), 403, 'confirmation refusée, ' + m); }
p = await prep(); { const r = a.signer(p.defi), s = Buffer.from(r.sig, 'base64url'); s[s.length - 1] ^= 1; await refuse(c.creer({ defi: p.defi, reponse: { ...r, sig: u(s) } }), 403, 'signature modifiée'); }
{ const p1 = await prep(), p2 = await prep('CMD-20261227-ECOLE'); await refuse(c.creer({ defi: p2.defi, reponse: a.signer(p1.defi) }), 403, 'confirmation d’une commande utilisée pour une autre'); }
p = await prep(); t += 301e3; await refuse(c.creer({ defi: p.defi, reponse: a.signer(p.defi) }), 409, 'confirmation trop tardive');
{ const { defi } = await c.defi(); await refuse(c.creer({ defi, reponse: a.signer(defi) }), 409, 'défi d’enregistrement utilisé pour signer'); }
p = await prep(); commandes.get('CMD-20261227-AAAA').statut = 'annulee'; await refuse(c.creer({ defi: p.defi, reponse: a.signer(p.defi) }), 409, 'commande annulée entre-temps'); commandes.get('CMD-20261227-AAAA').statut = 'payee';

// 4. Création, relecture par les vrais logiciels
const creer = async (...x) => { const q = await prep(...x); return { ...await (x[3] || c).creer({ defi: q.defi, reponse: a.signer(q.defi) }), q }; };
const r = await creer(); ok(r.cles.length === 1 && !r.deja && r.message.includes(r.cles[0]) && /365 jours/.test(r.q.resume), 'licence SknEDU-studio créée : ' + r.q.resume);
const bis = await creer(); ok(bis.deja && bis.cles[0] === r.cles[0], 'commande redemandée : même clé, pas de nouvelle licence');
const e = await creer('CMD-20261227-ECOLE'); ok(e.cles.length === 12 && new Set(e.cles).size === 12, 'école : 12 licences différentes');
const pub = (k) => cles[k].publicKey.export({ type: 'spki', format: 'pem' });
{ // SknEDU-studio, puis son service d'activation
  const { createService } = require('../server/core.js'), srv = crypto.generateKeyPairSync('ed25519'), m = new Map();
  const s = createService({ store: { get: async (k) => m.get(k) || null, put: async (k, v) => void m.set(k, v) }, now: () => t, verifyLicence: async (x, sig) => crypto.verify(null, Buffer.from(x), cles.CLE_SKNEDU.publicKey, Buffer.from(sig, 'base64url')), sign: async (x) => crypto.sign(null, Buffer.from(x), srv.privateKey).toString('base64url') });
  const act = await s.activate({ key: r.cles[0], email: 'prof@ecole.ci', machine: 'a'.repeat(32) }); ok(act.edition === 'enseignant' && act.licences[0].remainingDays === 365, 'service d’activation SknEDU-studio : 365 jours');
  let refus; try { await s.activate({ key: r.cles[0], email: 'autre@ecole.ci', machine: 'b'.repeat(32) }); } catch (x) { refus = x.code; } ok(refus === 'EMAIL_MISMATCH', 'licence refusée pour un autre compte');
}
const i = await creer('CMD-20261227-IADT', 'sknia', ['1a2b-3c4d-5e6f-7a8b']); ok(i.cles.length === 1 && /27\/12\/2027/.test(i.q.resume), 'licence SknIADetector créée : ' + i.q.resume);
ok(!crypto.verify(null, Buffer.from(i.cles[0].split('.')[1]), pub('CLE_SKNEDU'), Buffer.from(i.cles[0].split('.')[2], 'base64url')), 'chaque logiciel a sa propre clé');
const et = await c.etat(); ok(et.emises.length === 3 && !JSON.stringify(et).includes('SKN1.') && !JSON.stringify(et).includes('prof@ecole.ci'), 'état du coffre : ni clé, ni donnée de client');
{ const x = nouveau({ limite: 1 }); await enroler(x, appareil(-257)); await enroler(x, a); await creer('CMD-20261227-AAAA', 'sknedu', undefined, x); const q = await prep('CMD-20261227-ECOLE', 'sknedu', undefined, x);
  await refuse(x.creer({ defi: q.defi, reponse: a.signer(q.defi) }), 429, 'limite par jour'); ok((await creer('CMD-20261227-AAAA', 'sknedu', undefined, x)).deja, 'limite atteinte : une clé déjà créée reste consultable'); t += 864e5; ok(!(await creer('CMD-20261227-ECOLE', 'sknedu', undefined, x)).deja, 'limite levée le lendemain'); }
await refuse(c.retirer({ code: 'x', id: a.id }), 403, 'retrait d’un appareil sans le code'); await c.retirer({ code: CODE, id: a.id }); p = await prep(); await refuse(c.creer({ defi: p.defi, reponse: a.signer(p.defi) }), 403, 'appareil retiré');
ok(alertes.some((x) => /Licence créée/.test(x)) && alertes.some((x) => /Appareil retiré/.test(x)) && !alertes.some((x) => x.includes('SKN1.')), 'alertes envoyées, sans aucune clé');
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ sknedu: r.cles[0], sknia: i.cles[0], pubEdu: pub('CLE_SKNEDU'), pubIa: pub('CLE_SKNIA') }));
console.log(`\n${n} contrôles du coffre réussis.`);

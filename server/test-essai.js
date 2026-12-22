// Tests de l'essai en ligne (SknIADetector) : node server/test-essai.js  (aucune connexion, horloge simulée, clé de test)
'use strict';
const crypto = require('crypto');
const assert = require('assert');
const { createTrialService, handleEssai, DAY } = require('./essai-core');
const { handle } = require('./core');

const srv = crypto.generateKeyPairSync('ed25519');
let T = Date.UTC(2026, 11, 22); const db = new Map();
const svc = createTrialService({
  store: { get: async (k) => (db.has(k) ? JSON.parse(db.get(k)) : null), put: async (k, v) => db.set(k, JSON.stringify(v)) },
  now: () => T,
  sign: async (d) => crypto.sign(null, Buffer.from(d), srv.privateKey).toString('base64url')
});
const P = '1A2B-3C4D-5E6F-7A8B'; const nonce = () => crypto.randomBytes(16).toString('hex');
const lire = (jeton) => { const m = /^SKNE\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(jeton); return m && { data: m[1], sig: m[2], p: JSON.parse(Buffer.from(m[1], 'base64url').toString()) }; };
const verifie = (texte, sig) => crypto.verify(null, Buffer.from(texte), srv.publicKey, Buffer.from(sig, 'base64url'));
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('OK   ' + m); };

(async () => {
  // Premier essai
  const n1 = nonce(); const r1 = await handleEssai(svc, 'POST', { produit: 'sknia-detector', poste: P, nonce: n1 });
  ok(r1.status === 200 && r1.body.ok && r1.body.debut === T && r1.body.fin === T + 15 * DAY, 'premier appel : l\'essai démarre, 15 jours');
  const j = lire(r1.body.jeton);
  ok(j && j.p.type === 'essai' && j.p.produit === 'sknia-detector' && j.p.poste === P && j.p.nonce === n1 && j.p.maintenant === T, 'jeton : type, produit, poste, nonce et heure du serveur');
  ok(verifie('SKNE.' + j.data, j.sig), 'signature valide avec la clé du service, sur « SKNE.<données> »');
  ok(!verifie(j.data, j.sig), 'la même signature ne vaut pas sur les données seules : un jeton d\'essai ne passe pas pour un jeton SknEDU-studio');
  ok(Object.keys(JSON.parse(db.get('essai:sknia-detector:' + P))).join() === 'debut', 'seule la date de début est conservée');

  // Essai en cours, puis expiré : la date de début ne bouge pas
  T += 10 * DAY; const r2 = await handleEssai(svc, 'POST', { produit: 'sknia-detector', poste: P.toLowerCase(), nonce: nonce() });
  ok(r2.body.debut === Date.UTC(2026, 11, 22) && r2.body.maintenant === T && r2.body.maintenant < r2.body.fin, 'jour 10 : même date de début, essai en cours');
  T += 6 * DAY; const r3 = await handleEssai(svc, 'POST', { produit: 'sknia-detector', poste: P, nonce: nonce() });
  ok(r3.body.debut === Date.UTC(2026, 11, 22) && r3.body.maintenant > r3.body.fin, 'jour 16 : essai expiré, pas relancé');
  const autre = await handleEssai(svc, 'POST', { produit: 'sknia-detector', poste: 'AAAA-BBBB-CCCC-DDDD', nonce: nonce() });
  ok(autre.body.debut === T, 'autre poste : son propre essai');

  // Refus
  const refus = async (body, code, method = 'POST') => (await handleEssai(svc, method, body)).body.code === code;
  ok(await refus({ produit: 'SknEDU-studio', poste: P, nonce: nonce() }, 'PRODUIT'), 'produit inconnu refusé');
  ok(await refus({ produit: 'toString', poste: P, nonce: nonce() }, 'PRODUIT'), 'nom de propriété JavaScript refusé comme produit');
  ok(await refus({ produit: 'sknia-detector', poste: 'mon nom', nonce: nonce() }, 'POSTE'), 'code de poste invalide refusé');
  ok(await refus({ produit: 'sknia-detector', poste: P }, 'NONCE'), 'demande sans nonce refusée');
  ok(await refus({}, 'METHOD', 'GET'), 'méthode GET refusée');
  ok(db.size === 2, 'aucun enregistrement créé par une demande refusée');

  // Les routes de SknEDU-studio ne connaissent pas /v1/essai (comportement inchangé)
  const h = await handle({}, 'POST', '/v1/essai', {});
  ok(h.status === 404 && h.body.code === 'NOT_FOUND', 'routes SknEDU-studio inchangées : /v1/essai n\'y est pas traité');
  console.log(`\n${n} contrôles de l'essai en ligne réussis.`);
})().catch((e) => { console.error('ÉCHEC', e.message); process.exitCode = 1; });

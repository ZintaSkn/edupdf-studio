// Tests du coffre : node coffre/test.mjs  (aucune connexion, clés jetables). Les licences sont relues par les vrais contrôles de SknEDU-studio.
import assert from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { creerCoffre, heure } from './coeur.js';
import { administrateur } from '../tools/pages-functions/lib/acces.js';
const require = createRequire(import.meta.url);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('OK   ' + m); };
const refuse = async (p, statut, m) => { let e; try { await p; } catch (x) { e = x; } ok(e && e.statut === statut, `${m} : ${e ? e.message : 'accepté !'}`); };

const MOI = 'admin@zinta.test', MOI2 = 'admin2@autre.test', cles = { CLE_SKNEDU: crypto.generateKeyPairSync('ed25519'), CLE_SKNIA: crypto.generateKeyPairSync('ed25519') };
const cmd = (ref, x = {}) => ({ ref, statut: 'payee', nom: 'Aïcha Koné', org: '', email: 'prof@ecole.ci', articles: [{ id: 'offre:ens-1a', nom: 'Enseignant', prix: 15000, qte: 1 }], total: 15000, montant: 15000, ...x });
const { OFFRES } = await import('../tools/pages-functions/lib/prix.js'), ecole = OFFRES.find((o) => o.parPoste);
const A = 'CMD-20261227-AAAA', B = 'CMD-20261227-BBBB', ECOLE = 'CMD-20261227-ECOLE', IA = 'CMD-20261227-IADT', T0 = Date.parse('2026-12-27T10:00:07.250Z');
const commandes = new Map(), alertes = []; let t = T0;
for (const c of [cmd(A), cmd(B), cmd('CMD-20261227-RECU', { statut: 'recue' }), cmd('CMD-20261227-PEU', { montant: 5000 }), cmd('CMD-20261227-FAUX', { articles: [{ id: 'offre:gratuit', nom: 'x', prix: 0, qte: 1 }] }),
  cmd(ECOLE, { org: 'Lycée X', articles: [{ id: 'offre:' + ecole.id, nom: 'École', prix: 7000, qte: 12 }], total: 84000, montant: 84000 }), cmd(IA, { articles: [{ id: 'logiciel:sknia-detector', nom: 'SknIADetector', prix: 3000, qte: 1 }], total: 3000, montant: 3000 })]) commandes.set(c.ref, c);
const nouveau = (r = {}, actives = Object.keys(cles)) => { const m = new Map(); return creerCoffre({ store: { get: async (k) => structuredClone(m.get(k)), put: async (k, v) => void m.set(k, structuredClone(v)), delete: async (k) => m.delete(k), list: async (p) => [...m].filter(([k]) => k.startsWith(p)).map((x) => structuredClone(x)) },
  now: () => t, lireCommande: async (ref) => structuredClone(commandes.get(ref)), aCle: (k) => actives.includes(k), signer: async (k, s) => crypto.sign(null, Buffer.from(s), cles[k].privateKey).toString('base64url'), alerter: async (x) => void alertes.push(x),
  reglages: { admins: `${MOI}, ${MOI2}`, limite: 20, delai: 60e3, ...r } }); };
const lire = (cle) => JSON.parse(Buffer.from(cle.split('.')[1], 'base64url'));
const prep = (co, ref = A, logiciel = 'sknedu', postes, qui = MOI) => co.preparer({ ref, logiciel, postes }, qui);
const creer = async (co, ...x) => { const q = await prep(co, ...x); return { ...await co.creer({ accord: q.accord }, MOI), q }; };
const revoir = (co, ref = A, logiciel = 'sknedu', qui = MOI) => co.revoir({ ref, logiciel }, qui);

// 1. Une seule adresse, quel que soit l'appareil
let c = nouveau();
for (const qui of ['', null, undefined, 'autre@zinta.test', 'admin@zinta.test.pirate.test']) { await refuse(prep(c, A, 'sknedu', undefined, qui ?? ''), 403, `compte « ${qui} », préparer`); }
await refuse(c.etat({}, 'autre@zinta.test'), 403, 'autre compte, état'); await refuse(revoir(c, A, 'sknedu', 'autre@zinta.test'), 403, 'autre compte, revoir');
{ const q = await prep(c); await refuse(c.creer({ accord: q.accord }, 'autre@zinta.test'), 403, 'autre compte, créer'); }
await refuse(prep(nouveau({ admins: ' , ' })), 503, 'coffre sans adresse configurée');
{ const x = nouveau(), q = await prep(x, A, 'sknedu', undefined, MOI2); await x.creer({ accord: q.accord }, MOI2); ok((await revoir(x, A, 'sknedu', MOI)).cles[0] === (await revoir(x, A, 'sknedu', MOI2)).cles[0], 'les deux adresses : l’une crée, l’autre revoit la même clé'); await refuse(prep(x, B, 'sknedu', undefined, `${MOI}, ${MOI2}`), 403, 'liste d’adresses à la place d’une adresse'); }
ok((await prep(c, A, 'sknedu', undefined, 'Admin@Zinta.test')).nb === 1, 'majuscules de l’adresse ignorées');
{ // jeton Cloudflare Access : vérifié par le coffre lui-même
  const k = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), autre = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), env = { ACCESS_EQUIPE: 'essai', ACCESS_AUD: 'aud', ADMIN_EMAILS: `${MOI}, ${MOI2}` };
  const u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), jeton = (x = {}, cle = k) => { const d = u({ alg: 'RS256', kid: '1' }) + '.' + u({ iss: 'https://essai.cloudflareaccess.com', aud: ['aud'], exp: Date.now() / 1000 + 600, email: MOI, ...x }); return d + '.' + crypto.sign('sha256', Buffer.from(d), cle.privateKey).toString('base64url'); };
  const qui = (j, a = {}) => administrateur(new Request('https://coffre/', { headers: { 'Cf-Access-Jwt-Assertion': j, ...a } }), env, async () => Response.json({ keys: [{ kid: '1', ...k.publicKey.export({ format: 'jwk' }) }] }));
  ok(await qui(jeton({ email: MOI2 })) === MOI2 && await qui(jeton()) === MOI && await qui(jeton(), { 'user-agent': 'Téléphone', 'cf-connecting-ip': '203.0.113.9' }) === MOI, 'même compte accepté depuis tout appareil et tout lieu');
  ok(!await qui(jeton({ email: 'autre@zinta.test' })) && !await qui(jeton({ exp: 1 })) && !await qui(jeton({ aud: ['x'] })) && !await qui(jeton({}, autre)) && !await qui(''), 'jeton d’un autre compte, expiré, d’une autre application, falsifié ou absent : refusé');
}

// 2. Commandes
for (const [ref, s, m] of [['CMD-20261227-RECU', 409, 'commande non payée'], ['CMD-20261227-PEU', 409, 'montant insuffisant'], ['CMD-20261227-FAUX', 400, 'offre inventée'], ['CMD-20261227-RIEN', 404, 'commande inconnue'], [IA, 400, 'mauvais logiciel']]) await refuse(prep(c, ref), s, m);
await refuse(prep(c, A, 'constructor'), 400, 'logiciel inventé');
await refuse(prep(nouveau({}, ['CLE_SKNIA'])), 503, 'logiciel sans clé : désactivé');
for (const postes of [[], ['1A2B'], ['1A2B-3C4D-5E6F-7A8B'], ['AB2B-3C4D-5E6F-7A8B', '1A2B-3C4D-5E6F-7A8C']]) await refuse(prep(c, IA, 'sknia', postes), 400, 'SknIADetector, codes de poste');

// 3. Accord à usage unique
await refuse(c.creer({ accord: 'inconnu' }, MOI), 409, 'accord inventé');
{ const q = await prep(c); t += 301e3; await refuse(c.creer({ accord: q.accord }, MOI), 409, 'accord trop ancien'); }
{ const q = await prep(c); commandes.get(A).statut = 'annulee'; await refuse(c.creer({ accord: q.accord }, MOI), 409, 'commande annulée entre-temps'); commandes.get(A).statut = 'payee'; }

// 4. Heure exacte, une clé à la fois
c = nouveau(); t = T0;
const r1 = await prep(c), r2 = await prep(c), o1 = await c.creer({ accord: r1.accord }, MOI);
ok(o1.nb === 1 && o1.heures[0] === T0 && o1.prochaine === null, 'première clé immédiate, heure exacte au millième');
await refuse(c.creer({ accord: r1.accord }, MOI), 409, 'même accord deux fois'); await refuse(c.creer({ accord: r2.accord }, MOI), 409, 'même commande deux fois');
await refuse(prep(c), 409, 'commande déjà livrée');
const v1 = await revoir(c), v2 = await revoir(c); ok(v1.cles.length === 1 && v1.cles[0] === v2.cles[0] && v1.message.includes(v1.cles[0]), 'clé revue : toujours la même');
ok(lire(v1.cles[0]).creee === '2026-12-27T10:00:07.250Z' && lire(v1.cles[0]).issued === '2026-12-27' && heure(T0) === '27/12/2026 à 10:00:07', 'date et heure signées dans la clé');
t += 1000; const o2 = await creer(c, B); ok(o2.nb === 0 && o2.prochaine === T0 + 60e3, 'autre commande une seconde après : mise en attente'); await refuse(revoir(c, B), 409, 'clé en attente non visible');
t = T0 + 59999; await c.avancer(); ok((await c.etat({}, MOI)).emises.find((x) => x.ref === B).nb === 0, '59,999 s : toujours rien');
t = T0 + 60e3; await c.avancer(); await c.avancer(); ok((await revoir(c, B)).heures[0] === T0 + 60e3, '60 s : deuxième clé créée');
t += 5000; await creer(c, IA, 'sknia', ['ab2b-3c4d-5e6f-7a8b']); const oe = await creer(c, ECOLE); ok(oe.nb === 0 && oe.total === 12, 'école : 12 clés en file, après la commande précédente');
{ let tours = 0; for (let p; (p = await c.prochaine()) !== null; tours++) { t = p; await Promise.all([c.avancer()]); await c.avancer(); } ok(tours === 13, 'treize clés, treize créations séparées'); }
const e = await revoir(c, ECOLE), i = await revoir(c, IA, 'sknia'), toutes = [...v1.heures, ...(await revoir(c, B)).heures, ...i.heures, ...e.heures].sort((a, b) => a - b);
ok(e.cles.length === 12 && new Set(e.cles).size === 12, 'école : 12 licences différentes'); ok(toutes.length === 15 && toutes.every((x, k) => !k || x - toutes[k - 1] >= 60e3), 'jamais deux clés à moins de 60 secondes, toutes commandes confondues');
t = Date.parse('2026-12-27T23:59:30Z'); { const x = nouveau(); await creer(x, A); await creer(x, IA, 'sknia', ['AB2B-3C4D-5E6F-7A8B']); t = await x.prochaine(); await x.avancer(); const l = lire((await revoir(x, IA, 'sknia')).cles[0]); ok(l.emise === '2026-12-28' && l.expire === '2027-12-28', 'clé créée après minuit : datée du bon jour'); }
{ const x = nouveau(); await creer(x, ECOLE); t = await x.prochaine(); await x.avancer(); commandes.get(ECOLE).statut = 'annulee'; t = await x.prochaine(); await x.avancer(); const s = (await x.etat({}, MOI)).emises[0]; ok(s.nb === 2 && s.arret && await x.prochaine() === null, 'commande annulée en cours : la suite s’arrête'); await refuse(revoir(x, ECOLE), 409, 'commande annulée : clés non affichées'); commandes.get(ECOLE).statut = 'payee'; }
{ const x = nouveau({ limite: 1 }); await creer(x, A); t += 61e3; const q = await prep(x, B); await refuse(x.creer({ accord: q.accord }, MOI), 429, 'limite par jour'); ok((await revoir(x)).cles.length === 1, 'limite atteinte : une clé déjà créée reste consultable'); t += 864e5; ok((await creer(x, B)).nb === 1, 'limite levée le lendemain'); }

// Remplacement : une seule fois, même échéance, autre poste
{ const x = nouveau(), P1 = 'AAAA-0000-1111-2222', P2 = 'BBBB-0000-1111-2222', R = (postes, logiciel = 'sknia', ref = IA, qui = MOI) => x.preparer({ ref, logiciel, postes, remplacer: true }, qui); t = T0;
  await refuse(R([P2]), 409, 'remplacer avant toute création'); await creer(x, IA, 'sknia', [P1]); const v = await revoir(x, IA, 'sknia'); ok((await x.etat({}, MOI)).emises[0].remplacable, 'licence remplaçable');
  await refuse(R([P1]), 400, 'même poste'); await refuse(R(['1A2B-3C4D-5E6F-7A8B']), 400, 'code d’exemple'); await refuse(R([P2], 'sknia', IA, 'autre@zinta.test'), 403, 'autre compte, remplacer');
  t += 40 * 864e5; const q = await R([P2]), q2 = await R([P2]); ok(q.resume.includes('27/12/2027') && q.resume.includes(P2), 'résumé : échéance d’origine et nouveau poste');
  commandes.get(IA).statut = 'annulee'; await refuse(x.creer({ accord: q2.accord }, MOI), 409, 'remplacement d’une commande annulée'); commandes.get(IA).statut = 'payee';
  const q3 = await R([P2]), o = await x.creer({ accord: q.accord }, MOI), w = await revoir(x, IA, 'sknia'), l = lire(w.cles[0]); ok(o.nb === 1 && o.remplacee && !o.remplacable && w.cles[0] !== v.cles[0], 'nouvelle clé créée');
  ok(l.expire === lire(v.cles[0]).expire && l.emise === '2027-02-05' && l.postes.join() === P2 && l.ref === IA + '-R1' && w.message.includes('nouvelle clé'), 'échéance inchangée, nouveau poste, nouvelle date de création');
  await refuse(R([P1]), 409, 'deuxième remplacement'); await refuse(x.creer({ accord: q3.accord }, MOI), 409, 'deuxième remplacement déjà préparé'); ok(alertes.at(-2).startsWith('Licence de remplacement créée'), 'remplacement signalé');
  t += 61e3; await creer(x, A); await refuse(R(undefined, 'sknedu', A), 400, 'SknEDU-studio : pas de remplacement'); }
{ const x = nouveau(); t = T0; await creer(x, IA, 'sknia', ['AAAA-0000-1111-2222']); const v = (await revoir(x, IA, 'sknia')).cles[0], q = await x.preparer({ ref: IA, logiciel: 'sknia', postes: ['BBBB-0000-1111-2222'], remplacer: true }, MOI), o = await x.creer({ accord: q.accord }, MOI); ok(o.nb === 0 && o.prochaine === T0 + 60e3, 'remplacement : même délai de 60 secondes');
  commandes.get(IA).statut = 'annulee'; t += 60e3; await x.avancer(); commandes.get(IA).statut = 'payee'; const e1 = (await x.etat({}, MOI)).emises[0]; ok((await revoir(x, IA, 'sknia')).cles[0] === v && e1.remplacable, 'remplacement interrompu : la première licence revient'); }
{ const x = nouveau({ limite: 1 }); t = T0; await creer(x, IA, 'sknia', ['AAAA-0000-1111-2222']); t += 61e3; const q = await x.preparer({ ref: IA, logiciel: 'sknia', postes: ['BBBB-0000-1111-2222'], remplacer: true }, MOI); await refuse(x.creer({ accord: q.accord }, MOI), 429, 'remplacement compté dans la limite du jour'); t += 400 * 864e5; await refuse(x.preparer({ ref: IA, logiciel: 'sknia', postes: ['BBBB-0000-1111-2222'], remplacer: true }, MOI), 409, 'licence expirée non remplaçable'); }

// 5. Relecture par les vrais contrôles
const pub = (k) => cles[k].publicKey.export({ type: 'spki', format: 'pem' });
{ // service d'activation SknEDU-studio
  const { createService } = require('../server/core.js'), srv = crypto.generateKeyPairSync('ed25519'), m = new Map();
  const s = createService({ store: { get: async (k) => m.get(k) || null, put: async (k, v) => void m.set(k, v) }, now: () => t, verifyLicence: async (x, sig) => crypto.verify(null, Buffer.from(x), cles.CLE_SKNEDU.publicKey, Buffer.from(sig, 'base64url')), sign: async (x) => crypto.sign(null, Buffer.from(x), srv.privateKey).toString('base64url') });
  const act = await s.activate({ key: v1.cles[0], email: 'prof@ecole.ci', machine: 'a'.repeat(32) }); ok(act.edition === 'enseignant' && act.licences[0].remainingDays === 365, 'service d’activation SknEDU-studio : 365 jours');
  let refus; try { await s.activate({ key: v1.cles[0], email: 'autre@ecole.ci', machine: 'b'.repeat(32) }); } catch (x) { refus = x.code; } ok(refus === 'EMAIL_MISMATCH', 'licence refusée pour un autre compte');
}
ok(!crypto.verify(null, Buffer.from(i.cles[0].split('.')[1]), pub('CLE_SKNEDU'), Buffer.from(i.cles[0].split('.')[2], 'base64url')), 'chaque logiciel a sa propre clé');
const et = JSON.stringify(await c.etat({}, MOI)); ok(!et.includes('SKN1.') && !et.includes('prof@ecole.ci'), 'état du coffre : ni clé, ni donnée de client');
ok(alertes.some((x) => /Licence créée le 27\/12\/2026 à 10:00:07/.test(x)) && alertes.some((x) => /Création arrêtée/.test(x)) && !alertes.some((x) => x.includes('SKN1.')), 'alertes datées, sans aucune clé');
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ sknedu: v1.cles[0], sknia: i.cles[0], pubEdu: pub('CLE_SKNEDU'), pubIa: pub('CLE_SKNIA') }));
console.log(`\n${n} contrôles du coffre réussis.`);

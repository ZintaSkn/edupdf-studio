// Tests des alertes : node alertes/test.mjs  (base en mémoire, aucun e-mail envoyé)
import assert from 'node:assert';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { creerAlertes, message } from './coeur.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('OK   ' + m); };
const base = new DatabaseSync(':memory:'), dossier = new URL('../tools/pages-functions/migrations/', import.meta.url);
for (const f of fs.readdirSync(dossier).sort()) { if (f.startsWith('0004')) base.exec("INSERT INTO commandes (ref, origine, cree_le, modifie_le) VALUES ('CMD-ANCIENNE', 'panier', 1, 1)"); base.exec(fs.readFileSync(new URL(f, dossier), 'utf8')); }
const req = (sql, a = []) => ({ bind: (...b) => req(sql, b), async first() { return base.prepare(sql).get(...a) || null; }, async all() { return { results: base.prepare(sql).all(...a) }; }, async run() { return { meta: { changes: Number(base.prepare(sql).run(...a).changes) } }; } });
const db = { prepare: (x) => req(x), async batch(l) { const r = []; for (const x of l) r.push(await x.all()); return r; } };
let t = Date.parse('2027-01-04T15:00:00Z'), panne = false; const mails = [];
const A = creerAlertes({ db, now: () => t, envoyer: async (objet, texte) => { if (panne) throw new Error('panne'); mails.push({ objet, texte }); } });
const cmd = (ref, x = {}) => base.prepare('INSERT INTO commandes (ref, origine, nom, tel, total, devis, statut, cree_le, modifie_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(ref, x.origine || 'panier', 'Awa Secret', '0506070809', x.total ?? 24000, x.devis || 0, x.statut || 'recue', t, t);
const com = (id) => base.prepare("INSERT INTO commentaires (id, section, nom, texte, cree_le) VALUES (?, 'sante', 'Awa Secret', 'message privé', ?)").run(id, t);
const min = (x) => { t += x * 60e3; };

ok(!await A.nouveautes() && !mails.length, 'commandes d’avant la mise en service : pas signalées');
cmd('CMD-20270104-AAAA'); ok(await A.nouveautes() && mails.length === 1 && mails[0].objet === '1 nouvelle commande' && mails[0].texte.includes('CMD-20270104-AAAA : 24 000 FCFA'), 'nouvelle commande : alerte immédiate');
ok(!await A.nouveautes(), 'commande déjà signalée : pas de doublon');
cmd('CMD-20270104-BBBB', { total: 0, devis: 1 }); com('c1'); ok(!await A.nouveautes() && mails.length === 1, 'moins de 10 minutes après : mis en attente');
min(11); ok(await A.nouveautes() && mails[1].objet === '1 nouvelle commande, 1 nouveau commentaire' && mails[1].texte.includes('articles sur devis') && mails[1].texte.includes('Bio santé'), 'le minuteur regroupe ce qui attendait');
ok(!JSON.stringify(mails).match(/Awa|0506070809|message privé/), 'aucune donnée du client dans les e-mails');
min(11); cmd('CMD-20270104-ADMI', { origine: 'admin' }); ok(!await A.nouveautes(), 'commande ajoutée par le vendeur : pas d’alerte');
cmd('CMD-20270104-CCCC'); panne = true; await assert.rejects(A.nouveautes()); panne = false; min(11); ok(await A.nouveautes() && mails[2].texte.includes('CCCC'), 'panne d’envoi : rien n’est perdu, nouvel essai');
min(11); for (let i = 0; i < 40; i++) cmd('CMD-20270104-S' + String(i).padStart(3, '0')); const r = await Promise.all([A.nouveautes(), A.nouveautes(), A.nouveautes()]);
ok(r.filter(Boolean).length === 1 && mails.length === 4 && mails[3].objet === '40 nouvelles commandes' && mails[3].texte.includes('et 30 de plus'), 'envois en série, simultanés : un seul e-mail');

ok(!await A.resume(), 'l’après-midi : pas de résumé');
base.exec('DELETE FROM commandes; DELETE FROM commentaires'); t = Date.parse('2027-01-05T07:03:00Z'); ok(!await A.resume() && mails.length === 4, 'rien à faire : pas de résumé');
t = Date.parse('2027-01-06T06:59:00Z'); cmd('CMD-20270106-PAYE', { statut: 'payee' }); cmd('CMD-20270106-RECU'); com('c2');
const art = (id, nom, ex, lots) => { base.prepare("INSERT INTO stock_articles (id, code, nom, rayon, seuil, exemple, cree_le, modifie_le) VALUES (?, ?, ?, 'bio', 5, ?, ?, ?)").run(id, id, nom, ex, t, t); lots.forEach(([q, p], i) => { base.prepare('INSERT INTO stock_lots (id, article, peremption, recu_le) VALUES (?, ?, ?, ?)').run(id + i, id, p, t); base.prepare("INSERT INTO stock_mouvements (le, qui, article, lot, type, qte) VALUES (?, 'x', ?, ?, 'entree', ?)").run(t, id, id + i, q); }); };
art('a1', 'Miel', 0, [[2, '']]); art('a2', 'Tisane', 0, [[50, '2027-02-10'], [4, '2027-01-01']]); art('a3', 'Produit fictif', 1, [[1, '']]); art('a4', 'Cahier', 0, []);
ok(!await A.resume(), 'avant 7 h : pas encore'); min(5); panne = true; await assert.rejects(A.resume()); panne = false; min(10);
ok(await A.resume() && mails.length === 5 && mails[4].objet === 'Votre journée du 06/01/2027', 'résumé du matin, même après une panne d’envoi');
const x = mails[4].texte; ok(x.includes('À livrer (payées) : 1\n- CMD-20270106-PAYE') && x.includes('Paiement à vérifier : 1') && x.includes('Miel : 3 (il en reste 2)') && x.includes('Cahier : 5 (en rupture)') && x.includes('à retirer : 1\n- Tisane : 4') && x.includes('90 jours : 1\n- Tisane : 50') && x.includes('Commentaires à valider : 1'), 'résumé : livraisons, paiements, ruptures, péremptions, commentaires');
ok(!x.includes('fictif') && !x.includes('Awa'), 'résumé : ni produit d’exemple, ni nom de client'); min(10); ok(!await A.resume(), 'un seul résumé par jour');

const m = message({ de: 'alertes@zintaservices.com', a: 'vendeur@exemple.test', objet: 'é'.repeat(60) + '\r\nBcc: pirate@exemple.test', texte: 'Bonjour à tous\n'.repeat(20), id: 'x', le: t }), [tete, corps] = m.split('\r\n\r\n');
ok(!/^Bcc/m.test(tete) && tete.split('\r\n').every((l) => l.length < 100) && [...tete.matchAll(/\?B\?([^?]+)\?=/g)].map((y) => Buffer.from(y[1], 'base64').toString()).join('').startsWith('é'.repeat(60)) && Buffer.from(corps, 'base64').toString() === 'Bonjour à tous\n'.repeat(20), 'e-mail bien formé, en-têtes non détournables');
console.log(`\n${n} contrôles des alertes réussis.`);

// Registre des commandes : enregistrement depuis le site, suivi par l'administrateur.
// Les prix envoyés par le navigateur ne font jamais foi : le total est recalculé ici. Les licences sont signées sur le PC du vendeur ou par le coffre (dossier coffre/), jamais ici.
import { Refus, texte, ligne, montant, nouvelId, empreinteDe, noter } from './contenus.js';
import { ARTICLES, OFFRES } from './prix.js';
import { suiteCommande } from './stocks.js';

export const ETATS = ['recue', 'payee', 'livree', 'annulee'];
const refuser = (m, s) => { throw new Refus(m, s); };
const REF = /^CMD-\d{8}-[A-Z0-9]{4,12}$/, POSTE = /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/, EMAIL = /^[^\s@<>()[\]\\,;:"']{1,64}@[^\s@<>()[\]\\,;:"']{1,180}\.[a-z]{2,}$/i;
const b64u = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const courriel = (v) => { const s = ligne(v, 254, 'E-mail').toLowerCase(); if (s && !EMAIL.test(s)) refuser('Adresse e-mail invalide.'); return s; };
const lesPostes = (v) => { const l = [...new Set((Array.isArray(v) ? v : []).map((x) => String(x).toUpperCase()))].filter((x) => x !== '1A2B-3C4D-5E6F-7A8B'); // exemple des anciens formulaires, jamais un vrai poste
  if (l.length > 100 || l.some((x) => !POSTE.test(x))) refuser('Code du poste invalide.'); return l; };
const quantite = (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 999) refuser('Quantité invalide.'); return n; };

/** Code « SKNC.… » de SknEDU-studio : relu, comparé aux offres, puis réécrit avec les seules valeurs vérifiées. */
export function lireCode(code) {
  let c; try { c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(code).slice(5).replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0)))); } catch { refuser('Code de commande illisible.'); }
  const o = c && OFFRES.find((x) => x.id === c.offre), qte = quantite(c && (c.qte || 1));
  if (!o || c.edition !== o.edition || c.jours !== o.jours || (o.parPoste ? qte < o.min || qte > 500 : qte !== 1)) refuser('Cette commande ne correspond à aucune offre.');
  const ref = String(c.ref || ''), email = courriel(c.email); if (!REF.test(ref) || !email) refuser('Commande incomplète.');
  const nom = ligne(c.nom, 100, 'Nom'), org = ligne(c.org, 120, 'Établissement'), poste = POSTE.test(c.poste) ? c.poste : '', date = /^\d{4}-\d\d-\d\d$/.test(c.date) ? c.date : new Date().toISOString().slice(0, 10);
  return { ref, email, nom, org, postes: poste ? [poste] : [], articles: [{ id: 'offre:' + o.id, nom: o.libelle, prix: o.prix, qte }], total: o.prix * qte, devis: 0,
    code: 'SKNC.' + b64u({ v: 1, ref, offre: o.id, edition: o.edition, jours: o.jours, qte, email, nom, org, ...(poste ? { poste } : {}), date }) };
}

async function lirePanier(db, b) {
  const l = b.articles; if (!Array.isArray(l) || !l.length || l.length > 100) refuser('Panier vide ou trop long.');
  const ids = l.map((x) => /^c:([0-9a-f]{24})$/.exec(String(x && x.id))?.[1]).filter(Boolean);
  const base = ids.length ? (await db.prepare("SELECT id, titre_fr, prix, prix_promo FROM elements WHERE statut = 'publie' AND id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all()).results : [];
  const connus = new Map(base.map((e) => ['c:' + e.id, [e.titre_fr, e.prix_promo ?? e.prix ?? 0]]));
  const articles = l.map((x) => {
    const id = ligne(x && x.id, 200, 'Article'), o = Object.hasOwn(ARTICLES, id) ? ARTICLES[id] : connus.get(id), qte = quantite(x.qte), vu = montant(x.prix, 'Prix') || 0;
    const prix = o ? o[1] : 0, a = { id, nom: o ? o[0] : ligne(x.nom, 200, 'Article'), prix, qte };
    if (!a.nom) refuser('Article sans nom.');
    return vu !== prix ? { ...a, vu } : a; // vu : prix affiché au client, différent du prix officiel
  });
  const nom = ligne(b.nom, 100, 'Nom'), ref = String(b.ref || ''); if (!nom || !REF.test(ref)) refuser('Commande incomplète.');
  return { ref, nom, org: ligne(b.org, 120, 'Établissement'), email: '', postes: lesPostes(b.postes), articles, code: '',
    total: articles.reduce((s, x) => s + x.prix * x.qte, 0), devis: articles.some((x) => !x.prix) ? 1 : 0 };
}

const CHAMPS = ['origine', 'nom', 'org', 'tel', 'email', 'ville', 'reception', 'remarque', 'articles', 'total', 'devis', 'postes', 'code', 'canal', 'declare'];
export async function commander(db, b, ip) {
  const c = b.code ? lireCode(b.code) : await lirePanier(db, b), m = Date.now();
  const o = { ...c, origine: b.code ? 'licence' : 'panier', tel: ligne(b.tel, 30, 'Téléphone').replace(/[^\d+ ().-]/g, ''), ville: ligne(b.ville, 80, 'Ville'), reception: ligne(b.reception, 40, 'Réception'), remarque: texte(b.remarque, 1000, 'Remarque'),
    canal: ['wa', 'mail', 'copy'].includes(b.canal) ? b.canal : '', declare: ligne(b.declare, 120, 'Paiement'), articles: JSON.stringify(c.articles), postes: JSON.stringify(c.postes) };
  const e = await empreinteDe(db, ip);
  await db.prepare('UPDATE commandes SET empreinte = NULL WHERE empreinte IS NOT NULL AND cree_le < ?').bind(m - 2 * 864e5).run();
  const n = await db.prepare("SELECT count(CASE WHEN empreinte = ?1 THEN 1 END) AS moi, count(*) AS tous, count(CASE WHEN ref = ?3 THEN 1 END) AS deja FROM commandes WHERE cree_le > ?2 AND (empreinte = ?1 OR statut = 'recue')").bind(e, m - 864e5, o.ref).first();
  if (!n.deja && (n.moi >= 20 || n.tous >= 300)) refuser('Trop de commandes enregistrées aujourd’hui.', 429);
  // Même référence : le client corrige sa commande, tant qu'elle n'a pas été traitée et depuis la même connexion
  const r = await db.prepare(`INSERT INTO commandes (ref, cree_le, modifie_le, empreinte, ${CHAMPS.join(', ')}) VALUES (?, ?, ?, ?, ${CHAMPS.map(() => '?').join(', ')})
    ON CONFLICT (ref) DO UPDATE SET ${CHAMPS.map((x) => `${x} = excluded.${x}`).join(', ')}, modifie_le = excluded.modifie_le, version = version + 1 WHERE commandes.statut = 'recue' AND commandes.empreinte = excluded.empreinte`)
    .bind(o.ref, m, m, e, ...CHAMPS.map((x) => o[x])).run();
  if (!r.meta.changes) refuser('Cette commande est déjà enregistrée.', 409);
}

// ---------------------------------------------------------------- administrateur
export const lire = (db) => db.prepare(`SELECT ref, statut, montant, moyen, transaction_ref, note, stock, cree_le, payee_le, livree_le, version, ${CHAMPS.join(', ')} FROM commandes ORDER BY cree_le DESC LIMIT 1000`);
export const versCommande = (l) => ({ ...l, articles: JSON.parse(l.articles), postes: JSON.parse(l.postes), stock: JSON.parse(l.stock) });

/** Commande reçue hors du site (téléphone, visite, demande préparée par le logiciel). */
export async function ajouter(db, qui, b) {
  const m = Date.now(), jour = new Date(m).toISOString().slice(0, 10).replace(/-/g, '');
  let o; const code = /SKNC\.[A-Za-z0-9_-]+/.exec(String(b.code || ''));
  if (String(b.code || '').trim() && !code) refuser('Code de commande : il commence par « SKNC. ».');
  if (code) o = { ...lireCode(code[0]), ville: '' };
  else {
    const articles = [{ id: 'libre', nom: ligne(b.article, 200, 'Article'), prix: montant(b.prix, 'Prix') || 0, qte: quantite(b.qte || 1) }];
    o = { ref: `CMD-${jour}-${nouvelId().slice(0, 8).toUpperCase()}`, nom: ligne(b.nom, 100, 'Nom'), org: ligne(b.org, 120, 'Établissement'), email: courriel(b.email), articles, postes: [], code: '', total: articles[0].prix * articles[0].qte, devis: articles[0].prix ? 0 : 1 };
    if (!o.nom || !articles[0].nom) refuser('Le nom du client et l’article sont obligatoires.');
  }
  o = { ...o, origine: 'admin', tel: ligne(b.tel, 30, 'Téléphone').replace(/[^\d+ ().-]/g, ''), ville: '', reception: '', remarque: '', canal: '', declare: '', articles: JSON.stringify(o.articles), postes: JSON.stringify(o.postes) };
  const r = await db.prepare(`INSERT OR IGNORE INTO commandes (ref, cree_le, modifie_le, ${CHAMPS.join(', ')}) VALUES (?, ?, ?, ${CHAMPS.map(() => '?').join(', ')})`).bind(o.ref, m, m, ...CHAMPS.map((x) => o[x])).run();
  if (!r.meta.changes) refuser('Cette commande est déjà dans le registre.', 409);
  await noter(db, qui, 'commande ajoutée', o.ref, o.ref).run(); return { ref: o.ref };
}
export async function suivre(db, qui, ref, b) {
  if (!ETATS.includes(b.statut)) refuser('État inconnu.');
  const m = Date.now(), v = [montant(b.montant, 'Montant reçu'), ligne(b.moyen, 40, 'Moyen de paiement'), ligne(b.transaction_ref, 80, 'Transaction'), texte(b.note, 1000, 'Note')];
  if (['payee', 'livree'].includes(b.statut) && v[0] === null) refuser('Indiquez le montant reçu avant de marquer la commande payée.');
  const c = await db.prepare('SELECT ref, statut, articles, stock, version FROM commandes WHERE ref = ?').bind(ref).first(), vue = Number(b.version) || 0;
  if (!c || c.version !== vue) refuser('Cette commande a changé entre-temps. Rechargez la page.', 409);
  // changement d'état et mouvements de stock dans la même transaction
  const suite = await suiteCommande(db, qui, c, b.statut, [ref, vue + 1, m]);
  const [r] = await db.batch([db.prepare(`UPDATE commandes SET statut = ?1, montant = ?2, moyen = ?3, transaction_ref = ?4, note = ?5, modifie_le = ?6, version = version + 1,
    payee_le = CASE WHEN ?1 IN ('payee', 'livree') THEN coalesce(payee_le, ?6) ELSE NULL END, livree_le = CASE WHEN ?1 = 'livree' THEN coalesce(livree_le, ?6) ELSE NULL END WHERE ref = ?7 AND version = ?8`).bind(b.statut, ...v, m, ref, vue), ...suite]).catch((e) => { if (/CHECK/i.test(String(e && e.message))) refuser('Le stock a changé entre-temps. Rechargez la page.', 409); throw e; });
  if (!r.meta.changes) refuser('Cette commande a changé entre-temps. Rechargez la page.', 409);
  await noter(db, qui, 'commande ' + { recue: 'reçue', payee: 'payée', livree: 'livrée', annulee: 'annulée' }[b.statut], ref, ref).run();
}
export async function supprimer(db, qui, ref) {
  const r = await db.prepare("DELETE FROM commandes WHERE ref = ? AND statut = 'annulee'").bind(ref).run();
  if (!r.meta.changes) refuser('Annulez cette commande avant de la supprimer.', 409);
  await noter(db, qui, 'commande supprimée', ref, ref).run();
}

// Stocks des produits physiques : entrées, sorties, lots, réservations et prévisions.
// Le stock est toujours la somme des mouvements (voir migrations/0003) ; les sorties prennent d'abord le lot qui périme le plus tôt.
import { Refus, ligne, montant, nouvelId, noter } from './contenus.js';

const refuser = (m, s) => { throw new Refus(m, s); };
export const RAYONS = { fournitures: ['FOU', 'education'], bio: ['BIO', 'sante'], informatique: ['INF', 'electronique'] };
const JOUR = 864e5, jourDe = (t) => new Date(t).toISOString().slice(0, 10); // heure d'Abidjan = UTC
const entier = (v, nom, min, max) => { const n = Number(v); if (v === '' || v === null || v === undefined || !Number.isInteger(n) || n < min || n > max) refuser(`${nom} : nombre entier de ${min} à ${max} attendu.`); return n; };
const date = (v) => { const s = String(v || ''); if (s && (!/^\d{4}-\d\d-\d\d$/.test(s) || Number.isNaN(Date.parse(s)))) refuser('Date de péremption invalide.'); return s; };

function valider(b) {
  if (!Object.hasOwn(RAYONS, b.rayon)) refuser('Rayon inconnu.');
  const a = { nom: ligne(b.nom, 120, 'Nom'), rayon: b.rayon, famille: ligne(b.famille, 40, 'Famille'), unite: ligne(b.unite, 40, 'Unité'), code_barres: ligne(b.code_barres, 40, 'Code-barres').toUpperCase(), prix: montant(b.prix, 'Prix de vente'),
    seuil: entier(b.seuil ?? 5, 'Stock de sécurité', 0, 100000), delai: entier(b.delai ?? 7, 'Délai du fournisseur', 0, 365), fournisseur: ligne(b.fournisseur, 100, 'Fournisseur'), fournisseur_tel: ligne(b.fournisseur_tel, 30, 'Téléphone du fournisseur').replace(/[^\d+ ().-]/g, ''),
    emplacement: ligne(b.emplacement, 60, 'Emplacement'), element_id: /^[0-9a-f]{24}$/.test(b.element_id) ? b.element_id : '' };
  if (!a.nom) refuser('Le nom du produit est obligatoire.');
  if (a.code_barres && !/^[A-Z0-9 .\-/+$%]+$/.test(a.code_barres)) refuser('Code-barres : chiffres et lettres seulement.');
  return a;
}
const CHAMPS = ['nom', 'rayon', 'famille', 'unite', 'code_barres', 'prix', 'seuil', 'delai', 'fournisseur', 'fournisseur_tel', 'emplacement', 'element_id'];
/** Une contrainte de la base refuse : tout le lot de requêtes est annulé, rien n'est enregistré à moitié. */
async function lot(db, l) {
  try { return await db.batch(l); } catch (e) {
    const m = String(e && e.message); if (/CHECK/i.test(m)) refuser('Le stock a changé entre-temps. Rechargez la page.', 409);
    if (/UNIQUE.*code_barres/i.test(m)) refuser('Ce code-barres est déjà celui d’un autre produit.', 409);
    if (/UNIQUE.*element_id/i.test(m)) refuser('Cette fiche du site est déjà reliée à un autre produit.', 409); throw e;
  }
}
/** Insère des mouvements en une requête ; avec une commande en garde, seulement si celle-ci vient bien de changer d'état. */
const inserer = (db, l, garde) => db.prepare(`INSERT INTO stock_mouvements (le, qui, article, lot, type, qte, motif, ref) SELECT json_extract(value, '$.le'), json_extract(value, '$.qui'), json_extract(value, '$.article'), json_extract(value, '$.lot'), json_extract(value, '$.type'), json_extract(value, '$.qte'), json_extract(value, '$.motif'), json_extract(value, '$.ref') FROM json_each(?)${garde ? ' WHERE EXISTS (SELECT 1 FROM commandes WHERE ref = ? AND version = ? AND modifie_le = ?)' : ''} ORDER BY key`)
  .bind(JSON.stringify(l.map((x) => ({ motif: '', ref: '', lot: '', ...x }))), ...(garde || []));
const nouveauLot = (db, id, article, b, m) => db.prepare('INSERT INTO stock_lots (id, article, numero, peremption, cout, recu_le) VALUES (?, ?, ?, ?, ?, ?)').bind(id, article, ligne(b.numero, 40, 'Numéro de lot'), date(b.peremption), montant(b.cout, 'Prix d’achat'), m);

const lotsDe = async (db, ids) => (await db.prepare("SELECT * FROM stock_lots WHERE article IN (SELECT value FROM json_each(?)) ORDER BY peremption = '', peremption, recu_le, id").bind(JSON.stringify(ids)).all()).results;
const perime = (l, jour) => l.peremption !== '' && l.peremption < jour;
/** Répartit une sortie entre les lots, le plus proche de sa date d'abord. */
function repartir(lots, qte) { const out = []; let r = qte; for (const l of lots) { if (!r) break; const n = Math.min(r, l.restant); if (n > 0) { out.push([l.id, n]); r -= n; } } return r ? null : out; }

// ---------------------------------------------------------------- commandes
/** Produits du stock concernés par une commande : ceux reliés à une fiche du site, puis ceux ajoutés à la main. */
export function lignesDe(c, parFiche, connus) {
  const o = new Map(), plus = (a, n) => { if (a && connus.has(a)) o.set(a, (o.get(a) || 0) + n); };
  for (const x of JSON.parse(c.articles)) if (x.id.startsWith('c:')) plus(parFiche.get(x.id.slice(2)), x.qte);
  for (const x of JSON.parse(c.stock)) plus(x.article, x.qte); return o;
}
const reperes = (articles) => [new Map(articles.filter((a) => a.element_id).map((a) => [a.element_id, a.id])), new Map(articles.map((a) => [a.id, a]))];
function reservations(commandes, articles) { const [f, k] = reperes(articles), r = new Map(); for (const c of commandes) for (const [a, n] of lignesDe(c, f, k)) r.set(a, (r.get(a) || 0) + n); return r; }
const PAYEES = "SELECT ref, articles, stock FROM commandes WHERE statut = 'payee'";

/** Requêtes à joindre au changement d'état : la livraison sort les produits, son annulation les remet dans leurs lots. */
export async function suiteCommande(db, qui, c, statut, garde) {
  const base = { le: garde[2], qui, ref: c.ref };
  if (c.statut === 'livree' && statut !== 'livree') {
    const l = (await db.prepare('SELECT article, lot, sum(qte) AS n FROM stock_mouvements WHERE ref = ? GROUP BY article, lot HAVING sum(qte) < 0').bind(c.ref).all()).results;
    return l.length ? [inserer(db, l.map((x) => ({ ...base, article: x.article, lot: x.lot, type: 'annulation', qte: -x.n, motif: 'Livraison annulée' })), garde)] : [];
  }
  if (statut !== 'livree' || c.statut === 'livree') return [];
  const articles = (await db.prepare('SELECT id, nom, element_id FROM stock_articles').all()).results, [f, k] = reperes(articles), voulu = lignesDe(c, f, k);
  if (!voulu.size) return [];
  const jour = jourDe(Date.now()), lots = (await lotsDe(db, [...voulu.keys()])).filter((l) => !perime(l, jour)), sorties = [];
  for (const [a, n] of voulu) {
    const siens = lots.filter((l) => l.article === a), r = repartir(siens, n);
    if (!r) refuser(`Stock insuffisant pour « ${k.get(a).nom} » : il en faut ${n}, il en reste ${siens.reduce((s, l) => s + l.restant, 0)}. Enregistrez une entrée ou faites un comptage, puis recommencez.`, 409);
    for (const [l, q] of r) sorties.push({ ...base, article: a, lot: l, type: 'vente', qte: -q, motif: 'Commande livrée' });
  }
  return [inserer(db, sorties, garde)];
}
export async function choisirPourCommande(db, qui, ref, b) {
  if (!Array.isArray(b.lignes) || b.lignes.length > 50) refuser('Liste de produits invalide.');
  const l = b.lignes.map((x) => ({ article: String(x && x.article), qte: entier(x && x.qte, 'Quantité', 1, 9999) }));
  const n = (await db.prepare('SELECT count(*) AS n FROM stock_articles WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(l.map((x) => x.article))).first()).n;
  if (new Set(l.map((x) => x.article)).size !== l.length || n !== l.length) refuser('Un produit choisi est en double ou n’existe plus.');
  const r = await db.prepare("UPDATE commandes SET stock = ?, modifie_le = ?, version = version + 1 WHERE ref = ? AND version = ? AND statut IN ('recue', 'payee')").bind(JSON.stringify(l), Date.now(), ref, Number(b.version) || 0).run();
  if (!r.meta.changes) refuser('Cette commande a changé entre-temps, ou elle est déjà livrée. Rechargez la page.', 409);
  await noter(db, qui, 'produits de la commande choisis', ref, ref).run();
}

// ---------------------------------------------------------------- lecture et prévisions
/** Chiffres d'un produit : disponible, rythme de vente, date de rupture, quantité à commander. */
export function chiffrer(a, lots, s, reserve, maintenant) {
  const jour = jourDe(maintenant), bientot = jourDe(maintenant + 90 * JOUR), bons = lots.filter((l) => !perime(l, jour)), somme = (l) => l.reduce((t, x) => t + x.restant, 0);
  const stock = somme(lots), perimes = stock - somme(bons), dispo = stock - perimes - reserve, age = Math.min(90, Math.max(14, Math.ceil((maintenant - (s.debut || maintenant)) / JOUR)));
  const v90 = Math.max(0, s.v90 || 0), parJour = v90 / age, point = Math.ceil(parJour * a.delai + a.seuil), connus = lots.filter((l) => l.cout !== null), dernier = connus.reduce((x, l) => (!x || l.recu_le > x.recu_le ? l : x), null);
  const commander = a.actif && dispo <= point ? Math.max(1, Math.ceil(parJour * (a.delai + 30) + a.seuil - dispo)) : 0; // de quoi tenir 30 jours après la livraison
  return { stock, perimes, reserve, dispo, v30: Math.max(0, s.v30 || 0), v90, jours: parJour > 0 ? Math.max(0, Math.floor(dispo / parJour)) : null, commander, bientot: somme(bons.filter((l) => l.peremption && l.peremption <= bientot)),
    valeur: connus.reduce((t, l) => t + l.restant * l.cout, 0), cout: dernier ? dernier.cout : null, dormant: !!(stock > 0 && !v90 && s.debut && maintenant - s.debut > 90 * JOUR), compte_le: s.compte_le || null };
}
/** Classe A : les produits qui font 80 % des ventes ; B : jusqu'à 95 % ; C : le reste. */
export function classer(l) {
  const v = (a) => a.v90 * (a.prix || 0), total = l.reduce((s, a) => s + v(a), 0); let cumul = 0;
  for (const a of [...l].sort((x, y) => v(y) - v(x))) { a.classe = total && v(a) ? (cumul < total * 0.8 ? 'A' : cumul < total * 0.95 ? 'B' : 'C') : 'C'; cumul += v(a); } return l;
}
export async function lire(db, maintenant = Date.now()) {
  const [a, l, s, p, m] = await db.batch([
    db.prepare('SELECT * FROM stock_articles ORDER BY nom'), db.prepare("SELECT * FROM stock_lots WHERE restant > 0 OR recu_le > ? ORDER BY peremption = '', peremption, recu_le, id").bind(maintenant - 365 * JOUR),
    db.prepare("SELECT article, min(le) AS debut, max(CASE WHEN type = 'inventaire' THEN le END) AS compte_le, -sum(CASE WHEN type IN ('vente', 'annulation', 'retour') AND le > ? THEN qte ELSE 0 END) AS v30, -sum(CASE WHEN type IN ('vente', 'annulation', 'retour') AND le > ? THEN qte ELSE 0 END) AS v90 FROM stock_mouvements GROUP BY article").bind(maintenant - 30 * JOUR, maintenant - 90 * JOUR),
    db.prepare(PAYEES), db.prepare('SELECT id, le, qui, article, lot, type, qte, motif, ref FROM stock_mouvements ORDER BY le DESC, id DESC LIMIT 1000')]);
  const stats = new Map(s.results.map((x) => [x.article, x])), res = reservations(p.results, a.results), lots = new Map();
  for (const x of l.results) lots.set(x.article, [...(lots.get(x.article) || []), x]);
  return { articles: classer(a.results.map((x) => ({ ...x, ...chiffrer(x, lots.get(x.id) || [], stats.get(x.id) || {}, res.get(x.id) || 0, maintenant) }))), lots: l.results.filter((x) => x.restant > 0), mouvements: m.results };
}
/** Site public : un produit relié au stock devient « indisponible » tout seul quand il n'en reste plus. */
export async function appliquer(db, d) {
  if (!d.elements.some((e) => e.type === 'produit')) return d;
  try {
    const [a, p] = await db.batch([db.prepare("SELECT a.id, a.element_id, a.seuil, coalesce((SELECT sum(restant) FROM stock_lots l WHERE l.article = a.id AND (l.peremption = '' OR l.peremption >= ?)), 0) AS n FROM stock_articles a WHERE a.actif = 1 AND a.exemple = 0").bind(jourDe(Date.now())), db.prepare(PAYEES)]);
    const res = reservations(p.results, a.results), f = new Map(a.results.filter((x) => x.element_id).map((x) => [x.element_id, x]));
    for (const e of d.elements) { const x = f.get(e.id); if (!x) continue; const n = x.n - (res.get(x.id) || 0); if (n <= 0) e.dispo = 0; else if (n <= x.seuil) e.reste = n; }
  } catch (e) { console.error('stocks indisponibles', e && e.message); } // le site garde l'état choisi à la main
  return d;
}

// ---------------------------------------------------------------- modifications
const article = async (db, id) => await db.prepare('SELECT * FROM stock_articles WHERE id = ?').bind(String(id)).first() || refuser('Produit introuvable.', 404);
export async function creer(db, qui, b) {
  const a = valider(b), id = nouvelId(), m = Date.now(), debut = `ZS-${RAYONS[a.rayon][0]}-`, qte = b.qte === '' || b.qte === undefined || b.qte === null ? 0 : entier(b.qte, 'Quantité', 0, 100000), l = nouvelId();
  await lot(db, [db.prepare(`INSERT INTO stock_articles (id, code, cree_le, modifie_le, ${CHAMPS.join(', ')}) VALUES (?, (SELECT ? || printf('%04d', coalesce(max(CAST(substr(code, 8) AS INTEGER)), 0) + 1) FROM stock_articles WHERE code LIKE ? || '%' AND CAST(substr(code, 8) AS INTEGER) < 9000), ?, ?, ${CHAMPS.map(() => '?').join(', ')})`).bind(id, debut, debut, m, m, ...CHAMPS.map((x) => a[x])),
    ...(qte ? [nouveauLot(db, l, id, b, m), inserer(db, [{ le: m, qui, article: id, lot: l, type: 'entree', qte, motif: 'Stock de départ' }])] : []), noter(db, qui, 'produit ajouté au stock', id, a.nom)]);
  return { id };
}
export async function modifier(db, qui, id, b) {
  const a = valider(b), [r] = await lot(db, [db.prepare(`UPDATE stock_articles SET ${CHAMPS.map((x) => x + ' = ?').join(', ')}, exemple = 0, modifie_le = ?, version = version + 1 WHERE id = ? AND version = ?`).bind(...CHAMPS.map((x) => a[x]), Date.now(), id, Number(b.version) || 0)]);
  if (!r.meta.changes) refuser('Ce produit a changé entre-temps. Rechargez la page.', 409);
  await noter(db, qui, 'produit du stock modifié', id, a.nom).run();
}
export async function activer(db, qui, id, actif) {
  const a = await article(db, id); if (!actif && (await lotsDe(db, [id])).some((l) => l.restant)) refuser('Il reste du stock : sortez-le ou faites un comptage à zéro avant d’archiver.', 409);
  await db.prepare('UPDATE stock_articles SET actif = ?, version = version + 1 WHERE id = ?').bind(actif ? 1 : 0, id).run(); await noter(db, qui, actif ? 'produit du stock restauré' : 'produit du stock archivé', id, a.nom).run();
}
export async function bouger(db, qui, id, b) {
  const a = await article(db, id), m = Date.now(), jour = jourDe(m), motif = ligne(b.motif, 200, 'Motif'), t = b.type, base = { le: m, qui, article: id, type: t, motif };
  if (!a.actif) refuser('Ce produit est archivé.', 409);
  const lots = await lotsDe(db, [id]), choisi = b.lot ? lots.find((l) => l.id === b.lot) || refuser('Lot introuvable.', 404) : null, total = lots.reduce((s, l) => s + l.restant, 0);
  let req, dit;
  const sortir = (l, q) => { const r = repartir(l, q); if (!r) refuser(`Stock insuffisant : il en reste ${l.reduce((s, x) => s + x.restant, 0)}.`, 409); return [inserer(db, r.map(([x, n]) => ({ ...base, lot: x, qte: -n })))]; };
  const ajouter = (q, l) => { const x = l ? l.id : nouvelId(); return [...(l ? [] : [nouveauLot(db, x, id, b, m)]), inserer(db, [{ ...base, lot: x, qte: q }])]; };
  const recent = lots.filter((l) => !perime(l, jour)).reduce((x, l) => (!x || l.recu_le > x.recu_le ? l : x), null);
  if (t === 'inventaire') {
    const compte = entier(b.qte, 'Quantité comptée', 0, 100000), e = compte - total; dit = `compté ${compte}, écart ${e > 0 ? '+' : ''}${e}`;
    if (e && !motif) refuser(`Écart de ${e > 0 ? '+' : ''}${e} : indiquez la raison.`);
    req = !e ? [inserer(db, [{ ...base, qte: 0 }])] : e < 0 ? sortir(lots, -e) : ajouter(e, recent);
  } else {
    const q = entier(b.qte, 'Quantité', 1, 100000); dit = `${q}`;
    if (t === 'entree') { if (b.peremption && date(b.peremption) < jour) refuser('Cette date de péremption est déjà passée.'); req = ajouter(q, null); }
    else if (t === 'retour') req = ajouter(q, choisi || recent);
    else if (t === 'perte') { if (!motif) refuser('Indiquez la raison de la perte.'); req = sortir(choisi ? [choisi] : lots, q); }
    else if (t === 'vente') {
      const bons = lots.filter((l) => !perime(l, jour)), n = bons.reduce((s, l) => s + l.restant, 0), [arts, pay] = await db.batch([db.prepare('SELECT id, element_id FROM stock_articles'), db.prepare(PAYEES)]), r = reservations(pay.results, arts.results).get(id) || 0;
      if (q > n - r) refuser(`Vente impossible : ${Math.max(0, n - r)} disponible(s)${r ? `, ${r} réservé(s) pour des commandes payées` : ''}.`, 409);
      req = sortir(bons, q);
    } else refuser('Mouvement inconnu.');
  }
  await lot(db, [...req, noter(db, qui, 'stock : ' + { entree: 'entrée', vente: 'vente', perte: 'perte', retour: 'retour', inventaire: 'comptage' }[t], id, `${a.nom}, ${dit}`)]);
}
/** Prépare la fiche du site, en brouillon : il reste à ajouter une photo et à publier. */
export async function mettreEnVitrine(db, qui, id) {
  const a = await article(db, id), e = nouvelId(), m = Date.now(), s = RAYONS[a.rayon][1];
  if (a.exemple) refuser('Ce produit est un exemple : modifiez-le d’abord avec vos vraies informations.', 409);
  if (a.element_id) refuser('Ce produit a déjà une fiche sur le site.', 409);
  const [r] = await lot(db, [db.prepare("UPDATE stock_articles SET element_id = ?, version = version + 1, modifie_le = ? WHERE id = ? AND element_id = ''").bind(e, m, id),
    db.prepare("INSERT INTO elements (id, section, type, statut, famille, titre_fr, prix, unite_fr, cree_le, modifie_le) SELECT ?, ?, 'produit', 'brouillon', ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM stock_articles WHERE element_id = ?)").bind(e, s, a.famille, a.nom, a.prix, a.unite, m, m, e), noter(db, qui, 'fiche du site préparée', e, a.nom)]);
  if (!r.meta.changes) refuser('Ce produit a changé entre-temps. Rechargez la page.', 409); return { id: e, section: s };
}

// ---------------------------------------------------------------- exemples (noms et prix fictifs)
// rayon, nom, famille, unité, prix, coût, seuil, délai, fournisseur, emplacement, reçu, ventes [il y a n jours, quantité], péremption (dans n jours)
const EXEMPLES = [
  ['fournitures', 'Cahier Savane 200 pages', 'Cahiers et papier', 'l’unité', 800, 520, 40, 7, 'Papeterie Exemple', 'Étagère A1', 300, [[62, 40], [41, 55], [25, 60], [12, 65], [4, 50]]],
  ['fournitures', 'Stylo Akwaba bleu', 'Écriture', 'la boîte de 50', 5000, 3400, 6, 7, 'Papeterie Exemple', 'Étagère A2', 40, [[50, 5], [33, 6], [18, 7], [6, 4]]],
  ['fournitures', 'Ramette Baobab A4', 'Cahiers et papier', 'la ramette de 500', 3500, 2700, 15, 5, 'Papeterie Exemple', 'Étagère B1', 90, [[55, 15], [30, 20], [10, 18]]],
  ['fournitures', 'Calculatrice Kora scientifique', 'Calculatrices', 'l’unité', 7500, 5200, 5, 14, 'Fournisseur Fictif', 'Armoire C', 20, [[44, 3], [21, 4], [8, 2]]],
  ['bio', 'Moringa Soleil en poudre', 'Compléments alimentaires', 'le sachet de 200 g', 4000, 2300, 10, 10, 'Coopérative Modèle', 'Réserve 1', 60, [[48, 10], [27, 14], [9, 12]], 210],
  ['bio', 'Miel des Collines', 'Alimentation bio', 'le pot de 500 g', 4500, 3000, 8, 10, 'Coopérative Modèle', 'Réserve 1', 30, [[40, 4], [16, 5]], 420],
  ['bio', 'Tisane Kinkéliba Zen', 'Bien-être et soins', 'la boîte de 25 sachets', 2500, 1400, 8, 10, 'Coopérative Modèle', 'Réserve 2', 40, [[52, 6], [20, 8]], 45],
  ['bio', 'Beurre de karité Perle', 'Bien-être et soins', 'le pot de 250 ml', 3000, 1700, 6, 10, 'Coopérative Modèle', 'Réserve 2', 25, [[35, 5]], 300],
  ['informatique', 'Clé USB Lagune 64 Go', 'Stockage', 'l’unité', 6000, 3900, 10, 21, 'Import Démo', 'Vitrine', 50, [[60, 8], [38, 12], [19, 11], [5, 9]]],
  ['informatique', 'Souris sans fil Gazelle', 'Accessoires informatiques', 'l’unité', 5500, 3500, 6, 21, 'Import Démo', 'Vitrine', 25, [[45, 4], [22, 5], [7, 3]]],
  ['informatique', 'Chargeur rapide Éclair 25 W', 'Charge et énergie', 'l’unité', 8000, 5300, 6, 21, 'Import Démo', 'Armoire D', 30, [[42, 6], [24, 7], [11, 8], [3, 5]]],
  ['informatique', 'Routeur Harmattan 4G', 'Réseau', 'l’unité', 35000, 27000, 2, 30, 'Import Démo', 'Armoire D', 6, []],
];
export async function chargerExemples(db, qui) {
  if (await db.prepare('SELECT 1 FROM stock_articles WHERE exemple = 1').first()) refuser('Les exemples sont déjà là.', 409);
  const m = Date.now(), base = (await db.prepare("SELECT rayon, max(CAST(substr(code, 8) AS INTEGER)) AS n FROM stock_articles GROUP BY substr(code, 1, 7)").all()).results, rang = {}, a = [], l = [], v = [];
  for (const x of base) rang[x.rayon] = Math.max(rang[x.rayon] || 9000, x.n);
  for (const [rayon, nom, famille, unite, prix, cout, seuil, delai, fournisseur, emplacement, recu, ventes, dans] of EXEMPLES) {
    const id = nouvelId(), lo = nouvelId(), t = m - 95 * JOUR; rang[rayon] = (rang[rayon] || 9000) + 1; // série 9000 : jamais confondue avec un vrai code
    a.push([id, `ZS-${RAYONS[rayon][0]}-${rang[rayon]}`, nom, rayon, famille, unite, prix, seuil, delai, fournisseur, emplacement, m]);
    l.push([lo, id, 'EXEMPLE', dans ? jourDe(m + dans * JOUR) : '', cout, t]); const y = { qui: 'exemple', article: id, lot: lo };
    v.push({ ...y, le: t, type: 'entree', qte: recu, motif: 'Exemple' }, ...ventes.map(([j, q]) => ({ ...y, le: m - j * JOUR, type: 'vente', qte: -q, motif: 'Exemple' })));
  }
  const col = (n) => Array.from({ length: n }, (_, i) => `json_extract(value, '$[${i}]')`).join(', ');
  await lot(db, [db.prepare(`INSERT INTO stock_articles (id, code, nom, rayon, famille, unite, prix, seuil, delai, fournisseur, emplacement, cree_le, modifie_le, exemple) SELECT ${col(12)}, json_extract(value, '$[11]'), 1 FROM json_each(?)`).bind(JSON.stringify(a)),
    db.prepare(`INSERT INTO stock_lots (id, article, numero, peremption, cout, recu_le) SELECT ${col(6)} FROM json_each(?)`).bind(JSON.stringify(l)), inserer(db, v), noter(db, qui, 'exemples de stock ajoutés')]);
}
export async function retirerExemples(db, qui) {
  const ex = '(SELECT id FROM stock_articles WHERE exemple = 1)';
  await lot(db, [db.prepare(`DELETE FROM stock_mouvements WHERE article IN ${ex}`), db.prepare(`DELETE FROM stock_lots WHERE article IN ${ex}`), db.prepare('DELETE FROM stock_articles WHERE exemple = 1'), noter(db, qui, 'exemples de stock retirés')]);
}

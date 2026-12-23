// Contenus du site : validation, lecture publique, modifications de l'administrateur.
export const SECTIONS = ['education', 'electronique', 'sante'];
export const TYPES = ['produit', 'annonce', 'astuce', 'video', 'photo'];
export const STATUTS = ['brouillon', 'publie', 'archive'];
const MO = 1048576;
export const TAILLE_MAX = { image: 6 * MO, video: 95 * MO };

export class Refus extends Error { constructor(message, statut = 400) { super(message); this.statut = statut; } }
const refuser = (m, s) => { throw new Refus(m, s); };
export const nouvelId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, '0')).join('');
export const texte = (v, max, nom) => { const s = String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim(); if (s.length > max) refuser(`${nom} : ${max} caractères au plus.`); return s; };
export const ligne = (v, max, nom) => texte(v, max, nom).replace(/\s+/g, ' ');
export const montant = (v, nom) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); if (!Number.isInteger(n) || n < 0 || n > 1e9) refuser(`${nom} : nombre entier attendu, en FCFA.`); return n; };
const date = (v, nom) => { const s = String(v || ''); if (s && (!/^\d{4}-\d\d-\d\d$/.test(s) || Number.isNaN(Date.parse(s)))) refuser(`${nom} : date invalide.`); return s; };
function lienSur(v) {
  const s = String(v || '').trim(); if (!s) return '';
  if (/^\/(?![/\\])[^\s\\]*$/.test(s) && s.length <= 300) return s;
  try { const u = new URL(s); if (u.protocol === 'https:' && !u.username && s.length <= 300) return u.href; } catch { /* adresse illisible */ }
  return refuser('Lien : adresse en https:// ou page du site commençant par / attendue.');
}
export function idYoutube(v) {
  const s = String(v || '').trim(); if (!s) return '';
  const m = /^(?:https?:\/\/)?(?:(?:www\.|m\.)?youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(s) || /^([\w-]{11})$/.exec(s);
  return m ? m[1] : refuser('Vidéo YouTube : adresse non reconnue.');
}

export function valider(b) {
  if (!SECTIONS.includes(b.section)) refuser('Section inconnue.');
  if (!TYPES.includes(b.type)) refuser('Type de contenu inconnu.');
  const medias = Array.isArray(b.medias) ? [...new Set(b.medias.map(String))] : [];
  if (medias.length > 12 || medias.some((m) => !/^[0-9a-f]{24}$/.test(m))) refuser('Médias : 12 au plus par contenu.');
  const e = {
    section: b.section, type: b.type, vedette: b.vedette ? 1 : 0, famille: ligne(b.famille, 40, 'Famille'),
    titre_fr: ligne(b.titre_fr, 120, 'Titre'), titre_en: ligne(b.titre_en, 120, 'Titre anglais'), texte_fr: texte(b.texte_fr, 4000, 'Texte'), texte_en: texte(b.texte_en, 4000, 'Texte anglais'),
    prix: b.type === 'produit' ? montant(b.prix, 'Prix') : null, prix_promo: b.type === 'produit' ? montant(b.prix_promo, 'Prix promotionnel') : null,
    unite_fr: ligne(b.unite_fr, 40, 'Unité'), unite_en: ligne(b.unite_en, 40, 'Unité anglaise'), dispo: b.dispo === false || b.dispo === 0 ? 0 : 1,
    medias: JSON.stringify(medias), lien: lienSur(b.lien), youtube: idYoutube(b.youtube), debut: date(b.debut, 'Début'), fin: date(b.fin, 'Fin'),
  };
  if (!e.titre_fr) refuser('Le titre est obligatoire.');
  if (e.prix_promo !== null && !(e.prix > e.prix_promo)) refuser('Le prix promotionnel doit être inférieur au prix normal.');
  if (e.debut && e.fin && e.fin < e.debut) refuser('La date de fin précède la date de début.');
  return e;
}
const CHAMPS = ['section', 'type', 'vedette', 'famille', 'titre_fr', 'titre_en', 'texte_fr', 'texte_en', 'prix', 'prix_promo', 'unite_fr', 'unite_en', 'dispo', 'medias', 'lien', 'youtube', 'debut', 'fin'];
const versElement = (l) => ({ ...l, medias: JSON.parse(l.medias) });
const versMedia = (l) => ({ ...l, tailles: JSON.parse(l.tailles) });
const tous = async (q) => (await q.all()).results;

/** Ce que voit le public : publié et dans ses dates (heure d'Abidjan = UTC). */
export async function lirePublic(db, section, maintenant = Date.now()) {
  const jour = new Date(maintenant).toISOString().slice(0, 10), filtre = section ? ' AND section = ?' : '', arg = section ? [section] : [];
  const [e, m, c, r] = await db.batch([
    db.prepare(`SELECT * FROM elements WHERE statut = 'publie'${filtre} AND (debut = '' OR debut <= ?) AND (fin = '' OR fin >= ?) ORDER BY vedette DESC, ordre, cree_le DESC LIMIT 400`).bind(...arg, jour, jour),
    db.prepare('SELECT * FROM medias WHERE pret = 1'),
    db.prepare(`SELECT id, section, nom, texte, reponse, cree_le FROM commentaires WHERE statut = 'publie'${filtre} ORDER BY cree_le DESC LIMIT 60`).bind(...arg),
    db.prepare("SELECT cle, valeur FROM reglages WHERE cle LIKE 'section:%'"),
  ]);
  const medias = new Map(m.results.map((x) => [x.id, versMedia(x)]));
  return { elements: e.results.map(versElement).map((x) => ({ ...x, medias: x.medias.map((i) => medias.get(i)).filter(Boolean) })), commentaires: c.results, medias,
    reglages: Object.fromEntries(r.results.map((x) => [x.cle.slice(8), JSON.parse(x.valeur)])) };
}

export async function lireAdmin(db) {
  const [e, m, c, r, j] = await db.batch([
    db.prepare('SELECT * FROM elements ORDER BY section, vedette DESC, ordre, cree_le DESC'), db.prepare('SELECT * FROM medias WHERE pret = 1 ORDER BY cree_le DESC'),
    db.prepare('SELECT id, section, nom, texte, langue, statut, reponse, repondu_le, cree_le FROM commentaires ORDER BY cree_le DESC LIMIT 500'),
    db.prepare("SELECT cle, valeur FROM reglages WHERE cle LIKE 'section:%'"), db.prepare('SELECT le, qui, action, cible, detail FROM journal ORDER BY id DESC LIMIT 100'),
  ]);
  return { elements: e.results.map(versElement), medias: m.results.map(versMedia), commentaires: c.results, journal: j.results,
    reglages: Object.fromEntries(r.results.map((x) => [x.cle.slice(8), JSON.parse(x.valeur)])) };
}

export const noter = (db, qui, action, cible = '', detail = '') => db.prepare('INSERT INTO journal (le, qui, action, cible, detail) VALUES (?, ?, ?, ?, ?)').bind(Date.now(), qui, action, cible, String(detail).slice(0, 200));

async function mediasConnus(db, json) {
  const ids = JSON.parse(json); if (!ids.length) return;
  const n = await db.prepare(`SELECT count(*) AS n FROM medias WHERE pret = 1 AND id IN (${ids.map(() => '?').join(',')})`).bind(...ids).first();
  if (n.n !== ids.length) refuser('Un média choisi n’existe plus. Rechargez la page.', 409);
}

export async function creerElement(db, qui, b) {
  const e = valider(b), id = nouvelId(), t = Date.now(); await mediasConnus(db, e.medias);
  const statut = b.statut === 'publie' ? 'publie' : 'brouillon';
  await db.batch([
    db.prepare(`INSERT INTO elements (id, statut, ordre, cree_le, modifie_le, ${CHAMPS.join(', ')}) VALUES (?, ?, (SELECT coalesce(min(ordre), 1) - 1 FROM elements WHERE section = ?), ?, ?, ${CHAMPS.map(() => '?').join(', ')})`)
      .bind(id, statut, e.section, t, t, ...CHAMPS.map((c) => e[c])),
    noter(db, qui, statut === 'publie' ? 'publié' : 'créé', id, e.titre_fr)]);
  return { id };
}
export async function modifierElement(db, qui, id, b) {
  const e = valider(b); await mediasConnus(db, e.medias);
  const statut = STATUTS.includes(b.statut) ? b.statut : null;
  const r = await db.prepare(`UPDATE elements SET ${CHAMPS.map((c) => c + ' = ?').join(', ')}, statut = coalesce(?, statut), modifie_le = ?, version = version + 1 WHERE id = ? AND version = ?`)
    .bind(...CHAMPS.map((c) => e[c]), statut, Date.now(), id, Number(b.version) || 0).run();
  if (!r.meta.changes) refuser('Ce contenu a été modifié ou supprimé entre-temps. Rechargez la page.', 409);
  await noter(db, qui, 'modifié', id, e.titre_fr).run();
}
export async function changerStatut(db, qui, id, statut) {
  if (!STATUTS.includes(statut)) refuser('Statut inconnu.');
  const r = await db.prepare('UPDATE elements SET statut = ?, modifie_le = ?, version = version + 1 WHERE id = ?').bind(statut, Date.now(), id).run();
  if (!r.meta.changes) refuser('Contenu introuvable.', 404);
  await noter(db, qui, { publie: 'publié', brouillon: 'retiré du site', archive: 'archivé' }[statut], id).run();
}
export async function supprimerElement(db, qui, id) {
  const e = await db.prepare('SELECT titre_fr FROM elements WHERE id = ?').bind(id).first(); if (!e) refuser('Contenu introuvable.', 404);
  const r = await db.prepare("DELETE FROM elements WHERE id = ? AND statut = 'archive'").bind(id).run();
  if (!r.meta.changes) refuser('Archivez ce contenu avant de le supprimer.', 409);
  await noter(db, qui, 'supprimé définitivement', id, e.titre_fr).run();
}
export async function ordonner(db, qui, ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 400) refuser('Ordre invalide.');
  // une seule requête : le rang vient de la position dans la liste
  await db.prepare('UPDATE elements SET ordre = (SELECT key FROM json_each(?1) WHERE value = elements.id) WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(ids.map(String))).run();
  await noter(db, qui, 'ordre modifié').run();
}
export async function reglerSection(db, qui, section, b) {
  if (!SECTIONS.includes(section)) refuser('Section inconnue.');
  const v = { titre_fr: ligne(b.titre_fr, 40, 'Titre'), titre_en: ligne(b.titre_en, 40, 'Titre anglais'), accroche_fr: ligne(b.accroche_fr, 160, 'Accroche'), accroche_en: ligne(b.accroche_en, 160, 'Accroche anglaise'), media: String(b.media || '') };
  if (v.media) await mediasConnus(db, JSON.stringify([v.media]));
  await db.batch([db.prepare('INSERT INTO reglages (cle, valeur, modifie_le) VALUES (?, ?, ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur, modifie_le = excluded.modifie_le')
    .bind('section:' + section, JSON.stringify(v), Date.now()), noter(db, qui, 'panneau d’accueil modifié', section)]);
}

// ---------------------------------------------------------------- médias
const FICHIER = /^(480|960|1600)\.(webp|jpg)$|^video\.(mp4|webm)$/;
export const TYPE_FICHIER = { webp: 'image/webp', jpg: 'image/jpeg', mp4: 'video/mp4', webm: 'video/webm' };
const cleR2 = (id, f) => `m/${id}/${f}`;
/** Le contenu réel doit correspondre à l'extension (premiers octets). */
export function signatureOk(o, ext) {
  const t = (a, b) => String.fromCharCode(...o.slice(a, b));
  if (ext === 'webp') return t(0, 4) === 'RIFF' && t(8, 12) === 'WEBP';
  if (ext === 'jpg') return o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff;
  if (ext === 'mp4') return t(4, 8) === 'ftyp';
  return ext === 'webm' && o[0] === 0x1a && o[1] === 0x45 && o[2] === 0xdf && o[3] === 0xa3;
}
export async function creerMedia(db, b) {
  if (!['image', 'video'].includes(b.genre)) refuser('Type de fichier non pris en charge.');
  const id = nouvelId(), dim = (v) => { const n = Math.round(Number(v)); return n > 0 && n < 20000 ? n : 0; };
  if (!dim(b.largeur) || !dim(b.hauteur)) refuser('Dimensions du média illisibles.');
  const nom = ligne(b.nom, 200, 'Nom du fichier').slice(0, 120) || 'média';
  await db.prepare('INSERT INTO medias (id, genre, nom, ext, largeur, hauteur, alt_fr, alt_en, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, b.genre, nom, '', dim(b.largeur), dim(b.hauteur), ligne(b.alt_fr, 200, 'Description'), ligne(b.alt_en, 200, 'Description anglaise'), Date.now()).run();
  return { id };
}
export async function deposer(db, r2, id, fichier, request) {
  const m = await db.prepare('SELECT genre, pret FROM medias WHERE id = ?').bind(id).first();
  if (!m || m.pret || !FICHIER.test(fichier)) refuser('Dépôt impossible.', 404);
  const ext = fichier.split('.')[1], genre = fichier.startsWith('video') ? 'video' : 'image';
  if (genre === 'video' && m.genre !== 'video') refuser('Dépôt impossible.');
  const n = Number(request.headers.get('content-length'));
  if (!(n > 0)) refuser('Taille du fichier inconnue.', 411);
  if (n > TAILLE_MAX[genre]) refuser(`Fichier trop lourd : ${TAILLE_MAX[genre] / MO} Mo au plus.`, 413);
  const cle = cleR2(id, fichier);
  await r2.put(cle, request.body, { httpMetadata: { contentType: TYPE_FICHIER[ext] } });
  const debut = await r2.get(cle, { range: { offset: 0, length: Math.min(16, n) } });
  if (!debut || !signatureOk(new Uint8Array(await debut.arrayBuffer()), ext)) { await r2.delete(cle); refuser('Le contenu du fichier ne correspond pas à son type.'); }
}
export async function finirMedia(db, r2, qui, id) {
  const m = await db.prepare('SELECT * FROM medias WHERE id = ? AND pret = 0').bind(id).first(); if (!m) refuser('Média introuvable.', 404);
  const objets = (await r2.list({ prefix: cleR2(id, '') })).objects, noms = objets.map((o) => o.key.split('/')[2]);
  const images = noms.filter((x) => /^\d/.test(x)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10)), video = noms.find((x) => x.startsWith('video'));
  if (m.genre === 'video' ? !video : !images.length) refuser('Le fichier n’est pas arrivé en entier. Recommencez.', 409);
  // ext : extension des images (affiche comprise) puis, pour une vidéo, celle de la vidéo
  const ext = [images.length ? images[0].split('.')[1] : '', video ? video.split('.')[1] : ''].join('+');
  await db.batch([db.prepare('UPDATE medias SET pret = 1, ext = ?, tailles = ?, octets = ? WHERE id = ?').bind(ext, JSON.stringify(images.map((x) => parseInt(x, 10))), objets.reduce((s, o) => s + o.size, 0), id), noter(db, qui, 'média ajouté', id, m.nom)]);
}
export async function decrireMedia(db, qui, id, b) {
  const r = await db.prepare('UPDATE medias SET alt_fr = ?, alt_en = ?, archive = ? WHERE id = ?').bind(ligne(b.alt_fr, 200, 'Description'), ligne(b.alt_en, 200, 'Description anglaise'), b.archive ? 1 : 0, id).run();
  if (!r.meta.changes) refuser('Média introuvable.', 404);
  await noter(db, qui, b.archive ? 'média archivé' : 'média modifié', id).run();
}
export async function supprimerMedia(db, r2, qui, id) {
  const m = await db.prepare('SELECT nom FROM medias WHERE id = ?').bind(id).first(); if (!m) refuser('Média introuvable.', 404);
  const u = await db.prepare("SELECT titre_fr FROM elements WHERE instr(medias, ?) > 0 UNION SELECT cle FROM reglages WHERE instr(valeur, ?) > 0 LIMIT 3").bind(id, id).all();
  if (u.results.length) refuser(`Ce média est encore utilisé : ${u.results.map((x) => x.titre_fr).join(', ')}. Retirez-le d’abord.`, 409);
  const cles = (await r2.list({ prefix: cleR2(id, '') })).objects.map((o) => o.key);
  await db.prepare('DELETE FROM medias WHERE id = ?').bind(id).run();
  if (cles.length) await r2.delete(cles);
  await noter(db, qui, 'média supprimé', id, m.nom).run();
}

/** Fichier public, avec lecture par morceaux (indispensable aux vidéos sur iPhone). */
export async function servirMedia(r2, chemin, request) {
  const m = /^\/medias\/([0-9a-f]{24})\/([\w.]+)$/.exec(chemin);
  if (!m || !FICHIER.test(m[2])) return new Response('Introuvable', { status: 404 });
  const cle = cleR2(m[1], m[2]), tete = await r2.head(cle); if (!tete) return new Response('Introuvable', { status: 404 });
  const h = { 'Content-Type': TYPE_FICHIER[m[2].split('.')[1]], 'Cache-Control': 'public, max-age=31536000, immutable', 'Accept-Ranges': 'bytes', ETag: tete.httpEtag, 'Content-Security-Policy': "default-src 'none'" };
  if (request.headers.get('if-none-match') === tete.httpEtag) return new Response(null, { status: 304, headers: h });
  const n = tete.size, r = /^bytes=(\d*)-(\d*)$/.exec((request.headers.get('range') || '').trim());
  let a = 0, b = n - 1, statut = 200;
  if (r && (r[1] || r[2])) {
    a = r[1] ? Number(r[1]) : Math.max(0, n - Number(r[2])); b = r[1] && r[2] ? Math.min(Number(r[2]), n - 1) : n - 1; statut = 206;
    if (a > b) return new Response(null, { status: 416, headers: { ...h, 'Content-Range': `bytes */${n}` } });
    h['Content-Range'] = `bytes ${a}-${b}/${n}`;
  }
  h['Content-Length'] = String(b - a + 1);
  if (request.method === 'HEAD') return new Response(null, { status: statut, headers: h });
  const o = await r2.get(cle, { range: { offset: a, length: b - a + 1 } });
  return o ? new Response(o.body, { status: statut, headers: h }) : new Response('Introuvable', { status: 404 });
}

/** Empreinte salée de l'adresse IP : limite les envois en série sans garder l'adresse. */
export async function empreinteDe(db, ip) {
  await db.prepare("INSERT OR IGNORE INTO reglages (cle, valeur, modifie_le) VALUES ('sel', ?, ?)").bind(nouvelId() + nouvelId(), Date.now()).run();
  const sel = (await db.prepare("SELECT valeur FROM reglages WHERE cle = 'sel'").first()).valeur;
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sel + '|' + ip)));
  return Array.from(h.slice(0, 16), (x) => x.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------- commentaires
export async function commenter(db, b, ip) {
  if (b.site) return; // champ piège, invisible pour les visiteurs : rempli par les robots
  if (!SECTIONS.includes(b.section)) refuser('Section inconnue.');
  const nom = ligne(b.nom, 60, 'Nom'), t = texte(b.texte, 1000, 'Commentaire');
  if (!nom || t.length < 3) refuser('Indiquez votre nom et votre commentaire.');
  const m = Date.now(), empreinte = await empreinteDe(db, ip);
  await db.prepare('UPDATE commentaires SET empreinte = NULL WHERE empreinte IS NOT NULL AND cree_le < ?').bind(m - 2 * 864e5).run();
  const n = await db.prepare("SELECT count(CASE WHEN empreinte = ?1 THEN 1 END) AS moi, count(*) AS tous FROM commentaires WHERE cree_le > ?2 AND (empreinte = ?1 OR statut = 'attente')").bind(empreinte, m - 864e5).first();
  if (n.moi >= 5 || n.tous >= 300) refuser('Trop de commentaires envoyés. Réessayez demain ou écrivez-nous sur WhatsApp.', 429);
  await db.prepare('INSERT INTO commentaires (id, section, nom, texte, langue, cree_le, empreinte) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(nouvelId(), b.section, nom, t, b.langue === 'en' ? 'en' : 'fr', m, empreinte).run();
}
export async function traiterCommentaire(db, qui, id, b) {
  if (!['attente', 'publie', 'archive'].includes(b.statut)) refuser('Statut inconnu.');
  const rep = texte(b.reponse, 1000, 'Réponse');
  const r = await db.prepare("UPDATE commentaires SET statut = ?1, repondu_le = CASE WHEN ?2 = '' THEN NULL WHEN reponse = ?2 THEN repondu_le ELSE ?3 END, reponse = ?2 WHERE id = ?4").bind(b.statut, rep, Date.now(), id).run();
  if (!r.meta.changes) refuser('Commentaire introuvable.', 404);
  await noter(db, qui, 'commentaire : ' + { attente: 'en attente', publie: 'publié', archive: 'archivé' }[b.statut], id).run();
}
export async function supprimerCommentaire(db, qui, id) {
  const r = await db.prepare("DELETE FROM commentaires WHERE id = ? AND statut = 'archive'").bind(id).run();
  if (!r.meta.changes) refuser('Archivez ce commentaire avant de le supprimer.', 409);
  await noter(db, qui, 'commentaire supprimé', id).run();
}

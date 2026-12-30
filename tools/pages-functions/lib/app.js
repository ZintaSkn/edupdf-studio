// Aiguillage : fichiers déposés, commentaires, espace admin, insertion des contenus dans les pages.
import { administrateur } from './acces.js';
import * as C from './contenus.js';
import * as K from './commandes.js';
import * as S from './stocks.js';
import * as B from './entreprise.js';
import * as R from './rendu.js';
import { ENTETES, CSP } from './entetes.js';
import { PAGE as ADMIN_PAGE, CSS as ADMIN_CSS, JS as ADMIN_JS } from './admin-fichiers.js';

const CSP_ADMIN = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const proteger = (r, csp = CSP) => { const n = new Response(r.body, r); for (const [k, v] of Object.entries(ENTETES)) n.headers.set(k, v); if (!n.headers.has('Content-Security-Policy') || csp !== CSP) n.headers.set('Content-Security-Policy', csp); return n; };
async function corps(request, max = 40000) {
  if (!/^application\/json/.test(request.headers.get('content-type') || '')) throw new C.Refus('Format inattendu.', 415);
  if (Number(request.headers.get('content-length')) > max) throw new C.Refus('Demande trop longue.', 413);
  const t = await request.text(); if (t.length > max) throw new C.Refus('Demande trop longue.', 413);
  try { const o = JSON.parse(t); if (o && typeof o === 'object') return o; } catch { /* illisible */ }
  throw new C.Refus('Demande illisible.');
}
const memeSite = (request, url) => request.headers.get('origin') === url.origin;

/** Coffre des licences : service séparé, sans adresse publique. Absent ou en panne, l'admin reste utilisable (null). */
async function coffre(env, request, op, c = {}) {
  if (!env.COFFRE) throw new C.Refus('La création en ligne n’est pas activée.', 503);
  const r = await env.COFFRE.fetch('https://coffre/' + op, { method: 'POST', body: JSON.stringify(c), headers: { 'Cf-Access-Jwt-Assertion': request.headers.get('Cf-Access-Jwt-Assertion') || '' } }), o = await r.json();
  if (!r.ok) throw new C.Refus(o.erreur || 'Le coffre ne répond pas.', r.status); return o;
}
const etatCoffre = (env, request) => coffre(env, request, 'etat').catch(() => null);

async function apiAdmin(request, env, url, qui) {
  const m = request.method, p = url.pathname.slice('/api/admin/'.length).split('/'), db = env.DB;
  if (m === 'GET' && p[0] === 'etat') { const [contenus, commandes, stocks, entreprise, cof] = await Promise.all([C.lireAdmin(db), K.lire(db).all(), S.lire(db), B.lire(db), etatCoffre(env, request)]); return json({ qui, ...contenus, stocks, entreprise, commandes: commandes.results.map(K.versCommande), coffre: cof }); }
  if (m === 'GET') return json({ erreur: 'Adresse inconnue.' }, 404);
  // modifications : seulement depuis la page admin du site (protection contre les pages tierces)
  if (!memeSite(request, url) || request.headers.get('x-zinta') !== '1') return json({ erreur: 'Demande refusée.' }, 403);
  const ok = json({ ok: true });
  if (p[0] === 'elements') {
    if (m === 'POST' && !p[1]) return json(await C.creerElement(db, qui, await corps(request)));
    if (m === 'POST' && p[1] === 'ordre') { await C.ordonner(db, qui, (await corps(request)).ids); return ok; }
    if (m === 'PUT') { await C.modifierElement(db, qui, p[1], await corps(request)); return ok; }
    if (m === 'POST' && p[2] === 'statut') { await C.changerStatut(db, qui, p[1], (await corps(request)).statut); return ok; }
    if (m === 'DELETE') { await C.supprimerElement(db, qui, p[1]); return ok; }
  }
  if (p[0] === 'reglages' && m === 'PUT') { await C.reglerSection(db, qui, p[1], await corps(request)); return ok; }
  if (p[0] === 'commentaires' && m === 'PUT') { await C.traiterCommentaire(db, qui, p[1], await corps(request)); return ok; }
  if (p[0] === 'commentaires' && m === 'DELETE') { await C.supprimerCommentaire(db, qui, p[1]); return ok; }
  if (p[0] === 'entreprise' && m === 'PUT') { await B.regler(db, qui, await corps(request)); return ok; }
  if (p[0] === 'stocks') {
    if (p[1] === 'exemples' && m === 'POST') { await S.chargerExemples(db, qui); return ok; }
    if (p[1] === 'exemples' && m === 'DELETE') { await S.retirerExemples(db, qui); return ok; }
    if (m === 'POST' && !p[1]) return json(await S.creer(db, qui, await corps(request)));
    if (m === 'PUT' && p[1]) { await S.modifier(db, qui, p[1], await corps(request)); return ok; }
    if (m === 'POST' && p[2] === 'mouvement') { await S.bouger(db, qui, p[1], await corps(request)); return ok; }
    if (m === 'POST' && p[2] === 'vitrine') return json(await S.mettreEnVitrine(db, qui, p[1]));
    if (m === 'POST' && p[2] === 'actif') { await S.activer(db, qui, p[1], (await corps(request)).actif); return ok; }
  }
  if (p[0] === 'commandes') {
    if (m === 'PUT' && p[2] === 'stock') { await S.choisirPourCommande(db, qui, p[1], await corps(request)); return ok; }
    if (m === 'POST' && !p[1]) return json(await K.ajouter(db, qui, await corps(request)));
    if (m === 'PUT' && p[1]) { await K.suivre(db, qui, p[1], await corps(request)); return ok; }
    if (m === 'DELETE' && p[1]) { await K.supprimer(db, qui, p[1]); return ok; }
  }
  if (p[0] === 'coffre' && m === 'POST' && ['preparer', 'creer', 'revoir'].includes(p[1])) {
    const o = await coffre(env, request, p[1], await corps(request));
    const note = { creer: [o.remplacee ? 'remplacement de licence demandé' : 'création de licence demandée', `${o.nom}, ${o.ref}, ${o.total} clé(s)`], revoir: ['clé de licence affichée', `${o.nom}, ${o.ref}`] }[p[1]];
    if (note) await C.noter(db, qui, note[0], note[1], o.ref || '').run(); return json(o);
  }
  if (p[0] === 'medias') {
    if (m === 'POST' && !p[1]) return json(await C.creerMedia(db, await corps(request)));
    if (m === 'POST' && p[2] === 'fini') { await C.finirMedia(db, env.MEDIAS, qui, p[1]); return ok; }
    if (m === 'PUT' && p[2]) { await C.deposer(db, env.MEDIAS, p[1], p[2], request); return ok; }
    if (m === 'PUT') { await C.decrireMedia(db, qui, p[1], await corps(request)); return ok; }
    if (m === 'DELETE') { await C.supprimerMedia(db, env.MEDIAS, qui, p[1]); return ok; }
  }
  return json({ erreur: 'Adresse inconnue.' }, 404);
}

const REFUS_ADMIN = '<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Accès réservé</title><link rel="stylesheet" href="/assets/site.css"><body class="nf"><main class="wrap nf-box"><h1>Accès réservé</h1><p>Cet espace est réservé à l’administrateur du site. Si c’est vous, vérifiez l’adresse e-mail utilisée pour vous connecter.</p><p><a class="btn btn-gold" href="/">Retour au site</a></p></main></body></html>';

const FICHIERS_ADMIN = { '/admin/': ['text/html', ADMIN_PAGE], '/admin/admin.css': ['text/css', ADMIN_CSS], '/admin/admin.js': ['text/javascript', ADMIN_JS] };
function fichierAdmin(chemin) {
  if (chemin === '/admin') return new Response(null, { status: 302, headers: { Location: '/admin/' } });
  const f = Object.hasOwn(FICHIERS_ADMIN, chemin) && FICHIERS_ADMIN[chemin];
  return f ? new Response(f[1], { headers: { 'Content-Type': f[0] + '; charset=utf-8' } }) : json({ erreur: 'Adresse inconnue.' }, 404);
}

/** Pages légales : RCCM et siège, une fois verrouillés par l'administrateur. */
async function identite(r, env) {
  let e; try { e = await B.lire(env.DB); } catch { return r; } if (!e.verrou) return r;
  const n = new HTMLRewriter().on('[data-entreprise]', { element(el) { const v = e[el.getAttribute('data-entreprise')]; if (v) { el.append(v); el.removeAttribute('hidden'); } } }).transform(r), s = new Response(n.body, n);
  s.headers.delete('etag'); s.headers.delete('content-length'); s.headers.set('Cache-Control', 'no-cache'); return s;
}

async function page(request, env, url, suite) {
  const r = await suite();
  if (request.method !== 'GET' || r.status !== 200 || !/text\/html/.test(r.headers.get('content-type') || '')) return r;
  const lang = url.pathname.startsWith('/en/') ? 'en' : 'fr', section = Object.keys(R.PAGE).find((s) => R.PAGE[s][lang] === url.pathname);
  if (/^\/(mentions-legales|conditions-de-vente|en\/legal-notice|en\/terms-of-sale)\/$/.test(url.pathname)) return identite(r, env);
  let d; try { d = await S.appliquer(env.DB, await C.lirePublic(env.DB, section || (/^\/(fournitures|en\/supplies)\/$/.test(url.pathname) ? 'education' : null))); }
  catch (e) { console.error('contenus indisponibles', e && e.message); return r; } // la page fixe reste affichée
  const zones = { une: () => R.zoneUne(d, lang), fournitures: () => R.zoneFournitures(d, lang), section: () => R.zoneSection(d, section, lang) + R.donneesProduits(d, section, lang, url.origin) };
  const n = new HTMLRewriter()
    .on('[data-zone]', { element(el) { const f = zones[el.getAttribute('data-zone')], h = f && f(); if (h) el.setInnerContent(h, { html: true }); } })
    .on('[data-fond-de]', { element(el) { const h = R.fond(d, el.getAttribute('data-fond-de')); if (h) { el.setInnerContent(h, { html: true }); el.setAttribute('class', el.getAttribute('class') + ' plein'); } } })
    .on('[data-reglage]', { element(el) { const t = R.reglage(d, el.getAttribute('data-reglage'), lang); if (t) el.setInnerContent(t); } })
    .transform(r);
  const s = new Response(n.body, n); s.headers.delete('etag'); s.headers.delete('content-length'); s.headers.set('Cache-Control', 'no-cache'); return s;
}

/** Prévient le service d'alertes, sans faire attendre le client. Une panne ne bloque rien : son minuteur rattrape. */
function signaler(env, attendre) {
  if (!env.ALERTES || !attendre) return;
  attendre(env.ALERTES.fetch('https://alertes/nouveau', { method: 'POST' }).catch((e) => console.error('alerte', e && e.message)));
}

export async function traiter({ request, env, next, attendre }) {
  const url = new URL(request.url), c = url.pathname;
  try {
    if (c.startsWith('/medias/')) return ['GET', 'HEAD'].includes(request.method) ? proteger(await C.servirMedia(env.MEDIAS, c, request)) : proteger(json({ erreur: 'Méthode refusée.' }, 405));
    if (c === '/api/commentaires' && request.method === 'POST') {
      if (!memeSite(request, url)) return proteger(json({ erreur: 'Demande refusée.' }, 403));
      await C.commenter(env.DB, await corps(request, 8000), request.headers.get('cf-connecting-ip') || ''); signaler(env, attendre); return proteger(json({ ok: true }));
    }
    if (c === '/api/commandes' && request.method === 'POST') {
      if (!memeSite(request, url)) return proteger(json({ erreur: 'Demande refusée.' }, 403));
      await K.commander(env.DB, await corps(request, 30000), request.headers.get('cf-connecting-ip') || ''); signaler(env, attendre); return proteger(json({ ok: true }));
    }
    if (c === '/api/recherche' && request.method === 'GET') return proteger(json(R.indexRecherche(await S.appliquer(env.DB, await C.lirePublic(env.DB)), url.searchParams.get('lang') === 'en' ? 'en' : 'fr')));
    if (c === '/admin' || c.startsWith('/admin/') || c.startsWith('/api/admin/')) {
      const qui = await administrateur(request, env), api = c.startsWith('/api/');
      if (!qui) return proteger(api ? json({ erreur: 'Connexion requise.' }, 401) : new Response(REFUS_ADMIN, { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }));
      const r = proteger(api ? await apiAdmin(request, env, url, qui) : fichierAdmin(c), CSP_ADMIN);
      r.headers.set('Cache-Control', 'no-store'); r.headers.set('X-Robots-Tag', 'noindex');
      r.headers.set('Permissions-Policy', ENTETES['Permissions-Policy'].replace('camera=()', 'camera=(self)')); return r; // lecture des codes-barres
    }
    if (c.startsWith('/api/')) return proteger(json({ erreur: 'Adresse inconnue.' }, 404));
    if (c.startsWith('/video/')) return next();
    return proteger(await page(request, env, url, next));
  } catch (e) {
    if (e instanceof C.Refus) return proteger(json({ erreur: e.message }, e.statut));
    console.error(e && e.stack); return proteger(json({ erreur: 'Service momentanément indisponible.' }, 500));
  }
}

// HTML des contenus publiés, inséré dans les pages au moment où elles sont demandées. Tout texte est échappé.
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
export const PAGE = { education: { fr: '/education/', en: '/en/education/' }, electronique: { fr: '/electronique/', en: '/en/electronics/' }, sante: { fr: '/bio/', en: '/en/organic/' } };
const NOM = { education: ['Éducation', 'Education'], electronique: ['Électronique', 'Electronics'], sante: ['Bio santé', 'Organic health'] };
const CLS = { education: 'u-edu', electronique: 'u-elec', sante: 'u-bio' };
const dit = (e, champ, lang) => (lang === 'en' && e[champ + '_en']) || e[champ + '_fr'] || '';
const paras = (t) => t.split(/\n{2,}/).filter(Boolean).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const fcfa = (n, lang) => `${Number(n).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')} FCFA`;

export function image(m, { lang, alt, sizes = '(max-width: 640px) 100vw, 380px', tot = false }) {
  if (!m || !m.tailles.length) return '';
  const ext = m.ext.split('+')[0], src = (t) => `/medias/${m.id}/${t}.${ext}`, max = m.tailles[m.tailles.length - 1];
  return `<img src="${src(m.tailles[Math.min(1, m.tailles.length - 1)])}" srcset="${m.tailles.map((t) => `${src(t)} ${Math.min(t, m.largeur)}w`).join(', ')}" sizes="${sizes}" width="${Math.min(max, m.largeur)}" height="${Math.round(Math.min(max, m.largeur) * m.hauteur / m.largeur)}" alt="${esc(dit(m, 'alt', lang) || alt || '')}"${tot ? '' : ' loading="lazy"'} decoding="async">`;
}
const affiche = (m) => (m.tailles.length ? ` poster="/medias/${m.id}/${m.tailles[Math.min(1, m.tailles.length - 1)]}.${m.ext.split('+')[0]}"` : '');
const video = (m, titre) => { const x = m.ext.split('+')[1]; return `<video controls preload="none" playsinline width="${m.largeur}" height="${m.hauteur}"${affiche(m)} aria-label="${esc(titre)}"><source src="/medias/${m.id}/video.${x}" type="video/${x}"></video>`; };
const youtube = (id, titre, tr) => `<button type="button" class="yt" data-youtube="${esc(id)}" data-titre="${esc(titre)}"><span class="yt-jouer" aria-hidden="true"></span><span>${tr('Lire la vidéo sur YouTube', 'Play the video from YouTube')}</span></button>`;
const externe = (l) => (l.startsWith('/') ? '' : ' rel="noopener"');

function produit(e, lang, tr) {
  const nom = dit(e, 'titre', lang), unite = dit(e, 'unite', lang), t = dit(e, 'texte', lang), prix = e.prix_promo ?? e.prix ?? 0;
  const photos = e.medias.filter((m) => m.genre === 'image'), film = e.medias.find((m) => m.genre === 'video');
  const visuel = photos.length > 1 ? `<div class="defile" tabindex="0" role="group" aria-label="${esc(tr('Photos : ', 'Photos: ') + nom)}">${photos.map((m) => image(m, { lang, alt: nom })).join('')}</div>` : photos.length ? image(photos[0], { lang, alt: nom }) : film ? video(film, nom) : '<span class="sans-photo" aria-hidden="true"></span>';
  return `<article class="fiche" id="p-${e.id}" data-famille="${esc(e.famille)}"><div class="fiche-vis">${visuel}${e.prix_promo !== null ? `<span class="promo">${tr('Promo', 'Sale')}</span>` : ''}</div>
<div class="fiche-txt">${e.famille ? `<small class="fam">${esc(e.famille)}</small>` : ''}<h3>${esc(nom)}</h3>${t ? (t.length > 180 ? `<details><summary>${tr('Voir le détail', 'See details')}</summary>${paras(t)}</details>` : paras(t)) : ''}
<p class="fiche-prix">${prix ? `<b>${fcfa(prix, lang)}</b>${e.prix_promo !== null ? ` <s><span class="sr">${tr('au lieu de', 'was')} </span>${fcfa(e.prix, lang)}</s>` : ''}` : `<b>${tr('Prix sur devis', 'Price on quote')}</b>`}${unite ? ` <small>${esc(unite)}</small>` : ''}</p>
${e.dispo && e.reste ? `<p class="fiche-reste">${tr(`Plus que ${e.reste} en stock`, `Only ${e.reste} left in stock`)}</p>` : ''}${e.dispo ? `<button type="button" class="btn btn-gold" data-panier-ajout data-id="c:${e.id}" data-nom="${esc(nom + (unite ? ` (${unite})` : ''))}" data-prix="${prix}">${prix ? tr('Ajouter au panier', 'Add to cart') : tr('Ajouter à ma demande', 'Add to my request')}</button>` : `<p class="prod-indispo">${tr('Momentanément indisponible', 'Temporarily unavailable')}</p>`}
${e.lien ? `<a class="link-arrow" href="${esc(e.lien)}"${externe(e.lien)}>${tr('En savoir plus', 'Learn more')}</a>` : ''}</div></article>`;
}
function annonce(e, lang, tr, tot) {
  const m = e.medias[0], titre = dit(e, 'titre', lang);
  const vis = m ? (m.genre === 'video' ? video(m, titre) : image(m, { lang, alt: '', sizes: '(max-width: 800px) 100vw, 640px', tot })) : '';
  return `<article class="pub${vis ? '' : ' pub-nue'}">${vis ? `<div class="pub-vis">${vis}</div>` : ''}<div class="pub-txt"><h3>${esc(titre)}</h3>${paras(dit(e, 'texte', lang))}${e.fin ? `<p class="pub-fin">${tr('Jusqu’au', 'Until')} ${new Date(e.fin + 'T12:00:00Z').toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}</p>` : ''}${e.lien ? `<a class="btn btn-gold" href="${esc(e.lien)}"${externe(e.lien)}>${tr('Découvrir', 'Discover')}</a>` : ''}</div></article>`;
}
const bloc = (id, titre, html, cls = '') => `<section class="sec zone ${cls}" id="${id}"><div class="wrap"><h2>${titre}</h2>${html}</div></section>`;
// la grille s'adapte au nombre d'éléments : 1, 2, 3, 4 ou plus
const grille = (n) => `grille g${Math.min(n, 4)}`;

function blocProduits(l, lang, tr) {
  if (!l.length) return '';
  const fam = [...new Set(l.map((e) => e.famille).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  const filtres = fam.length > 1 ? `<div class="filtres" role="group" aria-label="${tr('Filtrer par famille', 'Filter by family')}"><button type="button" data-filtre="" aria-pressed="true">${tr('Tout', 'All')}</button>${fam.map((f) => `<button type="button" data-filtre="${esc(f)}" aria-pressed="false">${esc(f)}</button>`).join('')}</div>` : '';
  return bloc('produits', tr('Nos produits', 'Our products'), `${filtres}<div class="${grille(l.length)}">${l.map((e) => produit(e, lang, tr)).join('\n')}</div>`);
}
export function zoneSection(d, s, lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en), de = (t) => d.elements.filter((e) => e.section === s && e.type === t);
  const pubs = de('annonce'), videos = de('video').filter((e) => e.youtube || e.medias.some((m) => m.genre === 'video')), photos = de('photo').filter((e) => e.medias.some((m) => m.genre === 'image')), astuces = de('astuce'), avis = d.commentaires.filter((c) => c.section === s);
  return [
    pubs.length ? bloc('a-la-une', tr('À la une', 'Highlights'), `<div class="pubs p${Math.min(pubs.length, 3)}">${pubs.map((e, i) => annonce(e, lang, tr, !i)).join('\n')}</div>`) : '',
    blocProduits(de('produit'), lang, tr),
    videos.length ? bloc('videos', tr('En vidéo', 'Videos'), `<div class="${grille(videos.length)} films">${videos.map((e) => { const t = dit(e, 'titre', lang), m = e.medias.find((x) => x.genre === 'video'); return `<article class="film">${m ? video(m, t) : youtube(e.youtube, t, tr)}<h3>${esc(t)}</h3>${paras(dit(e, 'texte', lang))}</article>`; }).join('\n')}</div>`) : '',
    astuces.length ? bloc('astuces', s === 'sante' ? tr('Astuces santé', 'Health tips') : tr('Astuces', 'Tips'), `<div class="${grille(astuces.length)}">${astuces.map((e) => { const t = dit(e, 'titre', lang); return `<article class="astuce">${image(e.medias.find((m) => m.genre === 'image'), { lang, alt: '' })}<h3>${esc(t)}</h3>${paras(dit(e, 'texte', lang))}${e.lien ? `<a class="link-arrow" href="${esc(e.lien)}"${externe(e.lien)}>${tr('En savoir plus', 'Learn more')}</a>` : ''}</article>`; }).join('\n')}</div>${s === 'sante' ? `<p class="mention">${tr('Ces conseils sont donnés à titre d’information. Ils ne remplacent pas l’avis d’un médecin ou d’un pharmacien.', 'These tips are for information only. They do not replace the advice of a doctor or pharmacist.')}</p>` : ''}`) : '',
    photos.length ? bloc('photos', tr('En images', 'Photos'), `<div class="galerie">${photos.flatMap((e) => e.medias.filter((m) => m.genre === 'image').map((m) => `<figure>${image(m, { lang, alt: dit(e, 'titre', lang) })}<figcaption>${esc(dit(e, 'titre', lang))}</figcaption></figure>`)).join('')}</div>`) : '',
    avis.length ? bloc('avis', tr('Vos commentaires', 'Your comments'), `<ul class="avis">${avis.map((c) => `<li><p class="avis-nom"><b>${esc(c.nom)}</b> <small>${new Date(c.cree_le).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</small></p>${paras(c.texte)}${c.reponse ? `<div class="avis-rep"><b>ZintaServices</b>${paras(c.reponse)}</div>` : ''}</li>`).join('')}</ul>`) : '',
  ].join('');
}
/** Accueil : une colonne par section qui a des contenus (annonce puis produits), équilibrées. */
export function zoneUne(d, lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const cols = Object.keys(PAGE).map((s) => {
    const l = d.elements.filter((e) => e.section === s), pub = l.find((e) => e.type === 'annonce'), prods = l.filter((e) => e.type === 'produit').slice(0, pub ? 2 : 3);
    if (!pub && !prods.length) return '';
    const ligne = (e) => { const n = dit(e, 'titre', lang), p = e.prix_promo ?? e.prix; return `<li><a href="${PAGE[s][lang]}#p-${e.id}">${image(e.medias.find((m) => m.genre === 'image'), { lang, alt: '', sizes: '84px' }) || '<span class="sans-photo" aria-hidden="true"></span>'}<span><b>${esc(n)}</b><small>${p ? fcfa(p, lang) : tr('Prix sur devis', 'Price on quote')}</small></span></a></li>`; };
    return `<div class="une-col ${CLS[s]}"><h3>${NOM[s][lang === 'fr' ? 0 : 1]}</h3>${pub ? annonce({ ...pub, lien: pub.lien || PAGE[s][lang] }, lang, tr) : ''}${prods.length ? `<ul class="une-prods">${prods.map(ligne).join('')}</ul>` : ''}<a class="link-arrow" href="${PAGE[s][lang]}">${tr('Tout voir', 'See all')}</a></div>`;
  }).filter(Boolean);
  return cols.length ? `<section class="sec zone"><div class="wrap"><h2>${tr('En ce moment', 'Right now')}</h2><div class="une n${cols.length}">${cols.join('\n')}</div></div></section>` : '';
}
/** Photo ou vidéo de fond d'un panneau d'accueil, choisie par l'administrateur. */
export function fond(d, s) {
  const m = d.medias.get((d.reglages[s] || {}).media); if (!m) return '';
  if (m.genre !== 'video') return image(m, { lang: 'fr', alt: '', sizes: '(max-width: 800px) 100vw, 50vw', tot: true }).replace(/ alt="[^"]*"/, ' alt=""');
  const x = m.ext.split('+')[1]; return `<video muted loop playsinline preload="none" data-fond${affiche(m)}><source src="/medias/${m.id}/video.${x}" type="video/${x}"></video>`;
}
export const reglage = (d, cle, lang) => { const [s, c] = cle.split(':'), r = d.reglages[s]; return r ? dit(r, c, lang) : ''; };
export const zoneFournitures = (d, lang) => blocProduits(d.elements.filter((e) => e.section === 'education' && e.type === 'produit' && !/^logiciels?$/i.test(e.famille)), lang, (fr, en) => (lang === 'fr' ? fr : en));

export function donneesProduits(d, s, lang, base) {
  const l = d.elements.filter((e) => e.section === s && e.type === 'produit' && (e.prix_promo ?? e.prix) && e.medias.some((m) => m.tailles.length)).slice(0, 50); if (!l.length) return '';
  const o = l.map((e) => { const m = e.medias.find((x) => x.tailles.length); return { '@context': 'https://schema.org', '@type': 'Product', name: dit(e, 'titre', lang), description: dit(e, 'texte', lang).slice(0, 500) || undefined, image: `${base}/medias/${m.id}/${m.tailles[m.tailles.length - 1]}.${m.ext.split('+')[0]}`,
    offers: { '@type': 'Offer', price: String(e.prix_promo ?? e.prix), priceCurrency: 'XOF', availability: `https://schema.org/${e.dispo ? 'InStock' : 'OutOfStock'}`, url: `${base}${PAGE[s][lang]}#p-${e.id}` } }; });
  return `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
}
export const indexRecherche = (d, lang) => d.elements.map((e) => ({ t: dit(e, 'titre', lang), d: [e.type === 'produit' ? ((e.prix_promo ?? e.prix) ? fcfa(e.prix_promo ?? e.prix, lang) : '') : '', dit(e, 'texte', lang).replace(/\s+/g, ' ').slice(0, 140)].filter(Boolean).join(' · '), u: PAGE[e.section][lang] + (e.type === 'produit' ? '#p-' + e.id : ''), s: { education: 'fournitures', electronique: 'electronique', sante: 'bio' }[e.section],
  ...(e.type === 'produit' && e.dispo ? { a: { id: 'c:' + e.id, nom: dit(e, 'titre', lang), prix: e.prix_promo ?? e.prix ?? 0 } } : {}) }));

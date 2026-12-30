// Site commercial ZintaServices : node tools/site.js  →  site/ (français à la racine, anglais dans /en/)
// Univers : logiciel SknEDU-studio, fournitures scolaires et de bureau, compléments alimentaires et produits bio,
// appareils et accessoires électroniques / informatiques.
// Les offres et les prix du logiciel viennent de package.json › commercial (les mêmes que dans le logiciel).
// Publication : npx --yes wrangler@4 pages deploy site --project-name zintaservices
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'site');
const C = require('../package.json').commercial;
const BASE = 'https://zintaservices.com';
const RELEASES = 'https://github.com/ZintaSkn/edupdf-studio/releases/latest';
const REPO = 'https://github.com/ZintaSkn/edupdf-studio';
const WA = String(C.whatsapp).replace(/[^\d]/g, ''); // 2250506848164
const PHONE = '+225 05 06 84 81 64';
const EMAIL = C.email;
const VENDEUR = C.vendeur || 'ZintaServices';
const TITULAIRE = 'SEHI BI Kouahi Nestor';
const YEAR = 2026;
const INLINE_JS = "document.documentElement.classList.add('js')"; // seul script en ligne (empreinte dans la CSP)

// ------------------------------------------------------------------ éléments de confiance
// À remplir uniquement avec de VRAIES informations. Laissés vides, ils n'apparaissent nulle part sur le site.
const ADRESSE = '';  // ex. 'Cocody, Abidjan' (pied de page, mentions légales, données structurées)
const RCCM = '';     // ex. 'CI-ABJ-2026-A-12345' (mentions légales)
// Témoignages réels, avec l'accord écrit de la personne. Ex. :
// { nom: 'Prénom N.', role: 'Professeur de mathématiques', roleEn: 'Mathematics teacher', etab: 'Lycée …', fr: 'Citation…', en: 'Quote…' }
const TEMOIGNAGES = [];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n, lang) => Number(n).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US');
const price = (n, lang) => `${num(n, lang)} ${C.devise || 'FCFA'}`;
const OFFRES = C.offres.map((o) => ({ ...o, prix: Number(String(o.prix).replace(/[^\d]/g, '')) }));
const offre = (id) => OFFRES.find((o) => o.id === id);
const OFFRE_EN = { 'ens-3m': 'Teacher — 3 months', 'ens-1a': 'Teacher — 1 year', 'ens-2a': 'Teacher — 2 years', 'etab-1a': 'School — 1 year per seat (10 seats minimum)' };
const offreLabel = (o, lang) => (lang === 'en' ? OFFRE_EN[o.id] || o.libelle : o.libelle);
const perMonth = (o) => Math.round(o.prix / (o.jours / 30.4) / 5) * 5;

// ------------------------------------------------------------------ pages (chemins français / anglais)
const PAGES = {
  home: { fr: '/', en: '/en/' },
  education: { fr: '/education/', en: '/en/education/' },
  logiciel: { fr: '/sknedu-studio/', en: '/en/sknedu-studio/' },
  download: { fr: '/sknedu-studio/telecharger/', en: '/en/sknedu-studio/download/' },
  pricing: { fr: '/sknedu-studio/tarifs/', en: '/en/sknedu-studio/pricing/' },
  order: { fr: '/sknedu-studio/commander/', en: '/en/sknedu-studio/order/' },
  fournitures: { fr: '/fournitures/', en: '/en/supplies/' },
  bio: { fr: '/bio/', en: '/en/organic/' },
  electronique: { fr: '/electronique/', en: '/en/electronics/' },
  privacy: { fr: '/confidentialite/', en: '/en/privacy/' },
  contact: { fr: '/contact/', en: '/en/contact/' },
  panier: { fr: '/panier/', en: '/en/cart/' },
  legal: { fr: '/mentions-legales/', en: '/en/legal-notice/' },
  cgv: { fr: '/conditions-de-vente/', en: '/en/terms-of-sale/' },
  ecoles: { fr: '/etablissements/', en: '/en/schools/' },
  sknia: { fr: '/sknia-detector/', en: '/en/sknia-detector/' },
  logiciels: { fr: '/logiciels/', en: '/en/software/' },
};
const SOFT = ['logiciel', 'download', 'pricing', 'order'];
// Menu : les 3 grandes sections (Éducation réunit logiciels et fournitures), puis l'offre établissements et le contact.
const NAV = [['home', 'Accueil', 'Home'], ['education', 'Éducation', 'Education'], ['logiciels', 'Logiciels pédagogiques', 'Teaching software'], ['fournitures', 'Fournitures scolaires', 'School supplies'], ['electronique', 'Électronique', 'Electronics'], ['bio', 'Bio santé', 'Organic health'], ['ecoles', 'Établissements', 'Schools'], ['contact', 'Contact', 'Contact']];
const MENU = ['education', 'electronique', 'bio']; // les 3 grandes sections, dans l'ordre du menu et de l'accueil
const SECTIONS = ['logiciels', 'fournitures', 'electronique', 'bio']; // rayons (recherche, tableur)
const SUBNAV = [['logiciel', 'Présentation', 'Overview'], ['download', 'Télécharger', 'Download'], ['pricing', 'Tarifs', 'Pricing'], ['order', 'Commander une licence', 'Order a licence']];

// Icônes au trait (même épaisseur et même rendu sur tous les appareils), à la place des émojis
const PICTO = {"app":"M3 5h18v14H3z M3 9h18 M6 7h.01 M9 7h.01",
  "pencil":"M15.5 4.5l4 4L8 20H4v-4z M13.5 6.5l4 4",
  "laptop":"M5 5h14v10H5z M2 19h20",
  "school":"M3 10l9-6 9 6 M5 9v11h14V9 M10 20v-5h4v5",
  "cap":"M2 9l10-5 10 5-10 5z M6 11v5c3 2 9 2 12 0v-5",
  "phone":"M7 3h10v18H7z M11 18h2",
  "wifi":"M2 9a15 15 0 0 1 20 0 M5 12.5a10 10 0 0 1 14 0 M8.5 16a5 5 0 0 1 7 0 M12 19.5h.01",
  "wifioff":"M3 3l18 18 M8.5 16a5 5 0 0 1 7 0 M5 12.5a10 10 0 0 1 4-2.3 M2 9a15 15 0 0 1 4.3-2.8 M14.5 10.4a10 10 0 0 1 4.5 2.1 M12 19.5h.01",
  "search":"M11 4.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z M16 16l4.5 4.5",
  "cart":"M3 4h2.2l2.3 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.1 M9.5 20h.01 M17 20h.01",
  "refresh":"M20 11a8 8 0 0 0-14.9-3.9 M4 4v4h4 M4 13a8 8 0 0 0 14.9 3.9 M20 20v-4h-4",
  "sparkles":"M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 16v4 M17 18h4",
  "lock":"M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4",
  "unlock":"M5 11h14v10H5z M8 11V7a4 4 0 0 1 7.5-2",
  "shield":"M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  "leaf":"M5 19c0-9 6-14 15-14 0 9-5 15-14 15 M5 19l8-8",
  "message":"M4 5h16v11H9l-5 4z",
  "globe":"M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18",
  "calc":"M6 3h12v18H6z M9 7h6 M9 11h.01 M12 11h.01 M15 11h.01 M9 14h.01 M12 14h.01 M15 14h.01 M9 17h.01 M12 17h.01 M15 17h.01",
  "clipboard":"M9 3h6v3H9z M7 4.5H5V21h14V4.5h-2 M9 12h6 M9 16h4",
  "camera":"M3 8h4l2-3h6l2 3h4v12H3z M12 9.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z",
  "check":"M5 12.5l4.5 4.5L19 7",
  "teacher":"M8 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6z M3 20c0-4 2.5-6 5-6s5 2 5 6 M13 4h8v8h-5",
  "heart":"M12 20s-8-4.5-8-10a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.5-8 10-8 10z",
  "doc":"M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6",
  "bot":"M5 9h14v10H5z M12 5v4 M9.5 14h.01 M14.5 14h.01 M2 13v3 M22 13v3 M12 4h.01",
  "book":"M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z M4 19V5 M8 7h7",
  "gauge":"M4 16a8 8 0 1 1 16 0 M12 16l4-5",
  "coins":"M9 4a5 5 0 1 1 0 10 5 5 0 0 1 0-10z M15.5 9.5a5 5 0 1 1-6 6",
  "folder":"M3 6h6l2 2h10v11H3z",
  "ruler":"M4 20L20 4v16z M8 20v-2 M12 20v-3 M16 20v-2",
  "clip":"M20 11l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10 17a2 2 0 0 1-3-3l7.5-7.5",
  "pill":"M10.5 3.5a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7-7z M7 10l7 7",
  "jar":"M7 3h10v3H7z M6 6h12v13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z M6 11h12",
  "bottle":"M10 2h4v3h-4z M9 5h6l2 4v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9z M7 13h10",
  "info":"M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z M12 11v6 M12 7.5h.01",
  "mouse":"M7 9a5 5 0 0 1 10 0v6a5 5 0 0 1-10 0z M12 4v5",
  "disk":"M5 3h11l3 3v15H5z M8 3v5h7V3 M8 21v-7h8v7",
  "battery":"M3 8h15v9H3z M21 11v3 M6 11v3 M9 11v3",
  "printer":"M7 8V3h10v5 M4 8h16v8H4z M7 14h10v7H7z",
  "target":"M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z M12 12h.01",
  "mail":"M3 5h18v14H3z M3 6l9 7 9-7",
  "text":"M4 19l5-14 5 14 M6 14h6 M16 19V9 M16 9h3a2.5 2.5 0 0 1 0 5h-3 M16 14h3.5a2.5 2.5 0 0 1 0 5H16",
  "play":"M7 4l13 8-13 8z",
  "bolt":"M13 2L4 14h7l-1 8 9-12h-7z",
  "warning":"M12 3l10 18H2z M12 10v5 M12 18h.01",
  "toolbox":"M3 8h18v12H3z M9 8V5h6v3 M3 13h18"};
const picto = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${PICTO[n]}"/></svg>`;
const EMOJI_PICTO = {"✏️":"pencil","🖊️":"pencil","📝":"pencil","💻":"laptop","🏫":"school","🎓":"cap","📱":"phone","📶":"wifi","📴":"wifioff","🔎":"search","🔍":"search","🛒":"cart","🔄":"refresh","✨":"sparkles","🔒":"lock","🔐":"lock","🔓":"unlock","🛡️":"shield","🌿":"leaf","💬":"message","🌍":"globe","🧮":"calc","📋":"clipboard","📷":"camera","✅":"check","🧑‍🏫":"teacher","🤝":"heart","📄":"doc","🤖":"bot","📚":"book","📒":"book","🚦":"gauge","💰":"coins","🗂️":"folder","📐":"ruler","📎":"clip","💊":"pill","🍯":"jar","🧴":"bottle","ℹ️":"info","🖱️":"mouse","💾":"disk","🔋":"battery","🖨️":"printer","🎯":"target","✉️":"mail","🔤":"text","▶️":"play","⚡":"bolt","⚠️":"warning","🧰":"toolbox"};
const EMOJI_RE = new RegExp(Object.keys(EMOJI_PICTO).sort((a, b) => b.length - a.length).map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
const iconifier = (html) => html.replace(EMOJI_RE, (e) => picto(EMOJI_PICTO[e]));
const ICON = {
  home: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>',
  grid: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>',
  search: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
  cart: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2.2l2.3 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.1"/><circle cx="9.5" cy="20" r="1.2"/><circle cx="17" cy="20" r="1.2"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  wa: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm9 7.2L4 7.3V17h16V7.3l-8 4.9ZM5.3 7 12 11.1 18.7 7H5.3Z"/></svg>',
  down: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M11 3h2v9.6l3.3-3.3 1.4 1.4L12 16.4l-5.7-5.7 1.4-1.4 3.3 3.3V3ZM4 18h16v2H4v-2Z"/></svg>',
  win: '<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path fill="currentColor" d="M3 5.5 10 4.5v7H3v-6Zm8-1.2L21 3v8.5H11V4.3ZM3 12.5h7v7l-7-1v-6Zm8 0h10V21l-10-1.4v-7.1Z"/></svg>',
  mac: '<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path fill="currentColor" d="M16.4 12.7c0-2.4 2-3.6 2.1-3.7a4.6 4.6 0 0 0-3.6-1.9c-1.5-.2-3 .9-3.7.9s-2-.9-3.2-.8A4.8 4.8 0 0 0 3.9 9.6c-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8s1.9.8 3.2.8 2.1-1.2 2.9-2.4a10 10 0 0 0 1.3-2.7 4.2 4.2 0 0 1-2.2-4ZM14 5.6A4.3 4.3 0 0 0 15 2.5a4.4 4.4 0 0 0-2.9 1.5 4.1 4.1 0 0 0-1 3 3.6 3.6 0 0 0 2.9-1.4Z"/></svg>',
  linux: '<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path fill="currentColor" d="M12 2c-2.2 0-3.6 1.8-3.6 4.4 0 1.3.3 2.4-.6 3.8-1.1 1.6-2.6 3.5-2.6 6 0 .8.1 1.4.4 2-.8.4-1.6.9-1.6 1.6 0 1 1.5 1.2 3 1.6 1 .3 1.9.7 2.6.7.9 0 1.4-.6 1.9-.9h1c.5.3 1 .9 1.9.9.7 0 1.6-.4 2.6-.7 1.5-.4 3-.6 3-1.6 0-.7-.8-1.2-1.6-1.6.3-.6.4-1.2.4-2 0-2.5-1.5-4.4-2.6-6-.9-1.4-.6-2.5-.6-3.8C15.6 3.8 14.2 2 12 2Zm-1.5 4.5c.4 0 .7.5.7 1.1 0 .3 0 .5-.2.7l-.5-.2c.1-.1.1-.3.1-.5 0-.3-.1-.5-.2-.5s-.2.2-.2.5v.2l-.4-.1v-.1c0-.6.3-1.1.7-1.1Zm3 0c.4 0 .7.5.7 1.1v.2l-.4.1v-.3c0-.3-.1-.5-.3-.5-.1 0-.2.2-.2.5 0 .2 0 .3.1.4l-.4.2c-.1-.2-.2-.4-.2-.6 0-.6.3-1.1.7-1.1ZM12 9c.8 0 2 .7 2 1s-1.2 1.1-2 1.1-2-.8-2-1.1 1.2-1 2-1Z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M8 3h11a2 2 0 0 1 2 2v11h-2V5H8V3Zm-3 4h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm0 2v10h10V9H5Z"/></svg>',
  gh: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.4-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 3 .9.1-.7.4-1.1.6-1.4-2.2-.2-4.6-1.1-4.6-5a3.9 3.9 0 0 1 1-2.7 3.6 3.6 0 0 1 .1-2.7s.8-.3 2.8 1a9.6 9.6 0 0 1 5 0c1.9-1.3 2.7-1 2.7-1 .6 1.4.2 2.4.1 2.7a3.9 3.9 0 0 1 1 2.7c0 3.9-2.3 4.7-4.6 5 .4.3.7.9.7 1.9V21c0 .3.2.6.7.5A10 10 0 0 0 12 2Z"/></svg>',
};

const WAVES = `<svg class="waves" viewBox="0 0 1440 110" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs><linearGradient id="wg" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#2f6fe4"/><stop offset=".38" stop-color="#14b8a6"/><stop offset=".66" stop-color="#22a35a"/><stop offset="1" stop-color="#F1B434"/></linearGradient></defs><path d="M0 62C320 8 760 112 1440 34V110H0Z" fill="url(#wg)" opacity=".35"/><path d="M0 84C420 40 900 118 1440 66V110H0Z" fill="url(#wg)"/><path d="M0 100C440 78 1000 120 1440 92V110H0Z" fill="#fff"/></svg>`;

/** Capture d'écran responsive (800 / 1600 px). */
function shot(name, alt, lang, { eager = false, cls = '' } = {}) {
  const n = `${name}-${lang}`;
  return `<a class="shot ${cls}" href="/img/${n}-1600.webp" target="_blank" rel="noopener"><img src="/img/${n}-800.webp" srcset="/img/${n}-800.webp 800w, /img/${n}-1600.webp 1600w" sizes="(min-width: 1000px) 620px, 100vw" width="1600" height="864" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></a>`;
}

// ------------------------------------------------------------------ univers (accueil, pied de page, pages produits)
const UNIVERS_COURT = {
  logiciels: ['SknEDU-studio, SknIADetector, gestion des écoles', 'SknEDU-studio, SknIADetector, school management'],
  fournitures: ['Écriture, cahiers, classement, listes de rentrée', 'Writing, notebooks, filing, back-to-school lists'],
  electronique: ['Accessoires, stockage, charge et énergie', 'Accessories, storage, charging and power'],
  bio: ['Compléments, alimentation bio, soins naturels', 'Supplements, organic food, natural care'],
};
const UNIVERS = [
  { key: 'logiciels', cls: 'u-soft', ic: picto('app'),
    fr: ['Logiciels pédagogiques', 'SknEDU-studio, l\'éditeur PDF hors ligne des enseignants (modifier les sujets, corriger les copies, OCR, assistant IA), SknIADetector et les logiciels de gestion des écoles.', ['SknEDU-studio : essai gratuit 30 jours', 'SknIADetector', 'Gestion des écoles : SGE, vacations, suivi financier']],
    en: ['Teaching software', 'SknEDU-studio, the offline PDF editor for teachers (edit worksheets, grade papers, OCR, AI assistant), SknIADetector and school management software.', ['SknEDU-studio: 30-day free trial', 'SknIADetector', 'School management: SGE, teaching hours, finances']] },
  { key: 'fournitures', cls: 'u-four', ic: picto('pencil'),
    fr: ['Fournitures scolaires et de bureau', 'Écriture, cahiers et papier, classement, matériel de classe et petit matériel de bureau, pour l\'école comme pour l\'entreprise.', ['Listes de rentrée', 'Écoles et entreprises', 'Commandes en quantité']],
    en: ['School and office supplies', 'Writing, notebooks and paper, filing, classroom supplies and office essentials, for school and for business.', ['Back-to-school lists', 'Schools and businesses', 'Bulk orders']] },
  { key: 'electronique', cls: 'u-elec', ic: picto('laptop'),
    fr: ['Appareils et accessoires électroniques et informatiques', 'Appareils, accessoires informatiques, stockage, charge et énergie, impression et réseau : pour travailler, enseigner et rester connecté.', ['Accessoires', 'Stockage', 'Charge et énergie']],
    en: ['Electronic and computer devices and accessories', 'Devices, computer accessories, storage, charging and power, printing and networking: to work, teach and stay connected.', ['Accessories', 'Storage', 'Charging and power']] },
  { key: 'bio', cls: 'u-bio', ic: picto('leaf'),
    fr: ['Compléments alimentaires et produits bio', 'Une sélection de compléments alimentaires et de produits naturels et bio, pour accompagner une alimentation variée et équilibrée.', ['Compléments', 'Alimentation bio', 'Soins naturels']],
    en: ['Food supplements and organic products', 'A selection of food supplements and natural and organic products, alongside a varied and balanced diet.', ['Supplements', 'Organic food', 'Natural care']] },
];

// ------------------------------------------------------------------ catalogue (tools/catalogue.csv)
// Tableur à ouvrir dans Excel ou Google Sheets (séparateur « ; » ou « , », UTF-8). Une ligne par produit :
// section (fournitures, electronique ou bio) ; reference (unique, lettres, chiffres, tirets) ; nom ; nom_en ;
// prix (FCFA, nombre entier) ; unite (ex. « le paquet de 10 ») ; unite_en ; description ; description_en ;
// photo (fichier placé dans site/img/produits/, ex. cahier-200p.webp) ; disponible (oui ou non).
// Les lignes vides et celles qui commencent par « # » sont ignorées. Sans produit, la section garde son formulaire de demande.
const CATALOGUE_SECTIONS = ['fournitures', 'electronique', 'bio'];
function lireCatalogue(fichier) {
  if (!fs.existsSync(fichier)) return [];
  const texte = fs.readFileSync(fichier, 'utf8').replace(/^\uFEFF/, '');
  const sep = (texte.split(/\r?\n/)[0].match(/;/g) || []).length >= (texte.split(/\r?\n/)[0].match(/,/g) || []).length ? ';' : ',';
  const lignes = []; let champ = '', ligne = [], guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const ch = texte[i];
    if (guillemets) { if (ch === '"' && texte[i + 1] === '"') { champ += '"'; i++; } else if (ch === '"') guillemets = false; else champ += ch; }
    else if (ch === '"') guillemets = true;
    else if (ch === sep) { ligne.push(champ); champ = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && texte[i + 1] === '\n') i++; ligne.push(champ); lignes.push(ligne); ligne = []; champ = ''; }
    else champ += ch;
  }
  if (champ || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  const [tete, ...rangs] = lignes.filter((l) => l.some((c) => c.trim()) && !String(l[0]).trim().startsWith('#'));
  if (!tete) return [];
  const cols = tete.map((c) => c.trim().toLowerCase());
  const vus = new Set(); const erreurs = [];
  const produits = rangs.map((r, n) => {
    const o = Object.fromEntries(cols.map((c, i) => [c, String(r[i] || '').trim()]));
    const ou = `ligne ${n + 2}`;
    if (!CATALOGUE_SECTIONS.includes(o.section)) erreurs.push(`${ou} : section « ${o.section} » inconnue`);
    if (!/^[a-z0-9][a-z0-9-]*$/i.test(o.reference)) erreurs.push(`${ou} : référence « ${o.reference} » invalide`);
    else if (vus.has(o.reference)) erreurs.push(`${ou} : référence « ${o.reference} » en double`); else vus.add(o.reference);
    if (!o.nom) erreurs.push(`${ou} : nom manquant`);
    const prix = Number(String(o.prix).replace(/[^\d]/g, ''));
    if (!prix) erreurs.push(`${ou} : prix manquant ou invalide`);
    if (o.photo && (!/^[\w.-]+\.(webp|jpe?g|png|avif)$/i.test(o.photo) || !fs.existsSync(path.join(OUT, 'img', 'produits', o.photo)))) erreurs.push(`${ou} : photo « ${o.photo} » introuvable dans site/img/produits/`);
    return { ...o, prix, dispo: !/^(non|no|0|false)$/i.test(o.disponible || 'oui') };
  });
  if (erreurs.length) throw new Error('Catalogue (tools/catalogue.csv) :\n  ' + erreurs.join('\n  '));
  return produits;
}
const CATALOGUE = lireCatalogue(process.env.ZINTA_CATALOGUE || path.join(__dirname, 'catalogue.csv'));

// ------------------------------------------------------------------ fichiers téléchargeables
// Liste produite par tools/telechargements.js (versions, tailles, empreintes SHA-256, adresses GitHub ou zintaservices.com).
const DL = require('./telechargements.json').logiciels;
const dlFile = (id, cle) => {
  const f = DL[id] && DL[id].fichiers.find((x) => x.cle === cle);
  if (!f) throw new Error(`tools/telechargements.json : fichier « ${cle} » absent pour ${id} (lancez node tools/telechargements.js liste)`);
  return f;
};
const onZinta = (f) => f.url.startsWith('https://telechargements.zintaservices.com/');
const STUDIO_ZINTA = DL['sknedu-studio'].fichiers.every(onZinta); // plus besoin de l'API GitHub sur la page Télécharger
const size = (n, lang) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} ${lang === 'fr' ? 'Ko' : 'KB'}` : `${Math.round(n / 1048576)} ${lang === 'fr' ? 'Mo' : 'MB'}`);
const day = (iso, lang) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

// ------------------------------------------------------------------ gabarit commun
let ASSET_V = '';
// Google coupe un titre au-delà d'environ 60 caractères et une description au-delà d'environ 160 :
// le suffixe « | ZintaServices » saute quand il ferait dépasser, et la génération signale les dépassements.
const LONGUEURS = [];
// Versions publiées, lues par le navigateur pour signaler une nouvelle version (comparées à la dernière visite, sur l'appareil).
const VERSIONS_META = Object.entries(DL).map(([id, L]) => `${id}=${L.version}`).join(',');
const INDEX = { fr: [], en: [] };
const AJOUTS = { fr: [], en: [] }; // { t, d, u, s, a: { id, nom, prix } } : articles ajoutables, repris dans la recherche
function layout({ lang, key, title, desc, body, head = '', og, noindex = false }) {
  if (!noindex && PAGES[key]) INDEX[lang].push({ t: title.replace(/ (\||—) ZintaServices$/, '').replace(/ — .*$/, ''), d: desc, u: PAGES[key][lang] });
  if (title.length > 60) title = title.replace(/ (\||—) ZintaServices$/, '');
  if (title.length > 60 || desc.length > 160) LONGUEURS.push(`${PAGES[key][lang]} : titre ${title.length}, description ${desc.length}`);
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const p = PAGES[key]; const other = lang === 'fr' ? 'en' : 'fr';
  const url = BASE + p[lang];
  const inSoft = SOFT.includes(key);
  const ogImg = og || (inSoft ? `og-${lang}.jpg` : `og-zinta-${lang}.jpg`);
  const cur = (k) => (k === key || (k === 'education' && (inSoft || ['sknia', 'logiciels', 'fournitures', 'ecoles'].includes(key))) ? ' aria-current="page"' : '');
  const secCls = (k) => ({ education: 'u-edu', logiciels: 'u-soft', fournitures: 'u-four', ecoles: 'u-edu', electronique: 'u-elec', bio: 'u-bio' })[k] || '';
  const pageSec = SOFT.includes(key) || key === 'sknia' || key === 'logiciels' ? 'u-soft' : secCls(key);
  const label = (k) => { const n = NAV.find((x) => x[0] === k); return tr(n[1], n[2]); };
  // Sous-menu Éducation : rubriques, puis logiciels les plus demandés. La flèche l'affiche ou le masque (souris, doigt, clavier).
  const ici = (k) => (k === key || (k === 'logiciel' && inSoft) ? ' aria-current="page"' : '');
  const sousEdu = [['logiciels', 'Tous les logiciels, avec leurs prix', 'All software, with prices'], ['fournitures', 'Écriture, cahiers, listes de rentrée', 'Writing, notebooks, school lists'], ['ecoles', 'Devis et licences par poste', 'Quotes and licences per seat'], ['logiciel', 'Modifier les PDF, corriger les copies', 'Edit PDFs, mark papers'], ['sknia', 'Similitude et écriture IA d\'un mémoire', 'Similarity and AI writing in a thesis']]
    .map(([k, fr, en]) => `<li${k === 'logiciel' ? ' class="sous-sep"' : ''}><a href="${PAGES[k][lang]}"${ici(k)}><b>${{ logiciel: 'SknEDU-studio', sknia: 'SknIADetector' }[k] || label(k)}</b><small>${tr(fr, en)}</small></a></li>`).join('');
  const nav = [...MENU, 'contact'].map((k) => { const a = `<a class="nav-l" href="${PAGES[k][lang]}"${cur(k)}>${label(k)}</a>`; return k !== 'education' ? a : `<div class="nav-g">${a}<button type="button" class="nav-plus" aria-expanded="false" aria-controls="sous-edu" aria-label="${tr('Rubriques Éducation', 'Education pages')}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><ul class="sous" id="sous-edu">${sousEdu}</ul></div>`; }).join('');
  // Fil d'Ariane des pages intérieures, visible et décrit pour les moteurs de recherche
  const chemin = { logiciels: ['education'], fournitures: ['education'], ecoles: ['education'], sknia: ['education', 'logiciels'], download: ['education', 'logiciels', 'logiciel'], pricing: ['education', 'logiciels', 'logiciel'], order: ['education', 'logiciels', 'logiciel'] }[key];
  if (chemin) {
    const nom = (k) => ({ logiciel: 'SknEDU-studio', sknia: 'SknIADetector' }[k] || (SUBNAV.find((x) => x[0] === k) || []).slice(1)[lang === 'fr' ? 0 : 1] || label(k)), tout = ['home', ...chemin, key];
    const fil = `<nav class="fil wrap" aria-label="${tr('Fil d\'Ariane', 'Breadcrumb')}"><ol>${tout.map((k) => `<li>${k === key ? `<span aria-current="page">${nom(k)}</span>` : `<a href="${PAGES[k][lang]}">${nom(k)}</a>`}</li>`).join('')}</ol></nav>`;
    body = body.replace(/(<section class="pagehead[^>]*>)/, (m) => m + fil);
    head += ldScript({ '@type': 'BreadcrumbList', itemListElement: tout.map((k, i) => ({ '@type': 'ListItem', position: i + 1, name: nom(k), item: BASE + PAGES[k][lang] })) });
  }
  const nbPanier = `<b class="panier-nb" data-panier-nb hidden>0</b>`;
  const sub = inSoft ? `<nav class="subnav" aria-label="SknEDU-studio"><div class="wrap subnav-row"><span class="subnav-brand"><img src="/img/logo-96.webp" width="26" height="26" alt="">SknEDU-studio</span>${SUBNAV.map(([k, fr, en]) => `<a href="${PAGES[k][lang]}"${k === key ? ' aria-current="page"' : ''}>${tr(fr, en)}</a>`).join('')}</div></nav>` : '';
  // Les établissements font partie de l'éducation : juste après les logiciels et les fournitures
  const prodLinks = [...UNIVERS.slice(0, 2), { key: 'ecoles', cls: 'u-edu' }, ...UNIVERS.slice(2)].map((u) => `<li class="${u.cls}"><a href="${PAGES[u.key][lang]}">${label(u.key)}</a></li>`).join('');
  const siteLinks = [['contact', 'Page contact', 'Contact page'], ['cgv', 'Conditions de vente', 'Terms of sale'], ['legal', 'Mentions légales', 'Legal notice'], ['privacy', 'Confidentialité', 'Privacy']]
    .map(([k, fr, en]) => `<li><a href="${PAGES[k][lang]}">${tr(fr, en)}</a></li>`).join('');
  // Ponctuation française et milliers : espaces insécables, pour ne jamais commencer une ligne par « ; » ou « » »
  if (lang === 'fr') body = body.replace(/>[^<]+/g, (x) => x.replace(/« /g, '«\u00a0').replace(/ (?=[»;:?!%])/g, '\u00a0').replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0'));
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="fr" href="${BASE + p.fr}">
<link rel="alternate" hreflang="en" href="${BASE + p.en}">
<link rel="alternate" hreflang="x-default" href="${BASE + p.fr}">
<meta name="theme-color" content="#001871">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="/img/zinta.svg" type="image/svg+xml">
<link rel="icon" type="image/png" sizes="32x32" href="/img/zinta-32.png">
<link rel="apple-touch-icon" href="/img/zinta-180.png">
${noindex ? '<meta name="robots" content="noindex">\n' : ''}<link rel="manifest" href="/manifest.webmanifest">
<meta name="zinta-versions" content="${VERSIONS_META}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${VENDEUR}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${BASE}/img/${ogImg}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="${tr('fr_FR', 'en_US')}">
<meta property="og:locale:alternate" content="${tr('en_US', 'fr_FR')}">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/assets/site.css?v=${ASSET_V}">
<script>${INLINE_JS}</script>
<script src="/assets/site.js?v=${ASSET_V}" defer></script>
${head}</head>
<body${pageSec ? ` class="${pageSec}"` : ''}>
<a class="skip" href="#contenu">${tr('Aller au contenu', 'Skip to content')}</a>
<header class="top">
  <div class="wrap bar">
    <a class="brand" href="${PAGES.home[lang]}" aria-label="${VENDEUR} — ${tr('accueil', 'home')}"><img src="/img/zinta.svg" width="42" height="42" alt=""><span><b>Zinta<i>Services</i></b><small>${tr('Éducation, électronique, bio santé', 'Education, electronics, health')}</small></span></a>
    <nav id="nav" aria-label="${tr('Navigation principale', 'Main navigation')}">${nav}</nav>
    <div class="outils">
      <button class="outil" type="button" data-recherche aria-label="${tr('Rechercher sur le site', 'Search the site')}">${ICON.search}<span class="outil-txt">${tr('Rechercher', 'Search')}</span><kbd>Ctrl K</kbd></button>
      <a class="outil" href="${PAGES.panier[lang]}" data-panier-lien aria-label="${tr('Votre panier', 'Your cart')}">${ICON.cart}${nbPanier}</a>
      <a class="outil outil-wa" href="https://wa.me/${WA}" rel="noopener" aria-label="${tr('Écrire sur WhatsApp', 'Message us on WhatsApp')}">${ICON.wa}</a>
      <a class="lang" href="${p[other]}" hreflang="${other}" lang="${other}" title="${tr('English version', 'Version française')}">${tr('EN', 'FR')}</a>
    </div>
  </div>
</header>
${iconifier(sub)}
<main id="contenu">
${iconifier(body)}
</main>
<footer class="foot">
  <div class="wrap foot-grid">
    <div>
      <a class="brand" href="${PAGES.home[lang]}"><img src="/img/zinta.svg" width="42" height="42" alt="" loading="lazy"><span><b>Zinta<i>Services</i></b><small>${ADRESSE ? `${esc(ADRESSE)}, ` : ''}Côte d'Ivoire</small></span></a>
      <p>${tr('Logiciels et fournitures scolaires, électronique, produits bio et compléments alimentaires.', 'School software and supplies, electronics, organic products and food supplements.')}</p>
    </div>
    <div>
      <h2>${tr('Nos produits', 'Our products')}</h2>
      <ul>${prodLinks}</ul>
    </div>
    <div>
      <h2>${tr('Nous joindre', 'Get in touch')}</h2>
      <ul class="contact-list">
        <li><a href="https://wa.me/${WA}" rel="noopener">${ICON.wa} WhatsApp ${PHONE}</a></li>
        <li><a href="mailto:${EMAIL}">${ICON.mail} ${EMAIL}</a></li>
        <li><a href="${REPO}" rel="noopener">${ICON.gh} ${tr('SknEDU-studio sur GitHub', 'SknEDU-studio on GitHub')}</a></li>
      </ul>
      <ul class="foot-mini">${siteLinks}
        <li><a class="foot-admin" href="/admin/" rel="nofollow"${lang === 'fr' ? '' : ' hreflang="fr"'}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>${tr('Espace admin', 'Admin area (French)')}</a></li></ul>
    </div>
  </div>
  <div class="wrap foot-legal">
    <p>© ${YEAR} ${VENDEUR} — ${TITULAIRE}. ${tr(`« SknEDU-studio » et son logo sont des marques réservées. Le code source est libre (AGPL-3.0) ; les licences payantes donnent accès aux fonctions Premium, au support et à la formation — <a href="${PAGES.ecoles.fr}#licence">en savoir plus</a>.`, `“SknEDU-studio” and its logo are reserved trademarks. The source code is free software (AGPL-3.0); paid licences give access to Premium features, support and training — <a href="${PAGES.ecoles.en}#licence">learn more</a>.`)}</p>
  </div>
</footer>
<nav class="dock" aria-label="${tr('Raccourcis', 'Shortcuts')}">
  <a href="${PAGES.home[lang]}"${key === 'home' ? ' aria-current="page"' : ''}>${ICON.home}<span>${tr('Accueil', 'Home')}</span></a>
  <button class="menu" type="button" aria-expanded="false" aria-controls="nav">${ICON.grid}<span>Menu</span></button>
  <button type="button" data-recherche>${ICON.search}<span>${tr('Rechercher', 'Search')}</span></button>
  <a href="${PAGES.panier[lang]}" data-panier-lien${key === 'panier' ? ' aria-current="page"' : ''}>${ICON.cart}<span>${tr('Panier', 'Cart')}</span>${nbPanier}</a>
  <a href="https://wa.me/${WA}" rel="noopener">${ICON.wa}<span>WhatsApp</span></a>
</nav>
<dialog class="recherche" id="recherche" aria-label="${tr('Rechercher sur le site', 'Search the site')}" data-index="/recherche-${lang}.json?v=${ASSET_V}">
  <form method="dialog" class="recherche-barre" role="search">${ICON.search}<input type="text" name="q" enterkeyhint="search" autocomplete="off" placeholder="${tr('Un produit, un logiciel, une question…', 'A product, software, a question…')}" aria-label="${tr('Votre recherche', 'Your search')}"><button class="outil" value="fermer" aria-label="${tr('Fermer', 'Close')}">${ICON.close}</button></form>
  <ul class="recherche-res" id="recherche-res" aria-label="${tr('Résultats', 'Results')}"></ul>
  <p class="sr" role="status" data-recherche-annonce></p>
  <p class="recherche-vide" hidden>${tr('Aucun résultat. Écrivez-nous sur', 'No results. Message us on')} <a href="https://wa.me/${WA}" rel="noopener">WhatsApp</a>${tr(' : nous vous répondons.', ' and we will answer.')}</p>
</dialog>
<dialog class="tiroir" id="tiroir" aria-labelledby="tiroir-titre">
  <div class="tiroir-tete"><h2 id="tiroir-titre">${tr('Votre panier', 'Your cart')}</h2><form method="dialog"><button class="outil" aria-label="${tr('Fermer', 'Close')}">${ICON.close}</button></form></div>
  <ul class="tiroir-lignes" data-tiroir-lignes></ul>
  <p class="tiroir-vide" data-tiroir-vide>${tr('Votre panier est vide.', 'Your cart is empty.')}</p>
  <div class="tiroir-pied" data-tiroir-pied><p class="tiroir-total">${tr('Total indicatif', 'Estimated total')} <b data-tiroir-total></b></p><a class="btn btn-gold btn-block" href="${PAGES.panier[lang]}">${tr('Passer la commande', 'Place the order')}</a></div>
</dialog>
</body>
</html>
`;
}

function pageHead(title, lead, { cls = '', dessin = '' } = {}) {
  return `<section class="pagehead ${cls}${dessin ? ' illustre' : ''}"><div class="wrap"><h1>${title}</h1>${dessin}${lead ? `<p class="lead">${lead}</p>` : ''}</div></section>`;
}

/** Commande en 3 étapes (produits). */
function howToOrder(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  return `<ol class="steps">
      <li><h3>${tr('Choisissez', 'Choose')}</h3><p>${tr('Parcourez nos sections ou préparez directement votre liste d\'articles.', 'Browse our ranges or simply write your list of items.')}</p></li>
      <li><h3>${tr('Demandez', 'Ask')}</h3><p>${tr('Envoyez votre demande par WhatsApp ou par e-mail : nous vous répondons avec la disponibilité, le prix et les modalités de livraison.', 'Send your request by WhatsApp or e-mail: we reply with availability, price and delivery options.')}</p></li>
      <li><h3>${tr('Payez et recevez', 'Pay and receive')}</h3><p>${tr('Paiement par Wave ou MTN MoMo. Livraison ou retrait : à convenir ensemble.', 'Payment by Wave or MTN MoMo. Delivery or pick-up: agreed together.')}</p></li>
    </ol>`;
}

// ------------------------------------------------------------------ Accueil ZintaServices
/** Témoignages réels (TEMOIGNAGES) ; rien n'est affiché tant que la liste est vide. */
function temoignages(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  if (!TEMOIGNAGES.length) return '';
  const items = TEMOIGNAGES.map((t) => `<figure class="card quote"><blockquote><p>${esc(lang === 'fr' ? t.fr : t.en || t.fr)}</p></blockquote><figcaption><b>${esc(t.nom)}</b>${t.role ? ` — ${esc(lang === 'fr' ? t.role : t.roleEn || t.role)}` : ''}${t.etab ? `, ${esc(t.etab)}` : ''}</figcaption></figure>`).join('\n');
  return `<section class="sec">
  <div class="wrap">
    <h2 class="h2c">${tr('Ils l\'utilisent', 'They use it')}</h2>
    <div class="quotes">
${items}
    </div>
  </div>
</section>`;
}

/** Scènes animées de l'accueil (SVG + CSS, sans bibliothèque) : une copie corrigée au stylo rouge ; les postes d'une école qui s'activent.
 *  L'état dessiné est l'état final : sans animation (réglage de l'appareil, ancien navigateur), l'image est complète. */
function scenes(lang, etab) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const lignes = Array.from({ length: 11 }, (_, i) => `M70 ${92 + i * 26}H410`).join('');
  const copie = `<svg class="scene" data-scene="p-ens" viewBox="0 0 480 400" role="img" aria-label="${tr('Une copie d\'élève corrigée au stylo rouge : deux réponses justes, une erreur rectifiée, puis la note 14 sur 20 et le tampon Bien', 'A student\'s paper graded in red pen: two right answers, one mistake fixed, then the mark 14 out of 20 and a Good stamp')}">
      <g class="sc-feuille"><rect x="70" y="24" width="340" height="352" rx="10" fill="#fff"/><path class="sc-lignes" d="${lignes}"/><path class="sc-marge" d="M118 24V376"/>
        <g class="sc-encre"><text x="132" y="62" class="sc-titre">${tr('Contrôle de maths', 'Maths test')}</text>
          <text x="132" y="140" textLength="184" lengthAdjust="spacingAndGlyphs">3/4 + 1/8 = 7/8</text><text x="132" y="192" textLength="136" lengthAdjust="spacingAndGlyphs">2x + 5 = 17</text><text x="132" y="218" textLength="56" lengthAdjust="spacingAndGlyphs">x = 5</text><text x="132" y="270" textLength="184" lengthAdjust="spacingAndGlyphs">${tr('15 % de 400 = 60', '15% of 400 = 60')}</text></g>
        <g class="sc-rouge"><path class="t1" pathLength="1" d="M330 128l9 11 20-27"/><path class="t2" pathLength="1" d="M128 216l58-10"/><text x="206" y="219" textLength="58" lengthAdjust="spacingAndGlyphs" class="t3">x = 6</text><path class="t4" pathLength="1" d="M330 258l9 11 20-27"/>
          <text x="334" y="69" textLength="54" lengthAdjust="spacingAndGlyphs" class="t5">14/20</text><path class="t6" pathLength="1" d="M322 62c2-26 76-32 78 0 2 28-80 30-78-4"/></g>
        <g class="sc-tampon"><rect x="222" y="306" width="128" height="46" rx="9"/><text x="286" y="337" text-anchor="middle">${tr('BIEN', 'GOOD')}</text></g></g>
      <g class="sc-stylo"><path d="M0 0l9-22 62-62 14 14-62 62z" fill="#d93a2b"/><path d="M0 0l9-22 13 13z" fill="#f7d9b0"/><path d="M0 0l4-9 5 5z" fill="#7d1d14"/><path d="M59-72l14 14" stroke="#fff" stroke-width="3"/></g>
    </svg>`;
  const n = Math.min(10, etab.min);
  const poste = (i) => { const x = 40 + (i % 5) * 84, y = 60 + Math.floor(i / 5) * 104; return `<g class="sc-poste n${i + 1}"><rect class="ecran" x="${x}" y="${y}" width="64" height="46" rx="6"/><path class="pied" d="M${x + 32} ${y + 46}v12M${x + 16} ${y + 59}h32"/><path class="coche" pathLength="1" d="M${x + 21} ${y + 24}l8 8 15-18"/></g>`; };
  const salle = `<svg class="scene" data-scene="p-etab" viewBox="0 0 480 400" role="img" hidden aria-label="${tr(`${n} postes d'une salle informatique activés l'un après l'autre, soit ${price(etab.prix * n, 'fr')} par an`, `${n} computers in a school lab activated one after another, ${price(etab.prix * n, 'en')} per year`)}">
      ${Array.from({ length: n }, (_, i) => poste(i)).join('')}
      <path class="sc-table" pathLength="1" d="M40 282H440"/>
      <g class="sc-total"><text x="40" y="322" class="petit">${tr(`${n} postes × ${price(etab.prix, 'fr')}`, `${n} seats × ${price(etab.prix, 'en')}`)}</text><text x="40" y="362" class="grand">${price(etab.prix * n, lang)}<tspan class="petit" dx="8">${tr('par an', 'per year')}</tspan></text></g>
    </svg>`;
  return `<div class="scenes">${copie}${salle}</div>`;
}

// ---------------------------------------------------------------- Accueil : trois panneaux animés de même taille
// Éducation : 9 cases + 16 cases = 25 cases (3² + 4² = 5²). Électronique : une puce alimente les appareils. Bio santé : une plante pousse d'une gélule.
/** Dessins des trois sections : panneaux de l'accueil et bandeaux des pages. */
function dessins() {
  const U = 28, cases = (n, jaunes, dx, dy) => Array.from({ length: n * n }, (_, i) => `<rect class="r${Math.floor(i / n)}" x="${dx + (i % n) * U + 1.5}" y="${dy + Math.floor(i / n) * U + 1.5}" width="${U - 3}" height="${U - 3}" rx="3" fill="${i < jaunes ? '#ffd21f' : '#fff'}"/>`).join('');
  const svg = (cls, dans) => `<svg class="vs ${cls}" viewBox="0 0 400 420" aria-hidden="true" focusable="false">${dans}</svg>`;
  const edu = svg('vs-edu', `<g class="q qa">${cases(3, 9, 66, 166)}</g><g class="q qb">${cases(4, 0, 150, 250)}</g><g transform="matrix(.8 .6 .6 -.8 150 166)"><g class="q qc">${cases(5, 9, 0, 0)}</g></g>
    <path class="tri" pathLength="1" d="M150 250V166L262 250Z"/><text class="formule" x="44" y="396">3² + 4² = 5²</text>
    <g class="crayon"><path d="M0 0l7-20 74-74 13 13-74 74z" fill="#ffd21f"/><path d="M0 0l7-20 13 13z" fill="#ffe9c7"/><path d="M0 0l3-8 5 5z" fill="#0b1f66"/><path d="M71-84l13 13 10-10-13-13z" fill="#ff8f7a"/></g>`);
  const fils = ['M160 190H92V126', 'M240 190H312V118', 'M160 250H92V306', 'M240 250H312V300'];
  const elec = svg('vs-elec', `<g class="fils">${fils.map((d) => `<path d="${d}"/>`).join('')}</g><g class="jus">${fils.map((d, i) => `<path class="j${i}" pathLength="100" d="${d}"/>`).join('')}</g>
    <g class="pattes"><path d="M170 164v-14M190 164v-14M210 164v-14M230 164v-14M170 276v14M190 276v14M210 276v14M230 276v14"/></g><rect class="puce" x="152" y="164" width="96" height="112" rx="12"/><path class="eclair" d="M206 190l-24 34h17l-5 26 24-34h-17z"/>
    <g class="app a0"><rect x="62" y="22" width="60" height="104" rx="11"/><path class="ecran" d="M69 36h46v72H69z"/><path d="M86 117h12"/></g>
    <g class="app a1"><rect x="288" y="52" width="48" height="66" rx="8"/><path class="ecran" d="M297 24h30v28h-30z"/><path d="M306 34v8M318 34v8"/></g>
    <g class="app a2"><rect x="42" y="306" width="100" height="54" rx="10"/><path d="M142 324h9v18h-9"/><path class="charge" d="M51 315h82v36H51z"/></g>
    <g class="app a3"><path class="onde o3" d="M262 336c28-30 72-30 100 0"/><path class="onde o2" d="M280 352c18-19 46-19 64 0"/><path class="onde o1" d="M296 367c9-9 23-9 32 0"/><circle class="ecran" cx="312" cy="382" r="6"/></g>`);
  const feuille = (x, y, r, k, c, n) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><g class="fe f${n}"><path d="M0 0C16-36 62-46 92-26 78 8 30 20 0 0Z" fill="${c}"/><path d="M4-1C30-14 56-22 82-24" fill="none" stroke="#0b6b57" stroke-opacity=".45" stroke-width="2"/></g></g>`;
  const bio = svg('vs-bio', `<g class="bulles"><circle class="b1" cx="84" cy="330" r="13"/><circle class="b2" cx="322" cy="318" r="19"/><circle class="b3" cx="296" cy="352" r="8"/><circle class="b4" cx="112" cy="300" r="7"/></g>
    <g class="plante"><path class="tige" pathLength="1" d="M200 312C196 250 214 206 202 150 197 122 200 96 206 72"/>
    ${feuille(200, 268, 0, 1, '#8be8b0', 1)}${feuille(203, 236, 206, .98, '#2dd4bf', 2)}${feuille(207, 198, -14, .92, '#5edc95', 3)}${feuille(204, 162, 214, .84, '#a7f3d0', 4)}${feuille(200, 126, -24, .72, '#2dd4bf', 5)}${feuille(206, 76, -78, .66, '#8be8b0', 6)}</g>
    <path d="M150 306h100v40a50 50 0 0 1-100 0z" fill="#fff"/><path d="M164 316v32a36 36 0 0 0 10 24" fill="none" stroke="#c8efe3" stroke-width="7" stroke-linecap="round"/><g class="capuchon"><path d="M-46-26h52a26 26 0 0 1 0 52h-52z" fill="#2dd4bf"/></g>`);
  return { edu, elec, bio };
}

function trio(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en); const { edu, elec, bio } = dessins();
  const V = [
    ['education', 'education', 'v-edu', edu, 'Éducation', 'Education', 'Logiciels, fournitures et offre pour les établissements.', 'Software and supplies for teachers, students and schools.', 'Voir la section Éducation', 'See the Education section',
      [['logiciels', 'Logiciels', 'Software'], ['fournitures', 'Fournitures', 'Supplies'], ['ecoles', 'Établissements', 'Schools']]],
    ['electronique', 'electronique', 'v-elec', elec, 'Électronique', 'Electronics', 'Accessoires informatiques, stockage, charge et réseau.', 'Computer accessories, storage, charging and networking.', 'Voir l\'électronique', 'See electronics'],
    ['bio', 'sante', 'v-bio', bio, 'Bio santé', 'Organic health', 'Produits naturels, compléments et conseils pour prendre soin de soi.', 'Natural products, supplements and tips to look after yourself.', 'Voir produits et astuces', 'See products and tips'],
  ];
  return `<section class="trio">
  <div class="wrap trio-tete"><h1>${tr('Éducation, électronique et bio santé en Côte d\'Ivoire', 'Education, electronics and organic health in Côte d\'Ivoire')}</h1><button type="button" class="trio-pause" data-pause aria-pressed="false" hidden>${tr('Arrêter les animations', 'Stop animations')}</button></div>
  <div class="volets">
${V.map(([k, s, cls, dessin, nf, ne, af, ae, lf, le, liens]) => `    ${liens ? `<div class="volet ${cls}">
      <a class="volet-tout" href="${PAGES[k][lang]}" aria-label="${tr(lf, le)}"></a>` : `<a class="volet ${cls}" href="${PAGES[k][lang]}">`}
      <div class="volet-fond" data-fond-de="${s}">${dessin}</div>
      <div class="volet-txt"><h2 data-reglage="${s}:titre">${tr(nf, ne)}</h2><p data-reglage="${s}:accroche">${tr(af, ae)}</p><div class="volet-liens">${liens ? liens.map(([c, f, e]) => `<a class="volet-lien" href="${PAGES[c][lang]}">${tr(f, e)}</a>`).join('') : `<span class="volet-lien">${tr(lf, le)}</span>`}</div></div>
    ${liens ? '</div>' : '</a>'}`).join('\n')}
  </div>
</section>`;
}

/** Formulaire de commentaire : publié seulement après validation dans l'espace admin. */
function commenter(section, lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  return `<section class="sec sec-tight" id="commenter">
  <div class="wrap narrow">
    <details class="pli-avis"><summary class="btn btn-line">${tr('Laisser un commentaire', 'Leave a comment')}</summary>
    <form class="card form-avis" data-commentaire="${section}">
      <label>${tr('Votre nom', 'Your name')}<input name="nom" maxlength="60" required autocomplete="name"></label>
      <label>${tr('Votre commentaire ou question', 'Your comment or question')}<textarea name="texte" maxlength="1000" rows="4" required></textarea></label>
      <div class="sr" aria-hidden="true"><label>Site<input name="site" tabindex="-1" autocomplete="off"></label></div>
      <p class="muted small">${tr('Publié après validation, avec votre nom. N\'écrivez ni numéro de téléphone ni information médicale.', 'Published after approval, with your name. Do not include phone numbers or medical information.')} <a href="${PAGES.privacy[lang]}">${tr('Confidentialité', 'Privacy')}</a></p>
      <button class="btn btn-gold" type="submit">${tr('Envoyer le commentaire', 'Send comment')}</button>
      <p role="status" data-etat></p>
    </form></details>
  </div>
</section>`;
}

function education(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const etab = OFFRES.find((o) => o.edition === 'etablissement');
  const rayon = (k) => { const u = UNIVERS.find((x) => x.key === k); return `<a class="rayon" href="${PAGES[k][lang]}"><span class="ic" aria-hidden="true">${u.ic}</span><h3>${u[lang][0]}</h3><p>${tr(...UNIVERS_COURT[k])}</p></a>`; };
  const body = `
<section class="hero hero-home">
  <div class="wrap hero-grid">
    <div class="hero-txt">
      <h1 class="hero-h1">${tr('Éducation : logiciels et fournitures scolaires', 'Education: software and school supplies')}</h1>
      <div class="portes" role="tablist" aria-label="${tr('Vous êtes', 'You are')}">
        <button type="button" role="tab" id="porte-ens" aria-controls="p-ens" aria-selected="true">${tr('Je suis enseignant', 'I am a teacher')}</button>
        <button type="button" role="tab" id="porte-etab" aria-controls="p-etab" aria-selected="false" tabindex="-1">${tr('Je dirige un établissement', 'I run a school')}</button>
      </div>
      <div class="porte" id="p-ens" role="tabpanel" aria-labelledby="porte-ens">
        <p class="promesse">${tr('Corrigez vos copies plus vite, même sans Internet.', 'Grade papers faster, even offline.')}</p>
        <p class="lead">${tr(`SknEDU-studio modifie vos sujets PDF et corrige vos copies sur votre ordinateur. Essai gratuit de 30 jours, puis dès ${price(offre('ens-3m').prix, 'fr')}.`, `SknEDU-studio edits your PDF worksheets and grades papers on your computer. 30-day free trial, then from ${price(offre('ens-3m').prix, 'en')}.`)}</p>
        <div class="cta">${dlBouton(lang)}<a class="lien-clair" href="${PAGES.download[lang]}">${tr('Autres systèmes', 'Other systems')}</a></div>
      </div>
      <div class="porte" id="p-etab" role="tabpanel" aria-labelledby="porte-etab">
        <p class="promesse">${tr(`Équipez vos enseignants pour ${price(etab.prix, 'fr')} par poste et par an.`, `Equip your teachers for ${price(etab.prix, 'en')} per seat per year.`)}</p>
        <p class="lead">${tr(`${etab.min} postes minimum. Fournitures et matériel informatique sur le même devis, paiement Wave ou MTN MoMo.`, `${etab.min} seats minimum. Supplies and IT equipment on the same quote, pay with Wave or MTN MoMo.`)}</p>
        <div class="cta"><a class="btn btn-gold btn-lg" href="${PAGES.ecoles[lang]}#simulateur">${tr('Demander un devis', 'Request a quote')}</a><a class="lien-clair" href="${PAGES.ecoles[lang]}">${tr('Voir l\'offre établissements', 'See the school offer')}</a></div>
      </div>
    </div>
    ${scenes(lang, etab)}
  </div>
</section>

<section class="sec sec-tight"><h2 class="sr-only">${tr('Les rubriques', 'Categories')}</h2><div class="wrap rayons">${rayon('logiciels')}${rayon('fournitures')}<a class="rayon" href="${PAGES.ecoles[lang]}"><span class="ic" aria-hidden="true">${picto('school')}</span><h3>${tr('Établissements', 'Schools')}</h3><p>${tr(`Licences dès ${etab.min} postes, fournitures et matériel sur un même devis`, `Licences from ${etab.min} seats, supplies and equipment on one quote`)}</p></a></div></section>

<div data-zone="section"></div>

<section class="sec">
  <div class="wrap spot">
    <div class="spot-img">${shot('correction', tr('SknEDU-studio : copie d\'élève corrigée avec des tampons', 'SknEDU-studio: a student\'s paper graded with stamps'), lang)}</div>
    <div class="spot-txt">
      <p class="kicker">${tr('Notre logiciel', 'Our software')}</p>
      <h2>${tr('SknEDU-studio, l\'éditeur PDF hors ligne des enseignants', 'SknEDU-studio, the offline PDF editor for teachers')}</h2>
      <ul class="checks">
        <li>${tr('Modifier un PDF dans sa police d\'origine, OCR des scans', 'Edit a PDF in its original font, OCR for scans')}</li>
        <li>${tr('Tampons, notes et relevé des notes, évaluations différenciées', 'Stamps, marks and grade summary, differentiated tests')}</li>
        <li>${tr('Conversions Word / Excel / PowerPoint', 'Word / Excel / PowerPoint conversions')}</li>
        <li>${tr('Fonctionne sans Internet, en français et en anglais', 'Works without Internet, in French and English')}</li>
        <li>${tr('Assistant IA : en ligne avec votre clé (Claude, ChatGPT, Gemini, Mistral), ou IA locale gratuite qui fonctionne <b>sans Internet</b>', 'AI assistant: online with your own key (Claude, ChatGPT, Gemini, Mistral), or a free local AI that works <b>without Internet</b>')}</li>
      </ul>
      <div class="cta">
        <a class="btn btn-gold" href="${PAGES.download[lang]}">${ICON.down} ${tr('Essai gratuit 30 jours', '30-day free trial')}</a>
        <a class="btn btn-line" href="${PAGES.logiciel[lang]}">${tr('En savoir plus', 'Learn more')}</a>
      </div>
    </div>
  </div>
</section>

${commenter('education', lang)}`;
  return layout({ lang, key: 'education', body,
    title: tr('Éducation : logiciels et fournitures | ZintaServices', 'Education: software and supplies | ZintaServices'),
    desc: tr('Logiciels pour enseignants et établissements, fournitures scolaires et de bureau. Commande par WhatsApp, paiement Wave ou MTN MoMo.', 'Software for teachers and schools, school and office supplies. Order on WhatsApp, pay with Wave or MTN MoMo.') });
}

/** Accueil : les cinq logiciels, avec leur prix. */
function bandeLogiciels(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const L = [
    ['sknedu-studio', '<img src="/img/logo-96.webp" width="40" height="40" alt="" loading="lazy">', 'SknEDU-studio', tr('Modifier les PDF et corriger les copies', 'Edit PDFs and mark papers'), tr(`dès ${price(offre('ens-3m').prix, 'fr')}`, `from ${price(offre('ens-3m').prix, 'en')}`)],
    ['sknia-detector', '🔎', 'SknIADetector', tr('Similitude et écriture IA d\'un mémoire', 'Similarity and AI writing in a thesis'), tr(`${price(PRIX_SKNIA, 'fr')} par an`, `${price(PRIX_SKNIA, 'en')} per year`)],
    ['vacations', '🧮', tr('Calculateur des vacations', 'Teaching hours calculator'), tr('Heures et paie des vacataires', 'Hours and pay for part-time teachers'), tr(`${price(PRIX_VACATIONS, 'fr')} par an`, `${price(PRIX_VACATIONS, 'en')} per year`)],
    ['suivi-financier', '💰', tr('Suivi financier', 'Financial tracker'), tr('Recettes, dépenses et scolarité', 'Income, expenses and tuition'), tr(`${price(5000, 'fr')}, une seule fois`, `${price(5000, 'en')}, one-time`)],
    ['sge', '🏫', 'SGE', tr('Gestion complète d\'un établissement', 'Complete school management'), tr(`${price(PRIX_SGE, 'fr')} par an`, `${price(PRIX_SGE, 'en')} per year`)],
  ];
  return `<section class="sec u-soft">
  <div class="wrap">
    <h2 class="h2c">${tr('Nos logiciels', 'Our software')}</h2>
    <ul class="logi">
${L.map(([id, ic, nom, quoi, prix]) => `      <li><a href="${PAGES.logiciels[lang]}#${id}"><span class="sw-ic" aria-hidden="true">${ic}</span><span class="logi-txt"><b>${nom}</b><span>${quoi}</span></span><span class="logi-prix">${prix}</span></a></li>`).join('\n')}
    </ul>
  </div>
</section>`;
}

function home(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const address = { '@type': 'PostalAddress', addressCountry: 'CI', ...(ADRESSE ? { streetAddress: ADRESSE } : {}) };
  const ld = { '@context': 'https://schema.org', '@type': 'Organization', name: VENDEUR, url: BASE + PAGES.home[lang], logo: `${BASE}/img/zinta-180.png`, email: EMAIL, telephone: PHONE.replace(/ /g, ''),
    founder: { '@type': 'Person', name: TITULAIRE }, address,
    contactPoint: [{ '@type': 'ContactPoint', telephone: PHONE.replace(/ /g, ''), contactType: 'customer service', availableLanguage: ['fr', 'en'] }] };
  const body = `
${trio(lang)}
<div data-zone="une"></div>
${bandeLogiciels(lang)}
<section class="sec sec-alt">
  <div class="wrap">
    <h2 class="h2c">${tr('Commander, c\'est simple', 'Ordering is simple')}</h2>
    ${howToOrder(lang)}
  </div>
</section>

<section class="sec">
  <div class="wrap">
    <h2 class="h2c">${tr('Pourquoi ZintaServices ?', 'Why ZintaServices?')}</h2>
    <div class="why">
      <div><span class="ic" aria-hidden="true">🧑‍🏫</span><h3>${tr('Conçu par un enseignant', 'Built by a teacher')}</h3><p>${tr('SknEDU-studio est développé par un enseignant en exercice, à partir des besoins réels de la classe : sujets, copies, évaluations.', 'SknEDU-studio is built by a practising teacher, from real classroom needs: worksheets, papers, tests.')}</p></div>
      <div><span class="ic" aria-hidden="true">💬</span><h3>${tr('Un contact direct', 'A direct contact')}</h3><p>${tr(`Une question, une liste, un devis : écrivez-nous sur WhatsApp au ${PHONE}.`, `A question, a list, a quote: message us on WhatsApp at ${PHONE}.`)}</p></div>
      <div><span class="ic" aria-hidden="true">📱</span><h3>${tr('Paiement Mobile Money', 'Mobile Money payment')}</h3><p>${tr('Wave ou MTN MoMo, sans carte bancaire, en francs CFA.', 'Wave or MTN MoMo, no bank card needed, in CFA francs.')}</p></div>
      <div><span class="ic" aria-hidden="true">🤝</span><h3>${tr('Des conseils honnêtes', 'Honest advice')}</h3><p>${tr('Nous vous indiquons ce qui est disponible et ce qui convient à votre besoin, avant toute commande.', 'We tell you what is available and what suits your needs, before you order.')}</p></div>
    </div>
  </div>
</section>
${temoignages(lang)}
<section class="band">
  <div class="wrap band-row">
    <div><h2>${tr('Une liste, une question, un devis ?', 'A list, a question, a quote?')}</h2><p>${tr('Envoyez-nous votre demande : nous vous répondons rapidement.', 'Send us your request: we will get back to you quickly.')}</p></div>
    <div class="cta"><a class="btn btn-gold btn-lg" href="https://wa.me/${WA}" rel="noopener">${ICON.wa} WhatsApp</a><a class="btn btn-ghost btn-lg" href="mailto:${EMAIL}">${ICON.mail} E-mail</a></div>
  </div>
</section>`;
  return layout({ lang, key: 'home', body,
    title: tr('Éducation, électronique, bio santé | ZintaServices', 'Education, electronics, health | ZintaServices'),
    desc: tr(`Logiciels pédagogiques (SknEDU-studio : essai gratuit 30 jours), fournitures scolaires, électronique, bio et compléments. Un panier, Wave ou MTN MoMo.`, `Teaching software (SknEDU-studio: 30-day free trial), school supplies, electronics, organic products and supplements. One cart, Wave or MTN MoMo.`),
    head: `<script type="application/ld+json">${JSON.stringify(ld)}</script>\n` });
}

// ------------------------------------------------------------------ Offre établissements
function ecoles(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const etab = OFFRES.find((o) => o.edition === 'etablissement');
  const devisFr = 'Bonjour ZintaServices, je souhaite un devis pour mon établissement.\nÉtablissement : \nVille : \nNombre de postes SknEDU-studio : \nFournitures / matériel informatique : ';
  const devisEn = 'Hello ZintaServices, I would like a quote for my school.\nSchool: \nTown: \nNumber of SknEDU-studio seats: \nSupplies / IT equipment: ';
  const devis = tr(devisFr, devisEn);
  const ex = [10, 25, 50].map((n) => `<li><span>${n} ${tr('postes', 'seats')}</span><b>${price(etab.prix * n, lang)}</b><small>${tr('par an', 'per year')}</small></li>`).join('');
  const body = `${pageHead(tr('Pour les établissements', 'For schools'), tr('Équipez vos enseignants avec SknEDU-studio et commandez fournitures et matériel informatique chez un seul interlocuteur, avec un devis clair et un paiement en Mobile Money.', 'Equip your teachers with SknEDU-studio and order supplies and IT equipment from a single contact, with a clear quote and Mobile Money payment.'), { dessin: dessins().edu })}
<section class="sec sec-alt" id="simulateur">
  <div class="wrap">
    <h2 class="h2c">${tr('Simulateur et devis', 'Quote calculator')}</h2>
    <p class="lead-c">${tr('Indiquez le nombre de postes et d\'enseignants : le prix et le temps gagné s\'affichent aussitôt, et le devis est prêt à imprimer ou à enregistrer en PDF.', 'Enter the number of seats and teachers: the price and the time saved appear at once, and the quote is ready to print or save as PDF.')}</p>
    <div class="simu" data-simu data-prix="${etab.prix}" data-min="${etab.min}" data-wa="${WA}" data-vendeur="${esc(VENDEUR)}" data-email="${esc(EMAIL)}" data-tel="${esc(PHONE)}">
      <form class="form simu-form" novalidate>
        <fieldset>
          <legend>${tr('Votre établissement', 'Your school')}</legend>
          <label>${tr(`Postes équipés (ordinateurs, ${etab.min} minimum)`, `Equipped seats (computers, ${etab.min} minimum)`)}<input name="postes" type="number" inputmode="numeric" min="1" max="5000" value="${etab.min}"></label>
          <label>${tr('Enseignants qui l\'utiliseront', 'Teachers who will use it')}<input name="ens" type="number" inputmode="numeric" min="1" max="5000" value="20"></label>
          <label class="full">${tr('Heures gagnées par enseignant et par semaine (votre estimation)', 'Hours saved per teacher per week (your estimate)')}<input name="heures" type="number" inputmode="decimal" min="0" max="40" step="0.5" value="1"></label>
          <label>${tr('Nom de l\'établissement', 'School name')}<input name="nom" autocomplete="organization" maxlength="120"></label>
          <label>${tr('Ville', 'Town')}<input name="ville" autocomplete="address-level2" maxlength="80"></label>
        </fieldset>
      </form>
      <div class="simu-out" aria-live="polite">
        <div class="simu-kpis">
          <div><span>${tr('Total par an', 'Total per year')}</span><b data-out="total">—</b></div>
          <div><span>${tr('Par enseignant et par mois', 'Per teacher per month')}</span><b data-out="mois">—</b></div>
          <div><span>${tr('Heures gagnées par an', 'Hours saved per year')}</span><b data-out="heures">—</b></div>
        </div>
        <p class="simu-note" data-out="note"></p>
        <div class="cta">
          <button type="button" class="btn btn-gold" data-simu-print>${tr('Imprimer ou enregistrer le devis en PDF', 'Print or save the quote as PDF')}</button>
          <button type="button" class="btn btn-line" data-simu-wa>${ICON.wa} ${tr('Envoyer sur WhatsApp', 'Send on WhatsApp')}</button>
        </div>
        <p class="sw-meta">${tr('Les heures gagnées sont votre propre estimation, sur 32 semaines de cours par an. Rien n\'est envoyé tant que vous ne cliquez pas sur WhatsApp.', 'Hours saved are your own estimate, over 32 teaching weeks a year. Nothing is sent until you click WhatsApp.')}</p>
      </div>
      <article class="devis" id="devis" hidden>
        <header class="devis-head"><div><b>${esc(VENDEUR)}</b><br>${esc(PHONE)} · ${esc(EMAIL)}<br>zintaservices.com</div><div class="devis-ref"><b>${tr('DEVIS ESTIMATIF', 'ESTIMATE')}</b><br><span data-out="ref"></span><br><span data-out="date"></span></div></header>
        <p><b>${tr('Client', 'Customer')} :</b> <span data-out="client"></span></p>
        <table><thead><tr><th>${tr('Désignation', 'Item')}</th><th>${tr('Quantité', 'Quantity')}</th><th>${tr('Prix unitaire', 'Unit price')}</th><th>${tr('Montant', 'Amount')}</th></tr></thead>
        <tbody><tr><td>${tr('Licence SknEDU-studio Établissement — 1 an par poste (mises à jour, support prioritaire et formation inclus)', 'SknEDU-studio School licence — 1 year per seat (updates, priority support and training included)')}</td><td data-out="qte"></td><td data-out="pu"></td><td data-out="montant"></td></tr></tbody>
        <tfoot><tr><th colspan="3">${tr('Total (FCFA)', 'Total (FCFA)')}</th><th data-out="total2"></th></tr></tfoot></table>
        <p>${tr('Devis valable 30 jours. Paiement par Wave ou MTN Mobile Money ; la licence est émise après réception du paiement.', 'Quote valid for 30 days. Payment by Wave or MTN Mobile Money; the licence is issued once payment is received.')}</p>
        <div class="devis-sign"><div>${tr('Pour', 'For')} ${esc(VENDEUR)}</div><div>${tr('Bon pour accord — date, nom, signature et cachet du client', 'Approved — customer date, name, signature and stamp')}</div></div>
      </article>
    </div>
  </div>
</section>
<section class="sec">
  <div class="wrap">
    <h2 class="h2c">${tr('L\'offre en un coup d\'œil', 'The offer at a glance')}</h2>
    <div class="ucards offre">
      <article class="ucard u-soft">
        <span class="ucard-ic" aria-hidden="true"><img src="/img/logo-96.webp" width="48" height="48" alt="" loading="lazy"></span>
        <h3><a href="${PAGES.pricing[lang]}">${tr('Licences SknEDU-studio', 'SknEDU-studio licences')}</a></h3>
        <p>${tr(`<b>${price(etab.prix, 'fr')} par poste et par an</b>, ${etab.min} postes minimum. Un poste est un ordinateur sur lequel SknEDU-studio est activé. Toutes les fonctions Premium, l'administration des postes, le nom de l'établissement dans l'application, le support prioritaire et la formation.`, `<b>${price(etab.prix, 'en')} per seat per year</b>, ${etab.min} seats minimum. A seat is one computer on which SknEDU-studio is activated. All Premium features, workstation administration, your school's name in the app, priority support and training.`)}</p>
        <ul class="durations">${ex}</ul>
      </article>
      <article class="ucard u-four">
        <span class="ucard-ic" aria-hidden="true">✏️</span>
        <h3><a href="${PAGES.fournitures[lang]}">${tr('Fournitures en quantité', 'Supplies in bulk')}</a></h3>
        <p>${tr('Fournitures de classe et de bureau pour l\'administration et les enseignants : envoyez la liste et les quantités, nous vous adressons un devis.', 'Classroom and office supplies for staff and teachers: send the list and quantities and we will send you a quote.')}</p>
      </article>
      <article class="ucard u-elec">
        <span class="ucard-ic" aria-hidden="true">💻</span>
        <h3><a href="${PAGES.electronique[lang]}">${tr('Matériel informatique', 'IT equipment')}</a></h3>
        <p>${tr('Ordinateurs, accessoires, stockage, onduleurs, impression et réseau pour la salle informatique ou la classe connectée, selon disponibilité.', 'Computers, accessories, storage, UPS units, printing and networking for the computer room or connected classroom, subject to availability.')}</p>
      </article>
    </div>
  </div>
</section>

<section class="sec sec-alt">
  <div class="wrap">
    <h2 class="h2c">${tr('Comment se passe un équipement', 'How it works')}</h2>
    <ol class="steps steps4">
      <li><h3>${tr('Essayez', 'Try')}</h3><p>${tr('Installez SknEDU-studio sur quelques postes : l\'essai gratuit de 30 jours donne accès à toutes les fonctions.', 'Install SknEDU-studio on a few computers: the 30-day free trial includes every feature.')}</p></li>
      <li><h3>${tr('Recevez un devis', 'Get a quote')}</h3><p>${tr('Indiquez le nombre de postes et, si besoin, vos fournitures et votre matériel : vous recevez un devis détaillé.', 'Tell us how many seats you need and, if relevant, your supplies and equipment: you receive a detailed quote.')}</p></li>
      <li><h3>${tr('Payez', 'Pay')}</h3><p>${tr('Par Wave ou MTN MoMo, en francs CFA. Facture sur demande.', 'By Wave or MTN MoMo, in CFA francs. Invoice on request.')}</p></li>
      <li><h3>${tr('Démarrez', 'Get started')}</h3><p>${tr('Vous recevez les clés de licence ; nous vous accompagnons pour l\'activation et formons vos enseignants.', 'You receive the licence keys; we help you activate them and train your teachers.')}</p></li>
    </ol>
  </div>
</section>

<section class="sec" id="licence">
  <div class="wrap prose">
    <h2>${tr('Un logiciel libre : que payez-vous ?', 'Free software: what are you paying for?')}</h2>
    <p>${tr(`Le code source de SknEDU-studio est public et libre, sous licence <a href="https://www.gnu.org/licenses/agpl-3.0.html" rel="noopener">GNU AGPL-3.0</a> : chacun peut le consulter sur <a href="${REPO}" rel="noopener">GitHub</a>. C'est une garantie de transparence pour votre établissement.`, `SknEDU-studio's source code is public and free, under the <a href="https://www.gnu.org/licenses/agpl-3.0.html" rel="noopener">GNU AGPL-3.0</a> licence: anyone can read it on <a href="${REPO}" rel="noopener">GitHub</a>. That is a guarantee of transparency for your school.`)}</p>
    <p>${tr('La version gratuite (lire, annoter, noter les copies, organiser les pages, diaporama) reste utilisable sans limite de durée. Une licence payante vous donne en plus :', 'The free version (read, annotate, mark papers, organise pages, slideshow) remains usable with no time limit. A paid licence adds:')}</p>
    <ul class="checks">
      <li>${tr('les fonctions Premium : modifier le texte d\'origine, OCR, conversions Office, assistant IA, correction de copies, évaluations différenciées, classe connectée…', 'Premium features: edit the original text, OCR, Office conversions, AI assistant, grading, differentiated tests, connected classroom…')}</li>
      <li>${tr('des installateurs prêts à l\'emploi et les mises à jour, avec une clé de licence activée en un clic', 'ready-to-use installers and updates, with a licence key activated in one click')}</li>
      <li>${tr('pour l\'édition Établissement : l\'administration des postes, le nom de l\'établissement dans l\'application, le support prioritaire et la formation', 'for the School edition: workstation administration, your school\'s name in the app, priority support and training')}</li>
    </ul>
    <p><a href="${PAGES.pricing[lang]}">${tr('Comparer les éditions et les tarifs', 'Compare editions and pricing')} →</a></p>
  </div>
</section>
${temoignages(lang)}
<section class="band">
  <div class="wrap band-row">
    <div><h2>${tr('Demander un devis', 'Request a quote')}</h2><p>${tr('Le message est prérempli : complétez le nom de l\'établissement, la ville et le nombre de postes.', 'The message is pre-filled: add your school\'s name, town and number of seats.')}</p></div>
    <div class="cta">
      <a class="btn btn-gold btn-lg" href="https://wa.me/${WA}?text=${encodeURIComponent(devis)}" rel="noopener">${ICON.wa} WhatsApp</a>
      <a class="btn btn-ghost btn-lg" href="mailto:${EMAIL}?subject=${encodeURIComponent(tr('Devis établissement', 'School quote'))}&amp;body=${encodeURIComponent(devis)}">${ICON.mail} E-mail</a>
      <a class="btn btn-ghost btn-lg" href="${PAGES.order[lang]}?offre=etab-1a">${tr('Commander directement', 'Order directly')}</a>
    </div>
  </div>
</section>`;
  return layout({ lang, key: 'ecoles', body,
    title: tr('Offre établissements : logiciel, fournitures et matériel', 'School offer: software, supplies and equipment | ZintaServices'),
    desc: tr(`SknEDU-studio pour votre école : ${price(etab.prix, 'fr')} par poste et par an (${etab.min} postes minimum), support et formation inclus. Fournitures et matériel sur devis.`, `SknEDU-studio for your school: ${price(etab.prix, 'en')} per seat per year (${etab.min} seats minimum), support and training included. Supplies and equipment on quote.`) });
}

// ------------------------------------------------------------------ SknIADetector (logiciel local, publié sur GitHub)
/** Fiche Google (schema.org) d'un logiciel ; prix en FCFA (XOF). */
function appLd(lang, { name, desc, cat = 'EducationalApplication', os, url, prix, version, download }) {
  const ld = { '@type': 'SoftwareApplication', name, description: desc, applicationCategory: cat, url,
    publisher: { '@type': 'Organization', name: VENDEUR, url: BASE + '/' } };
  if (os) ld.operatingSystem = os;
  if (version) ld.softwareVersion = version;
  if (download) ld.downloadUrl = download;
  if (prix != null) ld.offers = { '@type': 'Offer', price: String(prix), priceCurrency: 'XOF' };
  return ld;
}
const ldScript = (o) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...o }).replace(/</g, '\\u003c')}</script>\n`;
const PRIX_SKNIA = 3000, ESSAI_SKNIA = 15, PRIX_VACATIONS = 5000, PRIX_SGE = 99000;
const dlBouton = (lang, cls = 'btn btn-gold btn-lg') => {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const f = (k) => dlFile('sknedu-studio', k);
  const wa = `https://wa.me/${WA}?text=${encodeURIComponent(tr('Bonjour, envoyez-moi le lien de téléchargement de SknEDU-studio pour mon ordinateur.', 'Hello, please send me the SknEDU-studio download link for my computer.'))}`;
  return `<a class="${cls}" href="${f('win-setup').url}" data-dl-os data-mac="${PAGES.download[lang]}" data-linux="${f('linux').url}" data-mobile="${wa}" data-l-mac="${tr('Télécharger pour macOS', 'Download for macOS')}" data-l-linux="${tr('Télécharger pour Linux', 'Download for Linux')} (.AppImage, ${size(f('linux').taille, lang)})" data-l-mobile="${tr('Recevoir le lien par WhatsApp', 'Get the link on WhatsApp')}">${ICON.down} <span>${tr('Télécharger pour Windows', 'Download for Windows')} (.exe, ${size(f('win-setup').taille, lang)})</span></a>`;
};
const waCommande = (lang, fr, en) => `https://wa.me/${WA}?text=${encodeURIComponent(lang === 'fr' ? fr : en)}`;
const SKNIA = { v: DL['sknia-detector'].version };
function sknia(lang) {
  const win = dlFile('sknia-detector', 'win-zip');
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
  const table = (head, rows) => `<div class="table-wrap"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const feats = [
    ['📄', tr('Formats', 'Formats'), tr('Word (.docx), PDF, LaTeX (projet .zip compris), Google Docs partagé et texte. Jusqu\'à 1 500 pages.', 'Word (.docx), PDF, LaTeX (including a .zip project), shared Google Docs and plain text. Up to 1,500 pages.')],
    ['🔎', tr('Similitude', 'Similarity'), tr('Comparaison avec vos documents de référence, Wikipédia (français et anglais), les résumés de HAL, d\'OpenAlex et de theses.fr. Copier-coller et reformulations légères.', 'Compared with your own reference documents, Wikipedia (French and English), and abstracts from HAL, OpenAlex and theses.fr. Finds copy-paste and light rewording.')],
    ['🌍', tr('Traductions et paraphrases', 'Translations and paraphrases'), tr('Un modèle multilingue, qui tourne sur l\'ordinateur, compare les phrases par leur sens et repère une phrase traduite de l\'anglais.', 'A multilingual model, running on the computer, compares sentences by meaning and finds a sentence translated from English.')],
    ['🤖', tr('Marques d\'écriture IA', 'Signs of AI writing'), tr('Un modèle de style désigne les passages à relire, chapitre par chapitre, et signale un chapitre dont l\'écriture tranche sur le reste.', 'A style model points to passages worth rereading, chapter by chapter, and flags a chapter whose writing stands out from the rest.')],
    ['📚', tr('Références vérifiées', 'Checked references'), tr('Chaque référence est recherchée dans Crossref, HAL, OpenLibrary et doi.org. Références introuvables, DOI inexistants et citations absentes de la bibliographie sont signalés.', 'Each reference is looked up in Crossref, HAL, OpenLibrary and doi.org. Missing references, non-existent DOIs and citations absent from the bibliography are flagged.')],
    ['🚦', tr('Bilan selon le CAMES', 'Report against the CAMES threshold'), tr('Le taux est comparé au seuil de 20 % du CAMES (cible 10 %). Le bilan passe au vert, au jaune ou au rouge, avec les passages à citer ou à reformuler en premier.', 'The rate is compared with the CAMES 20% threshold (10% target). The report turns green, yellow or red and lists the passages to cite or rephrase first.')],
  ];
  const cards = feats.map(([ic, h, p]) => `<article class="ucard u-soft"><span class="ucard-ic" aria-hidden="true">${ic}</span><h3>${h}</h3><p>${p}</p></article>`).join('\n      ');
  const body = `${pageHead('SknIADetector', tr(`Un logiciel à installer sur votre ordinateur (${num(PRIX_SKNIA, 'fr')} FCFA par an, ${ESSAI_SKNIA} jours d'essai gratuit en ligne) pour mesurer le taux de similitude et repérer les marques d'écriture IA dans un mémoire ou une thèse, avant le dépôt. Vos documents ne quittent pas votre machine.`, `A program you install on your computer (${num(PRIX_SKNIA, 'en')} FCFA per year, ${ESSAI_SKNIA}-day free online trial) to measure the similarity rate and spot signs of AI writing in a dissertation or thesis before you submit it. Your documents never leave your machine.`), { dessin: dessins().edu })}
<section class="sec">
  <div class="wrap">
    <div class="cta">
      <a class="btn btn-gold btn-lg" href="${win.url}"${onZinta(win) ? '' : ' rel="noopener"'}>${ICON.down} ${tr(`Télécharger pour Windows (${size(win.taille, 'fr')})`, `Download for Windows (${size(win.taille, 'en')})`)}</a>
      <button type="button" class="btn btn-line btn-lg" data-panier-ajout data-id="logiciel:sknia-detector" data-nom="${esc(tr('SknIADetector — licence 1 an', 'SknIADetector — 1-year licence'))}" data-prix="${PRIX_SKNIA}">🛒 ${tr('Ajouter au panier', 'Add to cart')}</button>
    </div>
    <p><strong>${tr(`${num(PRIX_SKNIA, 'fr')} FCFA par an, avec ${ESSAI_SKNIA} jours d'essai gratuit, en ligne uniquement.`, `${num(PRIX_SKNIA, 'en')} FCFA per year, with a ${ESSAI_SKNIA}-day free trial, online only.`)}</strong> ${tr('Paiement Wave ou MTN MoMo.', 'Pay with Wave or MTN MoMo.')}</p>
    <p>${tr(`Version ${SKNIA.v}. La version Windows ne demande aucune installation : décompressez l'archive puis double-cliquez sur « Lancer SknIADetector.cmd ». Pour macOS ou Linux, écrivez-nous.`, `Version ${SKNIA.v}. The Windows version needs no installation: unzip the archive, then double-click “Lancer SknIADetector.cmd”. For macOS or Linux, contact us.`)}</p>
    <h2 class="h2c">${tr('Ce qu\'il fait', 'What it does')}</h2>
    <div class="ucards trois">
      ${cards}
    </div>
  </div>
</section>

<section class="sec sec-alt">
  <div class="wrap prose">
    <h2>${tr('Résultats mesurés', 'Measured results')}</h2>
    <p>${tr('Mesures faites sur 166 résumés humains en français publiés sur HAL entre 2005 et 2019, 60 résumés rédigés par deux modèles d\'IA, 142 thèses bilingues de theses.fr et 60 références bibliographiques. Le détail et les scripts sont publiés avec le logiciel.', 'Measured on 166 human-written French abstracts published on HAL between 2005 and 2019, 60 abstracts written by two AI models, 142 bilingual theses from theses.fr and 60 bibliographic references. The details and scripts are published with the software.')}</p>
    ${table([tr('Mesure', 'Measure'), tr('Résultat', 'Result')], [
      row(tr('Copier-coller : mots copiés retrouvés', 'Copy-paste: copied words found'), tr('94,8 %', '94.8%')),
      row(tr('Copie retouchée : mots copiés retrouvés', 'Reworded copy: copied words found'), tr('57 à 60 %', '57 to 60%')),
      row(tr('Phrases traduites retrouvées (fausses alertes 0,15 %)', 'Translated sentences found (false alarms 0.15%)'), tr('66 %', '66%')),
      row(tr('Références inventées signalées', 'Invented references flagged'), tr('30 sur 30', '30 of 30')),
      row(tr('Vraies références confirmées', 'Real references confirmed'), tr('29 sur 30', '29 of 30')),
      row(tr('Chapitres rédigés par IA repérés (humains signalés à tort 1,6 %)', 'AI-written chapters found (human chapters wrongly flagged 1.6%)'), tr('88 %', '88%')),
      row(tr('Textes IA repérés (humains signalés à tort environ 5 %)', 'AI texts found (human texts wrongly flagged about 5%)'), tr('environ 35 %', 'about 35%')),
    ])}
    <h2>${tr('Limites', 'Limits')}</h2>
    <ul class="checks limites">
      <li>${tr('Le taux IA désigne des passages à relire ; il ne prouve rien. Aucune décision disciplinaire ne devrait reposer sur ce taux. Il n\'est calculé que pour un texte en français d\'au moins 150 mots.', 'The AI rate points to passages worth rereading; it proves nothing. No disciplinary decision should rest on it. It is only computed for French text of at least 150 words.')}</li>
      <li>${tr('La similitude n\'est mesurée que sur les sources consultées. Les bases privées de Compilatio ou de Turnitin, les mémoires non publiés et les articles payants ne sont pas couverts : un taux bas ici ne garantit pas un taux bas sur la plateforme de votre établissement.', 'Similarity is only measured against the sources consulted. The private databases of Compilatio or Turnitin, unpublished dissertations and paywalled articles are not covered: a low rate here does not guarantee a low rate on your institution\'s platform.')}</li>
      <li>${tr('Le seuil de 20 % vient du Guide d\'évaluation des enseignants-chercheurs et chercheurs (GEE-CC) 2024-2028 du CAMES. Le CAMES ne fixe aucun seuil pour le texte généré par IA.', 'The 20% threshold comes from the CAMES evaluation guide for teacher-researchers (GEE-CC) 2024-2028. CAMES sets no threshold for AI-generated text.')}</li>
      <li>${tr('Le logiciel propose de citer ou de reformuler en gardant la référence. Il n\'aide pas à tromper un détecteur.', 'The software suggests citing or rephrasing while keeping the reference. It does not help anyone fool a detector.')}</li>
    </ul>
  </div>
</section>

<section class="sec">
  <div class="wrap">
    <h2 class="h2c">${tr('Installation sous Windows', 'Installing on Windows')}</h2>
    <ol class="steps steps4">
      <li><h3>${tr('Téléchargez', 'Download')}</h3><p>${tr('Téléchargez la version Windows, puis décompressez-la (clic droit, « Extraire tout »).', 'Download the Windows version, then unzip it (right-click, “Extract All”).')}</p></li>
      <li><h3>${tr('Lancez', 'Launch')}</h3><p>${tr('Double-cliquez sur « Lancer SknIADetector.cmd » : l\'interface s\'ouvre dans votre navigateur. Si SmartScreen s\'affiche, choisissez « Informations complémentaires » puis « Exécuter quand même ».', 'Double-click “Lancer SknIADetector.cmd”: the interface opens in your browser. If SmartScreen appears, choose “More info”, then “Run anyway”.')}</p></li>
      <li><h3>${tr('Analysez', 'Analyse')}</h3><p>${tr('Déposez votre document. Le bilan s\'affiche à la fin de l\'analyse, avec le rapport détaillé.', 'Drop in your document. The report appears when the analysis finishes, with the detailed results.')}</p></li>
      <li><h3>${tr('Activez votre licence', 'Activate your licence')}</h3><p>${tr('Après l\'essai, envoyez-nous sur WhatsApp le code affiché dans l\'encadré « Licence », puis collez-y la clé reçue après paiement.', 'After the trial, send us on WhatsApp the code shown in the “Licence” box, then paste in the key you receive after payment.')}</p></li>
    </ol>
    <div class="prose">
      <h2>${tr('Confidentialité', 'Privacy')}</h2>
      <p>${tr('L\'analyse se fait sur votre ordinateur. Si vous activez la recherche web, seuls des extraits de phrases sont envoyés à Wikipédia, HAL, OpenAlex et theses.fr, et les références de la bibliographie à Crossref, HAL, OpenLibrary et doi.org. Les rapports sont effacés au bout de 30 jours. Pendant l\'essai, le logiciel envoie à notre serveur de licences son nom, le code de votre ordinateur et un nombre aléatoire, jamais vos documents. Avec une licence, cette vérification se fait sans Internet.', 'The analysis runs on your computer. If you turn on web search, only sentence extracts are sent to Wikipedia, HAL, OpenAlex and theses.fr, and bibliography references to Crossref, HAL, OpenLibrary and doi.org. Reports are deleted after 30 days. During the trial, the software sends our licence server its name, your computer\'s code and a random number, never your documents. With a licence, this check works without Internet.')}</p>
    </div>
  </div>
</section>`;
  const ldSknia = appLd(lang, { name: 'SknIADetector', os: 'Windows 10, Windows 11', prix: PRIX_SKNIA, version: SKNIA.v,
    desc: tr('Vérifie un mémoire ou une thèse : taux de similitude et marques d\'écriture IA.', 'Checks a dissertation or thesis: similarity rate and signs of AI writing.'),
    url: BASE + PAGES.sknia[lang], download: dlFile('sknia-detector', 'win-zip').url });
  return layout({ lang, key: 'sknia', body, head: ldScript(ldSknia),
    title: tr('SknIADetector : taux de similitude et marques d\'écriture IA | ZintaServices', 'SknIADetector: similarity rate and signs of AI writing | ZintaServices'),
    desc: tr('Vérifiez un mémoire ou une thèse avant le dépôt : similitude, références, écriture IA, seuil de 20 % du CAMES. Essai gratuit 15 jours, en ligne uniquement.', 'Check a thesis before submission: similarity, references, signs of AI writing, report against the CAMES 20% threshold. 15-day free trial, online only.') });
}

// ------------------------------------------------------------------ Logiciels (catalogue et téléchargements)
const VACATIONS = 'https://vacations.zintaservices.com/';
// Démonstration du Suivi financier : fichier statique produit par tools/suivi-financier-demo.js (CSP propre dans _headers)
const SUIVI_DEMO = '/logiciels/suivi-financier/demo/';
// Application en un seul fichier (scripts et styles en ligne) : aucune connexion sauf les statistiques de visites Cloudflare (comme le reste du site), aucun envoi de formulaire, pas d'intégration ailleurs
const SUIVI_DEMO_CSP = "default-src 'none'; script-src 'unsafe-inline' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; style-src 'unsafe-inline'; img-src data:; frame-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'";
function logiciels(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const btn = (f, label, primary) => `<a class="btn ${primary ? 'btn-gold' : 'btn-line'} dl" href="${f.url}"${onZinta(f) ? '' : ' rel="noopener"'}>${ICON.down} <span>${label}</span><small class="dl-meta">${esc(f.nom)} — ${size(f.taille, lang)}</small></a>`;
  const meta = (id) => `<p class="sw-meta">${tr('Version', 'Version')} <b>${esc(DL[id].version)}</b> — ${tr('publiée le', 'released on')} ${day(DL[id].date, lang)}</p>`;
  const ajout = (id, nom, prix) => (AJOUTS[lang].push({ t: nom, d: price(prix, lang), u: PAGES.logiciels[lang], s: 'logiciels', a: { id: 'logiciel:' + id, nom, prix } }), `<button type="button" class="btn btn-line" data-panier-ajout data-id="logiciel:${id}" data-nom="${esc(nom)}" data-prix="${prix}">🛒 ${tr('Ajouter au panier', 'Add to cart')}</button>`);
  const card = ({ id, ic, name, prix, par, tags, text, dls, links }) => `<article class="sw card" id="${id}">
      <div class="sw-head"><span class="sw-ic" aria-hidden="true">${ic}</span><div><h2>${name}</h2><p class="sw-tags">${tags.map((t) => `<span class="tag tag-p">${t}</span>`).join(' ')}</p></div><p class="sw-prix"><b>${prix}</b><small>${par}</small></p></div>
      <p>${text}</p>
      ${dls}
      <p class="sw-links">${links.map(([href, label]) => `<a href="${href}">${label}</a>`).join(' · ')}</p>
    </article>`;
  const S = (cle) => dlFile('sknedu-studio', cle); const I = (cle) => dlFile('sknia-detector', cle);
  const cards = [
    card({ id: 'sknedu-studio', ic: '<img src="/img/logo-96.webp" width="48" height="48" alt="">', name: 'SknEDU-studio',
      prix: tr(`dès ${price(offre('ens-3m').prix, 'fr')}`, `from ${price(offre('ens-3m').prix, 'en')}`), par: tr('pour 3 mois', 'for 3 months'),
      tags: [tr('Essai gratuit 30 jours', '30-day free trial'), 'Windows · macOS · Linux'],
      text: tr('L\'éditeur PDF hors ligne des enseignants : modifier les sujets dans leur police d\'origine, corriger les copies, OCR, conversions Word / Excel / PowerPoint, assistant IA.', 'The offline PDF editor for teachers: edit worksheets in their original font, grade papers, OCR, Word / Excel / PowerPoint conversions, AI assistant.'),
      dls: `${meta('sknedu-studio')}
      <div class="sw-dls">${dlBouton(lang, 'btn btn-gold')}<a class="btn btn-line" href="${PAGES.pricing[lang]}">${ICON.cart} ${tr('Choisir une offre', 'Choose a plan')}</a></div>
      <details class="autres"><summary>${tr('Autres systèmes et fichiers', 'Other systems and files')}</summary><div class="sw-dls">${btn(S('win-setup'), tr('Windows — installateur', 'Windows — installer'))}${btn(S('win-zip'), tr('Windows — sans installation', 'Windows — no install'))}${btn(S('mac-arm'), 'macOS Apple Silicon')}${btn(S('mac-x64'), 'macOS Intel')}${btn(S('linux'), 'Linux AppImage')}</div></details>`,
      links: [[PAGES.download[lang], tr('Guide d\'installation', 'Installation guide')], [PAGES.pricing[lang], tr('Tarifs', 'Pricing')], [PAGES.logiciel[lang], tr('Présentation', 'Overview')]] }),
    card({ id: 'sknia-detector', ic: '🔎', name: 'SknIADetector',
      prix: price(PRIX_SKNIA, lang), par: tr('par an', 'per year'),
      tags: [tr(`Essai gratuit ${ESSAI_SKNIA} jours, en ligne uniquement`, `${ESSAI_SKNIA}-day free trial, online only`), 'Windows'],
      text: tr('Mesure le taux de similitude et repère les marques d\'écriture IA dans un mémoire ou une thèse avant le dépôt, avec un bilan selon le seuil de 20 % du CAMES. L\'analyse se fait sur votre ordinateur.', 'Measures the similarity rate and spots signs of AI writing in a dissertation or thesis before submission, with a report against the CAMES 20% threshold. The analysis runs on your computer.'),
      dls: `${meta('sknia-detector')}
      <div class="sw-dls"><a class="btn btn-gold" href="${I('win-zip').url}"${onZinta(I('win-zip')) ? '' : ' rel="noopener"'}>${ICON.down} ${tr('Télécharger pour Windows', 'Download for Windows')} (.zip, ${size(I('win-zip').taille, lang)})</a>${ajout('sknia-detector', tr('SknIADetector — licence 1 an', 'SknIADetector — 1-year licence'), PRIX_SKNIA)}</div>`,
      links: [[PAGES.sknia[lang], tr('Présentation et installation', 'Overview and installation')]] }),
    card({ id: 'vacations', ic: '🧮', name: tr('Calculateur des vacations', 'Teaching hours calculator'),
      prix: price(PRIX_VACATIONS, lang), par: tr('par école et par an', 'per school per year'),
      tags: [tr('Application en ligne', 'Web app'), tr('Fonctionne hors connexion', 'Works offline')],
      text: tr('Calcule automatiquement les vacations des enseignants d\'un établissement. Rien à télécharger : l\'application s\'ouvre dans le navigateur, et Chrome ou Edge proposent de l\'installer sur l\'ordinateur pour l\'utiliser hors connexion.', 'Automatically calculates the extra teaching hours paid to a school\'s teachers. Nothing to download: the app opens in the browser, and Chrome or Edge offer to install it on the computer to use it offline.'),
      dls: `<div class="sw-dls"><a class="btn btn-gold" href="${VACATIONS}" rel="noopener">${tr('Ouvrir l\'application', 'Open the app')}</a>${ajout('calculateur-vacations', tr('Calculateur des vacations — 1 an, par école', 'Teaching hours calculator — 1 year, per school'), PRIX_VACATIONS)}</div>
      <p class="sw-meta">${tr('Paiement Wave ou MTN MoMo.', 'Pay with Wave or MTN MoMo.')}</p>`,
      links: [[PAGES.contact[lang], tr('Mise en place pour votre établissement', 'Set-up for your school')]] }),
    card({ id: 'suivi-financier', ic: '💰', name: tr('Suivi financier', 'Financial tracker'),
      prix: price(5000, lang), par: tr('une seule fois', 'one-time payment'),
      tags: [tr('Fonctionne dans le navigateur', 'Runs in the browser')],
      text: tr('Suivez les recettes, les dépenses et la scolarité de votre établissement en FCFA : caisse, effectifs et tarif par classe, reste à encaisser, sauvegardes et export CSV. Un seul fichier, sans installation ; les données restent sur votre ordinateur.', 'Track your school\'s income, expenses and tuition in FCFA: cash book, enrolment and fees per class, amount still due, backups and CSV export. A single file, no installation; the data stays on your computer.'),
      dls: `<div class="sw-dls"><a class="btn btn-gold" href="${SUIVI_DEMO}"${lang === 'fr' ? '' : ' hreflang="fr"'}>${tr('Essayer la démonstration', 'Try the demo (in French)')}</a>${ajout('suivi-financier', tr('Suivi financier — licence définitive', 'Financial tracker — lifetime licence'), 5000)}</div>
      <p class="sw-meta">${tr('Paiement Wave ou MTN MoMo ; le fichier vous est envoyé après le paiement. La démonstration s\'ouvre dans le navigateur avec des données fictives ; rien n\'y est enregistré.', 'Pay with Wave or MTN MoMo; the file is sent to you after payment. The demo opens in the browser with sample data; nothing is saved.')}</p>`,
      links: [[PAGES.contact[lang], tr('Une question ? Contactez-nous', 'A question? Contact us')]] }),
    card({ id: 'sge', ic: '🏫', name: tr('SGE — gestion d\'établissement', 'SGE — school management'),
      prix: price(PRIX_SGE, lang), par: tr('par établissement et par an', 'per school per year'),
      tags: [tr('Installation et formation incluses', 'Set-up and training included')],
      text: tr('Le logiciel de gestion complet d\'un établissement secondaire : inscriptions, scolarité et caisse (même hors connexion), notes et bulletins, fichiers AGFNE du ministère, vie scolaire, personnel et paie, comptabilité SYSCOHADA, espace parents. Il fonctionne sur un serveur : nous le mettons en service pour vous.', 'Complete management software for a secondary school: enrolment, tuition and cash desk (even offline), marks and report cards, ministry AGFNE files, school life, staff and payroll, SYSCOHADA accounting, parent portal. It runs on a server: we set it up for you.'),
      dls: `<div class="sw-dls"><a class="btn btn-gold" href="https://wa.me/${WA}?text=${encodeURIComponent(tr('Bonjour, je souhaite une démonstration du logiciel SGE pour mon établissement.', 'Hello, I would like a demonstration of the SGE software for my school.'))}" rel="noopener">${ICON.wa} ${tr('Demander une démonstration', 'Request a demo')}</a>${ajout('sge', tr('SGE — 1 an, par établissement', 'SGE — 1 year, per school'), PRIX_SGE)}</div>`,
      links: [[PAGES.ecoles[lang], tr('Offre établissements', 'School offer')]] }),
  ].join('\n    ');
  const body = `${pageHead(tr('Logiciels pédagogiques', 'Teaching software'), tr('Tous les logiciels ZintaServices au même endroit : à télécharger, à ouvrir en ligne ou à commander. Chaque fichier est indiqué avec sa version et sa taille.', 'All ZintaServices software in one place: to download, open online or order. Each file is listed with its version and size.'), { dessin: dessins().edu })}
<section class="sec">
  <div class="wrap sw-list">
    ${cards}
  </div>
</section>
`;
  const apps = [
    appLd(lang, { name: 'SknEDU-studio', os: 'Windows 10, Windows 11, macOS, Linux', prix: 0, version: DL['sknedu-studio'].version, url: BASE + PAGES.logiciel[lang],
      desc: tr('Éditeur PDF hors ligne pour les enseignants (version gratuite et licences payantes).', 'Offline PDF editor for teachers (free version and paid licences).'), download: BASE + PAGES.download[lang] }),
    appLd(lang, { name: 'SknIADetector', os: 'Windows 10, Windows 11', prix: PRIX_SKNIA, version: SKNIA.v, url: BASE + PAGES.sknia[lang],
      desc: tr('Taux de similitude et marques d\'écriture IA d\'un mémoire ou d\'une thèse.', 'Similarity rate and signs of AI writing in a thesis.') }),
    appLd(lang, { name: tr('Calculateur des vacations', 'Teaching hours calculator'), cat: 'BusinessApplication', os: tr('Navigateur web', 'Web browser'), prix: PRIX_VACATIONS, url: VACATIONS,
      desc: tr('Calcul des heures de vacation des enseignants, utilisable dans le navigateur.', 'Computes teachers\' extra teaching hours, in the browser.') }),
    appLd(lang, { name: tr('Suivi financier', 'Financial tracker'), cat: 'FinanceApplication', os: tr('Navigateur web', 'Web browser'), prix: 5000, url: BASE + PAGES.logiciels[lang] + '#suivi-financier',
      desc: tr('Scolarités, versements et dépenses d\'un établissement, hors connexion. Paiement unique.', 'School fees, payments and expenses of a school, offline. One-time payment.') }),
    appLd(lang, { name: tr('SGE — gestion d\'établissement', 'SGE — school management'), cat: 'BusinessApplication', prix: PRIX_SGE, url: BASE + PAGES.logiciels[lang] + '#sge',
      desc: tr('Gestion complète d\'un établissement, par établissement et par an, installation incluse.', 'Complete school management, per school per year, installation included.') }),
  ];
  const ldList = { '@type': 'ItemList', itemListElement: apps.map((item, i) => ({ '@type': 'ListItem', position: i + 1, item })) };
  return layout({ lang, key: 'logiciels', body, head: ldScript(ldList),
    title: tr('Logiciels ZintaServices : téléchargements et outils', 'ZintaServices software: downloads and school tools'),
    desc: tr('SknEDU-studio, SknIADetector, calculateur des vacations, suivi financier et SGE : téléchargez ou commandez les logiciels ZintaServices pour votre école.', 'SknEDU-studio, SknIADetector, teaching hours calculator, financial tracker and SGE: download or order ZintaServices software for your school.') });
}

// ------------------------------------------------------------------ Pages produits
const CATS = {
  fournitures: {
    cls: 'u-four', ic: picto('pencil'),
    fr: { lead: 'Pour les élèves, les enseignants, les établissements et les entreprises : de quoi écrire, classer, s\'organiser et bien démarrer l\'année.', desc: 'Fournitures scolaires et de bureau : écriture, cahiers, papier, classement, matériel de classe. Demande par WhatsApp, paiement Wave ou MTN MoMo.', placeholder: 'Ex. : 10 cahiers de 200 pages, 1 boîte de stylos bleus, 2 ramettes de papier A4…' },
    en: { lead: 'For students, teachers, schools and businesses: everything to write, file, get organised and start the year well.', desc: 'School and office supplies: writing, notebooks, paper, filing, classroom supplies. Request by WhatsApp, pay with Wave or MTN MoMo.', placeholder: 'E.g. 10 notebooks (200 pages), 1 box of blue pens, 2 reams of A4 paper…' },
    fam: [
      ['🖊️', 'Écriture', 'Writing', 'Stylos, crayons, feutres, surligneurs, marqueurs.', 'Pens, pencils, felt-tips, highlighters, markers.'],
      ['📒', 'Cahiers et papier', 'Notebooks and paper', 'Cahiers, blocs, feuilles, ramettes de papier, enveloppes.', 'Notebooks, pads, loose sheets, reams of paper, envelopes.'],
      ['🗂️', 'Classement', 'Filing', 'Classeurs, chemises, intercalaires, pochettes, boîtes d\'archives.', 'Binders, folders, dividers, sleeves, archive boxes.'],
      ['📐', 'Matériel de classe', 'Classroom supplies', 'Règles, équerres, compas, ardoises, craies, marqueurs pour tableau blanc.', 'Rulers, set squares, compasses, slates, chalk, whiteboard markers.'],
      ['📎', 'Petit matériel de bureau', 'Office essentials', 'Agrafeuses, perforateurs, trombones, colle, ciseaux, notes adhésives.', 'Staplers, hole punches, paper clips, glue, scissors, sticky notes.'],
      ['🧮', 'Calculatrices', 'Calculators', 'Calculatrices de poche, de bureau et scientifiques.', 'Pocket, desk and scientific calculators.'],
    ],
    extra: (tr, lang) => `<div class="cols2">
      <div class="photo-liste" data-photo>
          <h2>📋 ${tr('Votre liste de rentrée', 'Your back-to-school list')}</h2>
          <p>${tr('Prenez-la en photo et envoyez-la sur WhatsApp : nous vous répondons avec un devis chiffré.', 'Take a photo and send it on WhatsApp: we reply with a priced quote.')}</p>
          <label class="btn btn-gold photo-btn">${tr('📷 Photographier la liste', '📷 Photograph the list')}<input type="file" accept="image/*" capture="environment" hidden></label>
          <div class="photo-apercu" hidden><img alt="${tr('Photo de la liste', 'Photo of the list')}"><button type="button" class="btn btn-wa" data-photo-send>${ICON.wa} ${tr('Envoyer la photo sur WhatsApp', 'Send the photo on WhatsApp')}</button></div>
          <p class="muted small" data-photo-aide hidden>${tr(`Votre appareil ne permet pas l'envoi direct : ouvrez WhatsApp et envoyez la photo au ${PHONE}.`, `Your device cannot send it directly: open WhatsApp and send the photo to ${PHONE}.`)} <a href="https://wa.me/${WA}?text=${encodeURIComponent(tr('Bonjour, je vous envoie la photo de ma liste de fournitures pour un devis.', 'Hello, I am sending the photo of my supplies list for a quote.'))}" rel="noopener">${tr('Ouvrir WhatsApp', 'Open WhatsApp')}</a></p>
          <p class="muted small">${tr('La photo ne passe pas par notre site : c\'est vous qui l\'envoyez depuis WhatsApp.', 'The photo does not go through our site: you send it yourself from WhatsApp.')}</p>
        </div>
      <div class="card"><h2>🏫 ${tr('Établissements et entreprises', 'Schools and businesses')}</h2><p>${tr('Commandes en quantité pour une classe, un établissement ou un bureau : indiquez les articles et les quantités, nous vous adressons un devis.', 'Bulk orders for a class, a school or an office: list the items and quantities and we will send you a quote.')}</p><p>${tr('Équipez aussi vos enseignants avec', 'Also equip your teachers with')} <a href="${PAGES.logiciel[lang]}">SknEDU-studio</a>.</p></div>
    </div>`,
  },
  bio: {
    cls: 'u-bio', ic: picto('leaf'),
    fr: { lead: 'Une sélection de compléments alimentaires et de produits naturels et bio, pour accompagner une alimentation variée et un mode de vie sain.', desc: 'Compléments alimentaires, alimentation bio et naturelle, bien-être et soins naturels. Demande par WhatsApp, paiement Wave ou MTN MoMo.', placeholder: 'Ex. : le nom du produit ou ce que vous cherchez (vitamines, infusion, soin…) et la quantité.' },
    en: { lead: 'A selection of food supplements and natural and organic products, alongside a varied diet and a healthy lifestyle.', desc: 'Food supplements, organic and natural food, wellbeing and natural care. Request by WhatsApp, pay with Wave or MTN MoMo.', placeholder: 'E.g. the product name or what you are looking for (vitamins, herbal tea, skin care…) and the quantity.' },
    fam: [
      ['💊', 'Compléments alimentaires', 'Food supplements', 'Vitamines, minéraux et autres compléments, à choisir selon vos besoins.', 'Vitamins, minerals and other supplements, to choose according to your needs.'],
      ['🍯', 'Alimentation bio et naturelle', 'Organic and natural food', 'Produits d\'épicerie, infusions et boissons issus de l\'agriculture biologique ou d\'ingrédients naturels.', 'Groceries, herbal teas and drinks from organic farming or natural ingredients.'],
      ['🧴', 'Bien-être et soins naturels', 'Wellbeing and natural care', 'Huiles, savons et soins à base d\'ingrédients naturels.', 'Oils, soaps and care products made with natural ingredients.'],
    ],
    extra: (tr) => `<div class="notice notice-green">
      <h2>ℹ️ ${tr('À savoir sur les compléments alimentaires', 'About food supplements')}</h2>
      <ul>
        <li>${tr('Les compléments alimentaires <b>ne sont pas des médicaments</b> : ils ne remplacent ni une alimentation variée et équilibrée, ni un traitement médical.', 'Food supplements <b>are not medicines</b>: they replace neither a varied and balanced diet nor medical treatment.')}</li>
        <li>${tr('Respectez la dose journalière indiquée sur l\'emballage et tenez les produits hors de portée des enfants.', 'Follow the daily dose shown on the packaging and keep products out of the reach of children.')}</li>
        <li>${tr('Demandez l\'avis d\'un médecin ou d\'un pharmacien en cas de grossesse, d\'allaitement, de traitement en cours ou pour un enfant.', 'Ask a doctor or pharmacist for advice if you are pregnant, breastfeeding, taking treatment, or for a child.')}</li>
        <li>${tr('Avant d\'acheter, demandez-nous la composition et la notice du produit.', 'Before buying, ask us for the product\'s ingredients and leaflet.')}</li>
      </ul>
    </div>`,
  },
  electronique: {
    cls: 'u-elec', ic: picto('laptop'),
    fr: { lead: 'Du matériel et des accessoires pour travailler, enseigner et rester connecté, à la maison, à l\'école ou au bureau.', desc: 'Accessoires informatiques, stockage, charge et énergie, impression, réseau. Demande par WhatsApp, paiement Wave ou MTN MoMo.', placeholder: 'Ex. : 1 souris sans fil, 1 clé USB 64 Go, 1 chargeur pour ordinateur (marque et modèle)…' },
    en: { lead: 'Equipment and accessories to work, teach and stay connected, at home, at school or at the office.', desc: 'Computer accessories, storage, charging and power, printing, networking. Request by WhatsApp, pay with Wave or MTN MoMo.', placeholder: 'E.g. 1 wireless mouse, 1 64 GB USB stick, 1 laptop charger (brand and model)…' },
    fam: [
      ['💻', 'Appareils', 'Devices', 'Ordinateurs, tablettes, téléphones et autres appareils, selon disponibilité.', 'Computers, tablets, phones and other devices, subject to availability.'],
      ['🖱️', 'Accessoires informatiques', 'Computer accessories', 'Souris, claviers, casques, webcams, câbles et adaptateurs.', 'Mice, keyboards, headsets, webcams, cables and adapters.'],
      ['💾', 'Stockage', 'Storage', 'Clés USB, cartes mémoire, disques durs externes.', 'USB sticks, memory cards, external hard drives.'],
      ['🔋', 'Charge et énergie', 'Charging and power', 'Chargeurs, batteries externes, multiprises, onduleurs.', 'Chargers, power banks, power strips, UPS units.'],
      ['🖨️', 'Impression', 'Printing', 'Imprimantes, cartouches et toners, selon le modèle.', 'Printers, cartridges and toners, depending on the model.'],
      ['📶', 'Réseau', 'Networking', 'Routeurs, répéteurs Wi-Fi, câbles réseau.', 'Routers, Wi-Fi extenders, network cables.'],
    ],
    extra: (tr, lang) => `<div class="cols2">
      <div class="card card-accent"><h2>🔎 ${tr('Accessoires compatibles', 'Compatible accessories')}</h2><p>${tr('Pour un chargeur, une cartouche ou une batterie, indiquez la <b>marque et le modèle</b> de votre appareil (ou envoyez une photo de l\'étiquette) : nous vérifions la compatibilité avant la commande.', 'For a charger, a cartridge or a battery, give the <b>brand and model</b> of your device (or send a photo of the label): we check compatibility before you order.')}</p></div>
      <div class="card"><h2>🏫 ${tr('Salle informatique, classe connectée', 'Computer room, connected classroom')}</h2><p>${tr('Matériel et licences', 'Equipment and')} <a href="${PAGES.logiciel[lang]}">SknEDU-studio</a> ${tr('pour tous les postes : demandez un devis pour votre établissement.', 'licences for every computer: ask for a quote for your school.')}</p></div>
    </div>`,
  },
};
function category(key, lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const c = CATS[key]; const u = UNIVERS.find((x) => x.key === key); const L = c[lang];
  const court = (NAV.find((x) => x[0] === key) || [])[lang === 'fr' ? 1 : 2] || u[lang][0];
  const fams = c.fam.map(([ic, tf, te, df, de]) => {
    const id = key + ':' + tf.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const nom = `${court} — ${tr(tf, te)}`;
    AJOUTS[lang].push({ t: tr(tf, te), d: `${tr(df, de)} ${tr('Prix sur devis.', 'Price on quote.')}`, u: PAGES[key][lang] + '#familles', s: key, a: { id, nom, prix: 0 } });
    return `<article class="famille"><span class="fam-vis" aria-hidden="true">${ic}</span><div class="fam-txt"><h3>${tr(tf, te)}</h3><p>${tr(df, de)}</p>
        <details><summary>${tr('Ajouter à ma demande', 'Add to my request')}<span class="sr-only"> : ${tr(tf, te)}</span></summary>
        <div class="ajout-libre" data-ajout-libre>
          <label>${tr('Article souhaité', 'Item wanted')}<input type="text" maxlength="80" placeholder="${tr('Facultatif', 'Optional')}"></label>
          <label>${tr('Quantité', 'Quantity')}<input type="number" min="1" max="999" value="1" inputmode="numeric"></label>
          <button type="button" class="btn btn-gold btn-sm" data-panier-ajout data-libre data-id="${esc(id)}" data-nom="${esc(nom)}" data-prix="0">${tr('Ajouter', 'Add')}</button>
        </div></details></div></article>`;
  }).join('\n');
  const produits = CATALOGUE.filter((p) => p.section === key);
  const fiche = (p) => { const nom = lang === 'en' && p.nom_en ? p.nom_en : p.nom; const unite = lang === 'en' && p.unite_en ? p.unite_en : p.unite; const desc = lang === 'en' && p.description_en ? p.description_en : p.description;
    return `<article class="prod card" id="p-${esc(p.reference)}">
      ${p.photo ? `<img src="/img/produits/${esc(p.photo)}" alt="${esc(nom)}" loading="lazy" width="400" height="300">` : `<span class="prod-ic" aria-hidden="true">${c.ic}</span>`}
      <h3>${esc(nom)}</h3>
      ${desc ? `<p>${esc(desc)}</p>` : ''}
      <p class="prod-prix"><b>${price(p.prix, lang)}</b>${unite ? ` <small>${esc(unite)}</small>` : ''}</p>
      ${p.dispo ? `<button type="button" class="btn btn-gold" data-panier-ajout data-id="${esc(key + ':' + p.reference)}" data-nom="${esc(nom + (unite ? ' (' + unite + ')' : ''))}" data-prix="${p.prix}">${tr('Ajouter au panier', 'Add to cart')}</button>` : `<p class="prod-indispo">${tr('Momentanément indisponible', 'Temporarily unavailable')}</p>`}
    </article>`; };
  const catalogue = produits.length ? `<section class="sec" id="catalogue">
  <div class="wrap">
    <h2 class="h2c">${tr('Nos produits', 'Our products')}</h2>
    <p class="intro">${tr('Ajoutez les produits à votre panier, puis envoyez la commande sur WhatsApp ou par e-mail. Un article absent de la liste ? Ajoutez sa famille à votre demande plus bas.', 'Add products to your cart, then send the order on WhatsApp or by e-mail. Something missing? Add its family to your request below.')}</p>
    <div class="prods">${produits.map(fiche).join('\n')}</div>
  </div>
</section>` : '';
  const ldProduits = produits.filter((p) => p.photo).map((p) => ({ '@context': 'https://schema.org', '@type': 'Product', name: lang === 'en' && p.nom_en ? p.nom_en : p.nom, sku: p.reference,
    image: `${BASE}/img/produits/${p.photo}`, description: (lang === 'en' && p.description_en ? p.description_en : p.description) || undefined, brand: { '@type': 'Brand', name: VENDEUR },
    offers: { '@type': 'Offer', price: String(p.prix), priceCurrency: 'XOF', availability: p.dispo ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: `${BASE}${PAGES[key][lang]}#p-${p.reference}` } }));
  const body = `${pageHead(u[lang][0], L.lead, { cls: c.cls, dessin: dessins()[{ fournitures: 'edu', electronique: 'elec', bio: 'bio' }[key]] })}
<div data-zone="${key === 'fournitures' ? 'fournitures' : 'section'}"></div>
${catalogue}
<section class="sec" id="familles">
  <div class="wrap">
    <h2 class="h2c">${tr('Ce que nous proposons', 'What we offer')}</h2>
    <p class="intro">${tr('Ajoutez ce qui vous intéresse : <b>nous vous répondons avec les prix et la disponibilité</b>.', 'Add what you are interested in: <b>we reply with prices and availability</b>.')}</p>
    <div class="familles">
${fams}
    </div>
  </div>
</section>
<section class="sec sec-tight">
  <div class="wrap">
    ${c.extra(tr, lang)}
  </div>
</section>
<section class="sec sec-alt" id="demande">
  <div class="wrap">
    <div class="card envoi">
      <div>
        <h2>${tr('Envoyer votre demande', 'Send your request')}</h2>
        <ol>
          <li>${tr('Ajoutez vos articles : tout arrive dans un seul panier.', 'Add your items: everything goes into one cart.')}</li>
          <li>${tr('Envoyez le panier sur WhatsApp ou par e-mail. Nous confirmons les prix et la livraison.', 'Send the cart on WhatsApp or by e-mail. We confirm prices and delivery.')}</li>
          <li>${tr(`Payez ensuite par Wave ou MTN MoMo au <b class="nw">${PHONE}</b>.`, `Then pay by Wave or MTN MoMo to <b class="nw">${PHONE}</b>.`)}</li>
        </ol>
      </div>
      <div class="envoi-cta">
        <a class="btn btn-gold" href="${PAGES.panier[lang]}" data-panier-lien>${ICON.cart} ${tr('Voir ma demande', 'View my request')}</a>
        <a class="btn btn-line" href="https://wa.me/${WA}" rel="noopener">${ICON.wa} ${tr('Poser une question', 'Ask a question')}</a>
      </div>
    </div>
  </div>
</section>
${key === 'fournitures' ? '' : commenter({ electronique: 'electronique', bio: 'sante' }[key], lang)}`;
  return layout({ lang, key, body, title: `${u[lang][0]} — ${VENDEUR}`, desc: L.desc, head: ldProduits.map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>\n`).join('') });
}

// ------------------------------------------------------------------ SknEDU-studio : contenu partagé
const FEATURES = [
  ['✏️', 'Modifier le texte d\'origine', 'Edit the original text', 'Corrigez une faute directement dans le PDF : le texte est réécrit dans sa police, sa taille et sa couleur d\'origine, paragraphes recomposés compris. Rechercher / remplacer dans tout le document.', 'Fix a typo right inside the PDF: the text is rewritten in its original font, size and colour, whole paragraphs included. Find and replace across the document.', 1],
  ['🔍', 'OCR des scans', 'OCR for scans', 'Rendez les scans et les copies numérisées cherchables et modifiables : français, anglais, espagnol, allemand, italien, portugais, arabe.', 'Make scans and scanned papers searchable and editable: French, English, Spanish, German, Italian, Portuguese, Arabic.', 1],
  ['🔄', 'Word, Excel, PowerPoint', 'Word, Excel, PowerPoint', 'Conversions PDF ↔ Word, Excel et PowerPoint sans rien installer, tableaux reconstitués en vraies cellules, réenregistrement dans le format d\'origine.', 'PDF ↔ Word, Excel and PowerPoint conversions with nothing to install, tables rebuilt as real cells, save back to the original format.', 1],
  ['✨', 'Assistant IA', 'AI assistant', 'Résumé, QCM, fiche d\'exercices, simplification, grille d\'évaluation, plan de séance… avec Claude, ChatGPT, Gemini, Mistral (votre clé) ou une IA locale gratuite, hors ligne.', 'Summary, quiz, worksheet, simplified version, rubric, lesson plan… with Claude, ChatGPT, Gemini, Mistral (your own key) or a free local AI that works offline.', 1],
  ['📝', 'Correction de copies assistée', 'Assisted grading', 'Barème, lecture de l\'écriture manuscrite par l\'IA, notes et commentaires posés sur les copies, export Excel : l\'IA propose, vous validez chaque note.', 'Marking scheme, handwriting read by AI, marks and comments placed on the papers, Excel export: the AI suggests, you approve every mark.', 1],
  ['✅', 'Tampons et notes', 'Stamps and marks', 'Tampons ✔ ✘ « Très bien », « À revoir »… posés d\'un clic ; outil « Noter » : la note (ex. 14/20) et une appréciation s\'inscrivent sur la copie ; relevé des notes avec la moyenne, à copier dans un tableur.', 'One-click stamps ✔ ✘ “Very good”, “Revise”…; “Grade” tool: the mark (e.g. 14/20) and a comment are written on the paper; grade summary with the average, ready to paste into a spreadsheet.', 0],
  ['🎯', 'Évaluations différenciées', 'Differentiated tests', 'Trois niveaux de difficulté, sujets A / B mélangés, corrigé, export Moodle (GIFT) et tableur.', 'Three difficulty levels, shuffled A / B versions, answer key, Moodle (GIFT) and spreadsheet export.', 1],
  ['✉️', 'Publipostage', 'Mail merge', 'Un PDF par élève à partir d\'Excel ou CSV ({{Nom}}, {{Classe}}…) : bulletins, attestations, convocations.', 'One PDF per student from Excel or CSV ({{Name}}, {{Class}}…): report cards, certificates, notices.', 1],
  ['📶', 'Classe connectée sans Internet', 'Connected classroom, no Internet', 'Partagez une fiche par QR code sur le réseau local de la salle : les élèves la téléchargent et rendent leur copie, sans connexion Internet.', 'Share a worksheet by QR code on the room\'s local network: students download it and hand in their work, no Internet needed.', 1],
  ['🔤', 'Version DYS', 'Dyslexia-friendly version', 'Police OpenDyslexic, interligne et espacement adaptés, règle de lecture et lecture à voix haute.', 'OpenDyslexic font, adapted line and letter spacing, reading ruler and read-aloud.', 0],
  ['▶️', 'Diaporama interactif', 'Interactive slideshow', 'Plein écran avec stylo, tableau blanc, minuteur, pointeur laser et mode présentateur sur deux écrans.', 'Full screen with pen, whiteboard, timer, laser pointer and presenter mode on two screens.', 0],
  ['📴', 'Hors ligne, en français ou en anglais', 'Offline, in French or English', 'Aucune connexion nécessaire pour travailler, copie de récupération automatique en cas de coupure de courant. Interface entièrement en français ou en anglais, changement immédiat.', 'No connection needed to work, automatic recovery copy if the power goes out. Interface fully in French or English, switch instantly.', 0],
];

// Comparatif (docs/EDITIONS.md)
const COMPARE = [
  ['Ouvrir et lire tous les formats (PDF, Word, PowerPoint, Excel, images, EPUB…)', 'Open and read every format (PDF, Word, PowerPoint, Excel, images, EPUB…)', 1, 1, 1],
  ['Imprimer (2 ou 4 pages par feuille), enregistrer en PDF, cloud (enregistrer / ouvrir)', 'Print (2 or 4 pages per sheet), save as PDF, cloud (save / open)', 1, 1, 1],
  ['Organiser les pages : pivoter, déplacer, supprimer, fusionner, extraire, numéroter', 'Organise pages: rotate, move, delete, merge, extract, number', 1, 1, 1],
  ['Annoter : texte ajouté, surligneur, cadres, formes, flèches, stylo, commentaires, tampons ; noter les copies et relevé des notes', 'Annotate: added text, highlighter, boxes, shapes, arrows, pen, comments, stamps; mark papers and grade summary', 1, 1, 1],
  ['Remplir les formulaires, signature manuscrite, scanner, modèles (Seyès, évaluation…)', 'Fill in forms, handwritten signature, scanner, templates (ruled paper, tests…)', 1, 1, 1],
  ['Diaporama interactif, version DYS et lecture à voix haute, français / anglais', 'Interactive slideshow, dyslexia-friendly version and read-aloud, French / English', 1, 1, 1],
  ['✏️ Modifier le texte et les paragraphes d\'origine, rechercher et remplacer', '✏️ Edit the original text and paragraphs, find and replace', 0, 1, 1],
  ['🔍 OCR : rendre les scans et les copies numérisées modifiables', '🔍 OCR: make scans and scanned papers editable', 0, 1, 1],
  ['🔄 Conversions PDF ↔ Word, Excel, PowerPoint, format d\'origine', '🔄 PDF ↔ Word, Excel, PowerPoint conversions, original format', 0, 1, 1],
  ['✨ Assistant IA (Claude, ChatGPT, Gemini, Mistral, IA locale)', '✨ AI assistant (Claude, ChatGPT, Gemini, Mistral, local AI)', 0, 1, 1],
  ['🎓 Correction de copies, évaluations différenciées, publipostage, version bilingue, classe connectée (sur place et à distance), dossier d’échange, épreuve en ligne, équations', '🎓 Grading, differentiated tests, mail merge, bilingual version, connected classroom (on site and remote), exchange folder, online test, equations', 0, 1, 1],
  ['🔒 Mot de passe, signature par certificat, comparaison, copie commentée en lecture seule', '🔒 Password, certificate signature, comparison, read-only annotated copy', 0, 1, 1],
  ['🧰 Sauvegarde automatique dans le cloud, en-tête / pied de page, filigrane, réduction de taille', '🧰 Automatic cloud backup, header / footer, watermark, file size reduction', 0, 1, 1],
  ['🛡️ Administration des postes (droits, journal, notifications), licence pour tout le PC', '🛡️ Workstation administration (permissions, log, notifications), licence for the whole PC', 0, 0, 1],
  ['Nom de l\'établissement dans l\'application et les modèles, support prioritaire, formation', 'School name in the app and templates, priority support, training', 0, 0, 1],
];

function licenceRules(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  return `<ul class="checks">
    <li>${tr('Une licence est liée à <b>l\'adresse e-mail du compte</b> SknEDU-studio.', 'A licence is tied to the <b>e-mail address of the SknEDU-studio account</b>.')}</li>
    <li>${tr('Elle est <b>active sur un seul ordinateur à la fois</b>.', 'It is <b>active on one computer at a time</b>.')}</li>
    <li>${tr('<b>Transférable</b> : « Désactiver de ce PC » dans Aide › Licence et édition, puis activez la même clé sur l\'autre ordinateur ; elle garde ses jours restants.', '<b>Transferable</b>: “Deactivate from this PC” in Help › Licence and edition, then activate the same key on the other computer; it keeps its remaining days.')}</li>
    <li>${tr('<b>Cumulable</b> : deux licences au plus peuvent être actives ensemble sur un poste, leurs jours s\'additionnent.', '<b>Stackable</b>: up to two licences can be active together on one computer, and their days add up.')}</li>
    <li>${tr('L\'activation et la désactivation demandent Internet ; ensuite, une vérification automatique au moins tous les 14 jours.', 'Activation and deactivation need Internet; after that, an automatic check at least every 14 days.')}</li>
    <li>${tr('À l\'expiration, les fonctions Premium s\'arrêtent ; la version gratuite reste utilisable.', 'When it expires, Premium features stop; the free version remains available.')}</li>
  </ul>`;
}

function pricingCards(lang, { compact = false } = {}) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const ens = OFFRES.filter((o) => o.edition === 'enseignant');
  const etab = OFFRES.find((o) => o.edition === 'etablissement');
  const dur = (o) => ({ 90: tr('3 mois', '3 months'), 365: tr('1 an', '1 year'), 730: tr('2 ans', '2 years') }[o.jours] || `${o.jours} ${tr('jours', 'days')}`);
  return `<div class="plans">
  <article class="plan">
    <h3>${tr('Gratuite', 'Free')}</h3>
    <p class="price"><b>0</b> FCFA</p>
    <p class="sub">${tr('Après les 30 jours d\'essai, sans limite de durée', 'After the 30-day trial, with no time limit')}</p>
    <ul class="checks">
      <li>${tr('Lire tous les formats, imprimer', 'Read every format, print')}</li>
      <li>${tr('Annoter, tampons, noter les copies', 'Annotate, stamps, mark papers')}</li>
      <li>${tr('Organiser les pages, remplir, signer', 'Organise pages, fill in, sign')}</li>
      <li>${tr('Diaporama interactif, version DYS', 'Interactive slideshow, dyslexia-friendly version')}</li>
    </ul>
    <a class="btn btn-line" href="${PAGES.download[lang]}">${ICON.down} ${tr('Télécharger', 'Download')}</a>
  </article>
  <article class="plan plan-main">
    <p class="ribbon">${tr('Pour les établissements', 'For schools')}</p>
    <h3>${tr('Établissement', 'School')}</h3>
    <p class="price"><b>${num(etab.prix, lang)}</b> FCFA</p>
    <p class="sub">${tr(`par poste et par an, ${etab.min} postes minimum, soit ${price(etab.prix * etab.min, lang)} / an. Un poste est un ordinateur sur lequel SknEDU-studio est activé.`, `per seat per year, ${etab.min} seats minimum, i.e. ${price(etab.prix * etab.min, lang)} / year. A seat is one computer on which SknEDU-studio is activated.`)}</p>
    <ul class="checks">
      <li>${tr('Tout ce que contient l\'édition Enseignant', 'Everything in the Teacher edition')}</li>
      <li>${tr('Administration des postes : droits, journal, notifications', 'Workstation administration: permissions, log, notifications')}</li>
      <li>${tr('Nom de l\'établissement dans l\'application et les modèles', 'School name in the app and templates')}</li>
      <li>${tr('Support prioritaire et formation', 'Priority support and training')}</li>
    </ul>
    <a class="btn btn-gold" href="${PAGES.order[lang]}?offre=etab-1a">${tr('Commander pour l\'établissement', 'Order for your school')}</a>
  </article>
  <article class="plan">
    <h3>${tr('Enseignant', 'Teacher')}</h3>
    <p class="price">${tr('dès', 'from')} <b>${num(ens[0].prix, lang)}</b> FCFA</p>
    <p class="sub">${tr('Licence individuelle, pour un enseignant', 'Individual licence, for one teacher')}</p>
    <ul class="durations">
      ${ens.map((o) => `<li><span>${dur(o)}</span><b>${price(o.prix, lang)}</b>${o.jours > 100 ? `<small>${tr('soit', 'i.e.')} ${price(perMonth(o), lang)} ${tr('/ mois', '/ month')}</small>` : ''}</li>`).join('')}
    </ul>${compact ? '' : `
    <ul class="checks">
      <li>${tr('Toutes les fonctions Premium', 'All Premium features')}</li>
      <li>${tr('Modifier le texte, OCR, conversions Office', 'Edit text, OCR, Office conversions')}</li>
      <li>${tr('Assistant IA, outils de la classe', 'AI assistant, classroom tools')}</li>
    </ul>`}
    <a class="btn btn-line" href="${PAGES.order[lang]}?offre=ens-1a">${tr('Commander', 'Order')}</a>
  </article>
</div>`;
}

// ------------------------------------------------------------------ SknEDU-studio : présentation
function logiciel(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const feats = FEATURES.map(([ic, tf, te, df, de, prem]) => `<article class="feat"><span class="ic" aria-hidden="true">${ic}</span><h3>${tr(tf, te)}${prem ? ' <span class="tag tag-p">Premium</span>' : ` <span class="tag tag-f">${tr('Gratuit', 'Free')}</span>`}</h3><p>${tr(df, de)}</p></article>`).join('\n');
  const faq = [
    [tr('Faut-il une connexion Internet ?', 'Do I need an Internet connection?'), tr('Non. SknEDU-studio fonctionne hors ligne. Internet n\'est utile que pour télécharger le logiciel et ses mises à jour, activer une licence, et pour l\'assistant IA en ligne (l\'IA locale fonctionne sans Internet).', 'No. SknEDU-studio works offline. Internet is only needed to download the software and its updates, to activate a licence, and for the online AI assistant (the local AI works without Internet).')],
    [tr('Que se passe-t-il après les 30 jours d\'essai ?', 'What happens after the 30-day trial?'), tr('Le logiciel passe en version gratuite, sans limite de durée : lire, annoter, organiser, remplir, signer, imprimer. Les fonctions Premium demandent une licence Enseignant ou Établissement. L\'essai est lié à l\'ordinateur et ne s\'utilise qu\'une fois par poste.', 'The software switches to the free version, with no time limit: read, annotate, organise, fill in, sign, print. Premium features require a Teacher or School licence. The trial is tied to the computer and can only be used once per machine.')],
    [tr('Comment payer ?', 'How do I pay?'), tr(`Par Wave ou MTN MoMo au ${PHONE} (${VENDEUR}), puis envoyez la demande et la preuve de paiement par WhatsApp ou par e-mail. Vous recevez votre clé de licence en retour.`, `By Wave or MTN MoMo to ${PHONE} (${VENDEUR}), then send the request and proof of payment by WhatsApp or e-mail. You receive your licence key in return.`)],
    [tr('Puis-je changer d\'ordinateur ?', 'Can I move to another computer?'), tr('Oui. Désactivez la licence sur l\'ancien PC (Aide › Licence et édition), puis activez la même clé sur le nouveau : elle garde ses jours restants.', 'Yes. Deactivate the licence on the old PC (Help › Licence and edition), then activate the same key on the new one: it keeps its remaining days.')],
    [tr('Mes documents sont-ils envoyés quelque part ?', 'Are my documents sent anywhere?'), tr('Non. Les documents restent sur votre ordinateur. Rien n\'est envoyé sans action de votre part (voir la page Confidentialité).', 'No. Your documents stay on your computer. Nothing is sent without you asking (see the Privacy page).')],
    [tr('Windows refuse d\'installer le logiciel ?', 'Windows refuses to install the software?'), tr(`Sur certains PC Windows 11, le contrôle intelligent des applications bloque l'installateur, pas encore signé. Téléchargez la <a href="${PAGES.download.fr}#windows">version sans installation</a> (.zip), extrayez-la puis lancez SknEDU-studio.exe : elle fonctionne et se met à jour normalement.`, `On some Windows 11 PCs, Smart App Control blocks the installer, which is not signed yet. Download the <a href="${PAGES.download.en}#windows">no-install version</a> (.zip), extract it and run SknEDU-studio.exe: it works and updates normally.`)],
  ].map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('\n');
  const ld = { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'SknEDU-studio', applicationCategory: 'EducationalApplication', operatingSystem: 'Windows 10, Windows 11, macOS, Linux',
    description: tr('Éditeur PDF hors ligne pour les enseignants.', 'Offline PDF editor for teachers.'), url: BASE + PAGES.logiciel[lang], image: `${BASE}/img/og-${lang}.jpg`, downloadUrl: BASE + PAGES.download[lang], inLanguage: ['fr', 'en'],
    publisher: { '@type': 'Organization', name: VENDEUR, email: EMAIL, telephone: PHONE.replace(/ /g, '') },
    offers: [{ '@type': 'Offer', name: tr('Version gratuite', 'Free version'), price: '0', priceCurrency: 'XOF' }, ...OFFRES.map((o) => ({ '@type': 'Offer', name: offreLabel(o, lang), price: String(o.prix), priceCurrency: 'XOF' }))] };
  const body = `
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-txt">
      <p class="eyebrow">${tr('Pour les enseignants · Windows · macOS · Linux', 'For teachers · Windows · macOS · Linux')}</p>
      <h1>${tr('L\'éditeur PDF <em>hors ligne</em> des enseignants', 'The <em>offline</em> PDF editor for teachers')}</h1>
      <p class="lead">${tr('Corrigez un sujet PDF sans le retaper, corrigez les copies avec des tampons, préparez vos évaluations avec l\'IA. Même sans Internet.', 'Fix a PDF worksheet without retyping it, grade papers with stamps, prepare your tests with AI. Even without Internet.')}</p>
      <div class="cta">
        <a class="btn btn-gold btn-lg" href="${PAGES.download[lang]}">${ICON.down} ${tr('Télécharger gratuitement', 'Download for free')}</a>
        <a class="btn btn-ghost btn-lg" href="${PAGES.pricing[lang]}">${tr('Voir les tarifs', 'See pricing')}</a>
      </div>
      <ul class="hero-points">
        <li>${tr('30 jours d\'essai de toutes les fonctions', '30-day trial of every feature')}</li>
        <li>${tr('Puis version gratuite, sans limite de durée', 'Then a free version, with no time limit')}</li>
        <li>${tr('Paiement Wave ou MTN MoMo', 'Pay with Wave or MTN MoMo')}</li>
      </ul>
    </div>
    <div class="hero-img">${shot('correction', tr('SknEDU-studio : copie d\'élève corrigée avec des tampons, une note de 14/20, un entourage et un commentaire', 'SknEDU-studio: a student\'s paper graded with stamps, a 14/20 mark, a circled error and a comment'), lang, { eager: true })}</div>
  </div>
  ${WAVES}
</section>

<section class="strip" aria-label="${tr('Points clés', 'Key points')}">
  <div class="wrap strip-row">
    <span>📴 ${tr('Hors ligne', 'Offline')}</span><span>🌍 ${tr('Français / anglais', 'French / English')}</span><span>💻 Windows · macOS · Linux</span><span>🔒 ${tr('Vos documents restent sur votre PC', 'Your documents stay on your PC')}</span><span>🔓 ${tr('Code source ouvert', 'Open source')}</span>
  </div>
</section>

<section class="sec sec-video" id="video" aria-labelledby="video-titre">
  <div class="wrap video-row">
    <div class="video-txt">
      <h2 class="h2c" id="video-titre">${tr('SknEDU-studio en 30 secondes', 'SknEDU-studio in 30 seconds')}</h2>
      <p class="intro">${tr('Modifier vos PDF, rendre vos scans modifiables, noter vos copies en un clic, l\'assistant IA et le diaporama : l\'essentiel du logiciel en une courte vidéo.', 'Edit your PDFs, make scans editable, grade papers in one click, the AI assistant and the slideshow: the essentials in a short video.')}</p>
      ${lang === 'en' ? '<p class="video-note">Video in French, with French subtitles.</p>' : '<p class="video-note">Sous-titrée : elle se comprend aussi sans le son.</p>'}
      <p><a class="btn btn-gold" href="${PAGES.download[lang]}">${tr('Télécharger l\'essai gratuit', 'Download the free trial')}</a></p>
    </div>
    <video class="spot-video" controls playsinline preload="none" width="1080" height="1920" poster="/img/spot-apercu.jpg" aria-label="${tr('Vidéo de présentation de SknEDU-studio, 30 secondes, en français, sous-titrée', 'SknEDU-studio presentation video, 30 seconds, in French, subtitled')}">
      <source src="/video/sknedu-studio-30s.mp4" type="video/mp4">
      <a href="/video/sknedu-studio-30s.mp4">${tr('Voir la vidéo (MP4)', 'Watch the video (MP4)')}</a>
    </video>
  </div>
</section>

<section class="sec" id="fonctions">
  <div class="wrap">
    <h2 class="h2c">${tr('Tout ce qu\'il faut pour préparer, corriger et partager', 'Everything you need to prepare, grade and share')}</h2>
    <p class="intro">${tr('Un seul logiciel pour vos sujets, vos fiches, vos copies et vos cours : pensé avec et pour les enseignants.', 'One piece of software for your tests, worksheets, papers and lessons: designed with and for teachers.')}</p>
    <div class="feats">
${feats}
    </div>
    <p class="also">${tr('Et aussi : annoter, remplir les formulaires, signer, scanner, organiser les pages, imprimer 2 ou 4 pages par feuille, protéger par mot de passe, comparer deux versions, enregistrer dans OneDrive, Google Drive ou Dropbox…', 'And also: annotate, fill in forms, sign, scan, organise pages, print 2 or 4 pages per sheet, password-protect, compare two versions, save to OneDrive, Google Drive or Dropbox…')}</p>
  </div>
</section>

<section class="sec sec-alt" id="captures">
  <div class="wrap">
    <h2 class="h2c">${tr('Aperçu du logiciel', 'A look at the software')}</h2>
    <div class="gallery">
      <figure>${shot('correction', tr('Correction d\'une copie dans l\'onglet Classe', 'Grading a paper in the Classroom tab'), lang)}<figcaption>${tr('<b>Correction de copies</b> — tampons, note et appréciation (outil « Noter »), entourage, commentaire : les outils de l\'onglet Classe.', '<b>Grading papers</b> — stamps, mark and comment (“Grade” tool), circling, notes: the Classroom tab tools.')}</figcaption></figure>
      <figure>${shot('ia', tr('Le panneau de l\'assistant IA ouvert à côté d\'un document', 'The AI assistant panel open next to a document'), lang)}<figcaption>${tr('<b>Assistant IA</b> — QCM, résumé, fiche d\'exercices, différenciation, grille d\'évaluation…', '<b>AI assistant</b> — quiz, summary, worksheet, differentiation, rubric…')}</figcaption></figure>
      <figure>${shot('accueil', tr('L\'écran d\'accueil de SknEDU-studio', 'The SknEDU-studio home screen'), lang)}<figcaption>${tr('<b>Accueil</b> — ouvrir un fichier, partir d\'un document vierge ou d\'un modèle.', '<b>Home</b> — open a file, start from a blank document or a template.')}</figcaption></figure>
    </div>
  </div>
</section>

<section class="sec">
  <div class="wrap">
    <h2 class="h2c">${tr('Pensé pour le terrain', 'Built for real classrooms')}</h2>
    <div class="why">
      <div><span class="ic" aria-hidden="true">⚡</span><h3>${tr('Coupures ? Pas de panique', 'Power cut? No panic')}</h3><p>${tr('Le logiciel travaille sans Internet et garde une copie de récupération de vos documents : après une coupure de courant, ils vous sont proposés au redémarrage.', 'The software works without Internet and keeps a recovery copy of your documents: after a power cut, they are offered when you restart.')}</p></div>
      <div><span class="ic" aria-hidden="true">📱</span><h3>${tr('Payé en FCFA, par Mobile Money', 'Priced in FCFA, paid by Mobile Money')}</h3><p>${tr('Wave ou MTN MoMo, sans carte bancaire. La licence arrive par WhatsApp ou par e-mail.', 'Wave or MTN MoMo, no bank card needed. Your licence arrives by WhatsApp or e-mail.')}</p></div>
      <div><span class="ic" aria-hidden="true">💬</span><h3>${tr('Une aide sur WhatsApp', 'Help on WhatsApp')}</h3><p>${tr(`Une question avant d'acheter ou pendant l'installation ? Écrivez-nous au ${PHONE}.`, `A question before buying or during installation? Message us at ${PHONE}.`)}</p></div>
      <div><span class="ic" aria-hidden="true">🛡️</span><h3>${tr('Vos documents restent chez vous', 'Your documents stay with you')}</h3><p>${tr('Pas de statistiques d\'utilisation, pas de compte en ligne obligatoire : votre adresse e-mail reste sur l\'ordinateur.', 'No usage statistics, no mandatory online account: your e-mail address stays on the computer.')}</p></div>
    </div>
    <div class="card secu">
      <h3>🔐 ${tr('Sécurité', 'Security')}</h3>
      <ul class="checks">
        <li>${tr('Copies de récupération et compte chiffrés sur l\'ordinateur (AES-256-GCM).', 'Recovery copies and account encrypted on the computer (AES-256-GCM).')}</li>
        <li>${tr('Connexions chiffrées en TLS 1.3 au minimum (mises à jour, activation, IA en ligne).', 'Connections encrypted with TLS 1.3 at least (updates, activation, online AI).')}</li>
        <li>${tr('Mises à jour signées par l\'éditeur (Ed25519) et vérifiées (SHA-512) avant d\'être installées.', 'Updates signed by the publisher (Ed25519) and verified (SHA-512) before they are installed.')}</li>
        <li>${tr('Audit des dépendances, tests d\'intrusion automatisés et auto-test complet à chaque version ; code source public.', 'Dependency audit, automated penetration tests and a full self-test for every version; public source code.')}</li>
      </ul>
      <p><a class="link-arrow" href="${REPO}/blob/main/docs/SECURITE.md" rel="noopener">${tr('Configuration de sécurité de référence', 'Reference security configuration (in French)')} →</a></p>
    </div>
  </div>
</section>

<section class="sec sec-alt" id="tarifs">
  <div class="wrap">
    <h2 class="h2c">${tr('Des tarifs simples, en FCFA', 'Simple pricing, in FCFA')}</h2>
    <p class="intro">${tr('À l\'installation : <b>30 jours d\'essai gratuit de toutes les fonctions</b> (compte e-mail obligatoire). Ensuite, la version gratuite, ou une licence pour les fonctions Premium.', 'When you install: <b>a 30-day free trial of every feature</b> (e-mail account required). After that, the free version, or a licence for Premium features.')}</p>
    ${pricingCards(lang, { compact: true })}
    <p class="center"><a class="link-arrow" href="${PAGES.pricing[lang]}">${tr('Comparer les éditions en détail', 'Compare the editions in detail')} →</a></p>
  </div>
</section>

<section class="sec">
  <div class="wrap">
    <h2 class="h2c">${tr('Obtenir une licence en 3 étapes', 'Get a licence in 3 steps')}</h2>
    <ol class="steps">
      <li><h3>${tr('Installez et essayez', 'Install and try')}</h3><p>${tr('Téléchargez SknEDU-studio, créez votre compte avec votre adresse e-mail : 30 jours d\'essai de tout.', 'Download SknEDU-studio and create your account with your e-mail address: 30 days to try everything.')}</p></li>
      <li><h3>${tr('Commandez et payez', 'Order and pay')}</h3><p>${tr('Dans le logiciel : <b>Aide › Obtenir une licence</b>. Payez par Wave ou MTN MoMo, envoyez la demande par WhatsApp ou e-mail.', 'In the software: <b>Help › Get a licence</b>. Pay by Wave or MTN MoMo, send the request by WhatsApp or e-mail.')}</p></li>
      <li><h3>${tr('Activez', 'Activate')}</h3><p>${tr('Collez la clé <code>SKN1.…</code> reçue dans <b>Aide › Licence et édition › Activer</b>.', 'Paste the <code>SKN1.…</code> key you received into <b>Help › Licence and edition › Activate</b>.')}</p></li>
    </ol>
    <p class="center"><a class="btn btn-navy" href="${PAGES.order[lang]}">${tr('Commander une licence', 'Order a licence')}</a></p>
  </div>
</section>

<section class="sec sec-alt">
  <div class="wrap narrow">
    <h2 class="h2c">${tr('Questions fréquentes', 'Frequently asked questions')}</h2>
    <div class="faq">
${faq}
    </div>
  </div>
</section>

<section class="band">
  <div class="wrap band-row">
    <div><h2>${tr('Prêt à essayer ?', 'Ready to try it?')}</h2><p>${tr('Gratuit à télécharger, 30 jours d\'essai de toutes les fonctions.', 'Free to download, 30-day trial of every feature.')}</p></div>
    <div class="cta"><a class="btn btn-gold btn-lg" href="${PAGES.download[lang]}">${ICON.down} ${tr('Télécharger', 'Download')}</a><a class="btn btn-ghost btn-lg" href="https://wa.me/${WA}" rel="noopener">${ICON.wa} WhatsApp</a></div>
  </div>
</section>`;
  return layout({ lang, key: 'logiciel', body,
    title: tr('SknEDU-studio — l\'éditeur PDF hors ligne des enseignants', 'SknEDU-studio — the offline PDF editor for teachers | ZintaServices'),
    desc: tr('Modifiez vos PDF dans leur police d\'origine, OCR, conversions Office, IA, correction de copies. Hors ligne, Windows, macOS, Linux. Essai gratuit 30 jours.', 'Edit PDFs in their original font, OCR, Office conversions, AI assistant, grading. Offline on Windows, macOS and Linux. 30-day free trial.'),
    head: `<script type="application/ld+json">${JSON.stringify(ld)}</script>\n` });
}

// ------------------------------------------------------------------ Télécharger
function download(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  // Chaque bouton mène au fichier de tools/telechargements.json. Tant que ce fichier est sur GitHub, site.js le remplace
  // par celui de la toute dernière version (API GitHub) ; une fois copié sur zintaservices.com, le lien reste fixe.
  const S = DL['sknedu-studio']; const zinta = S.fichiers.every(onZinta);
  const dl = (asset, label, file, primary) => { const f = dlFile('sknedu-studio', asset); return `<a class="btn ${primary ? 'btn-gold' : 'btn-line'} dl" href="${f.url}"${onZinta(f) ? '' : ` rel="noopener" data-asset="${asset}"`}>${ICON.down} <span>${label}</span><small class="dl-meta">${esc(f.nom)} — ${size(f.taille, lang)}</small></a>`; };
  const os = [
    ['win', 'Windows', tr('Windows 10 et 11, 64 bits', 'Windows 10 and 11, 64-bit'),
      dl('win-setup', tr('Installateur', 'Installer'), '.exe', true) + dl('win-zip', tr('Version sans installation', 'No-install version'), '.zip')
      + `<p class="os-note">${tr('Version sans installation : si Windows bloque l\'installateur (voir ci-dessous).', 'No-install version: if Windows blocks the installer (see below).')}</p>`, ICON.win],
    ['mac', 'macOS', tr('Mac Apple Silicon et Intel', 'Apple Silicon and Intel Macs'),
      dl('mac-arm', tr('Apple Silicon (M1 et suivants)', 'Apple Silicon (M1 and later)'), '.dmg', true) + dl('mac-x64', tr('Mac Intel', 'Intel Mac'), '.dmg'), ICON.mac],
    ['linux', 'Linux', tr('Distributions 64 bits', '64-bit distributions'), dl('linux', 'AppImage', '.AppImage', true), ICON.linux],
  ].map(([id, name, req, links, ic]) => `<article class="os" data-os="${id}"><span class="os-ic">${ic}</span><h2>${name}</h2><p class="req">${req}</p><div class="dls">${links}</div><p class="mine-note">${tr('Votre système', 'Your system')}</p></article>`).join('\n');
  const body = `${pageHead(tr('Télécharger SknEDU-studio', 'Download SknEDU-studio'), tr('Gratuit à télécharger. À l\'installation, créez votre compte (adresse e-mail) : <b>30 jours d\'essai de toutes les fonctions</b>, puis la version gratuite ou une licence.', 'Free to download. When you install, create your account (e-mail address): <b>a 30-day trial of every feature</b>, then the free version or a licence.'))}
<section class="sec">
  <div class="wrap">
    <div class="notice mobile-note" id="mobile-note" hidden>
      <h2>📱 ${tr('Vous êtes sur un téléphone ou une tablette', 'You are on a phone or tablet')}</h2>
      <p>${tr('SknEDU-studio s\'installe sur un <b>ordinateur</b> (Windows, macOS ou Linux), pas sur un téléphone ni sur une tablette. Envoyez-vous le lien de cette page pour le télécharger depuis votre ordinateur :', 'SknEDU-studio installs on a <b>computer</b> (Windows, macOS or Linux), not on a phone or tablet. Send yourself the link to this page to download it from your computer:')}</p>
      <div class="send">
        <a class="btn btn-wa" href="https://wa.me/?text=${encodeURIComponent(tr('Télécharger SknEDU-studio sur mon ordinateur : ', 'Download SknEDU-studio on my computer: ') + BASE + PAGES.download[lang])}" rel="noopener">${ICON.wa} ${tr('M\'envoyer le lien par WhatsApp', 'Send me the link by WhatsApp')}</a>
        <a class="btn btn-navy" href="mailto:?subject=${encodeURIComponent(tr('Télécharger SknEDU-studio', 'Download SknEDU-studio'))}&amp;body=${encodeURIComponent(BASE + PAGES.download[lang])}">${ICON.mail} ${tr('Par e-mail', 'By e-mail')}</a>
        <button class="btn btn-line" type="button" data-copy="${BASE + PAGES.download[lang]}" data-copy-msg="${tr('Lien copié', 'Link copied')}">${ICON.copy} ${tr('Copier le lien', 'Copy the link')}</button>
        <button class="btn btn-line" type="button" data-share="${BASE + PAGES.download[lang]}" hidden>${tr('Partager…', 'Share…')}</button>
      </div>
    </div>
    <p class="release"${zinta ? '' : ` id="release" data-lang="${lang}"`}>${tr('Dernière version : ', 'Latest version: ')}<b>${esc(S.version)}</b>${tr(' — publiée le ', ' — released on ')}${day(S.date, lang)}</p>
    <div class="oses">
${os}
    </div>
    <p class="center muted">${tr('Fichiers d\'environ 125 à 170 Mo : préférez une connexion Wi-Fi.', 'Files are about 125 to 170 MB: a Wi-Fi connection is best.')}</p>

    <div class="notice" id="windows">
      <h2>⚠️ ${tr('Windows : avertissement au premier lancement', 'Windows: warning on first launch')}</h2>
      <p>${tr('Soyons transparents : l\'installateur <b>n\'est pas encore signé</b> par un certificat d\'éditeur. Au premier lancement du fichier téléchargé, Windows peut afficher <b>« Windows a protégé votre ordinateur »</b>.', 'To be transparent: the installer <b>is not code-signed yet</b> with a publisher certificate. When you first run the downloaded file, Windows may show <b>“Windows protected your PC”</b>.')}</p>
      <ol>
        <li>${tr('Cliquez sur <b>Informations complémentaires</b>.', 'Click <b>More info</b>.')}</li>
        <li>${tr('Puis sur <b>Exécuter quand même</b>.', 'Then <b>Run anyway</b>.')}</li>
      </ol>
      <p>${tr('Sur certains PC Windows 11, le <b>Contrôle intelligent des applications</b> bloque l\'installateur. Prenez alors la <b>version sans installation</b> (<code>.zip</code>) : extrayez-la, par exemple dans Documents, puis lancez <code>SknEDU-studio.exe</code>. Le logiciel propose les raccourcis Bureau et menu Démarrer, et se met à jour tout seul.', 'On some Windows 11 PCs, <b>Smart App Control</b> blocks the installer. In that case, take the <b>no-install version</b> (<code>.zip</code>): extract it, for example into Documents, then run <code>SknEDU-studio.exe</code>. The software offers Desktop and Start menu shortcuts and updates itself.')}</p>
      <p>${tr('L\'installateur a été analysé sans aucune détection par Kaspersky et Microsoft Defender, et le code source du logiciel est public.', 'The installer was scanned with no detection by Kaspersky and Microsoft Defender, and the software\'s source code is public.')}</p>
    </div>

    <div class="cols2">
      <div class="card">
        <h2>${tr('Installer en 4 étapes', 'Install in 4 steps')}</h2>
        <ol class="list">
          <li>${tr('Téléchargez le fichier de votre système.', 'Download the file for your system.')}</li>
          <li>${tr('Lancez-le (Windows : installateur, ou extrayez la version sans installation ; macOS : faites glisser l\'application dans « Applications » ; Linux : rendez l\'AppImage exécutable).', 'Run it (Windows: installer, or extract the no-install version; macOS: drag the app to “Applications”; Linux: make the AppImage executable).')}</li>
          <li>${tr('Au premier démarrage, créez votre compte avec votre adresse e-mail.', 'On first start, create your account with your e-mail address.')}</li>
          <li>${tr('Profitez de 30 jours d\'essai de toutes les fonctions.', 'Enjoy a 30-day trial of every feature.')}</li>
        </ol>
      </div>
      <div class="card">
        <h2>${tr('Bon à savoir', 'Good to know')}</h2>
        <ul class="list">
          <li>${tr('<b>Mises à jour automatiques</b> sous Windows : vérification au démarrage puis toutes les 4 heures. Elles s\'installent à la fermeture, même quand Windows bloque les installateurs : le contenu, signé par l\'éditeur, est vérifié avant d\'être remplacé.', '<b>Automatic updates</b> on Windows: checked at startup and every 4 hours. They install when you close the app, even when Windows blocks installers: the content, signed by the publisher, is verified before it is replaced.')}</li>
          <li>${tr('<b>macOS</b> : l\'application n\'est pas encore signée par Apple ; à la première ouverture, faites un clic droit sur l\'application › <b>Ouvrir</b>. Les nouvelles versions s\'y signalent par un lien de téléchargement.', '<b>macOS</b>: the app is not yet signed by Apple; the first time, right-click the app › <b>Open</b>. New versions are announced there with a download link.')}</li>
          <li>${tr('<b>Linux</b> : <code>chmod +x SknEDU-studio-*.AppImage</code> puis lancez le fichier.', '<b>Linux</b>: <code>chmod +x SknEDU-studio-*.AppImage</code> then run the file.')}</li>
          <li>${tr('Non pris en charge : Windows 7 / 8 et les systèmes 32 bits. Les PC Windows 11 ARM fonctionnent en émulation.', 'Not supported: Windows 7 / 8 and 32-bit systems. Windows 11 ARM PCs work through emulation.')}</li>
          <li>${tr(`Code source (AGPL-3.0) et historique des versions : <a href="${REPO}" rel="noopener">GitHub</a>.`, `Source code (AGPL-3.0) and release history: <a href="${REPO}" rel="noopener">GitHub</a>.`)}</li>
        </ul>
      </div>
    </div>
  </div>
</section>`;
  return layout({ lang, key: 'download', body,
    title: tr('Télécharger SknEDU-studio — Windows, macOS, Linux | ZintaServices', 'Download SknEDU-studio — Windows, macOS, Linux | ZintaServices'),
    desc: tr('Téléchargez gratuitement SknEDU-studio pour Windows (.exe ou .zip), macOS (.dmg) ou Linux (AppImage). 30 jours d\'essai de toutes les fonctions.', 'Download SknEDU-studio for free for Windows (.exe or .zip), macOS (.dmg) or Linux (AppImage). 30-day trial of every feature.') });
}

// ------------------------------------------------------------------ Tarifs
function pricing(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const yes = `<span class="yes" role="img" aria-label="${tr('inclus', 'included')}">✓</span>`; const no = `<span class="no" role="img" aria-label="${tr('non inclus', 'not included')}">—</span>`;
  const rows = COMPARE.map(([f, e, a, b, c]) => `<tr><th scope="row">${tr(f, e)}</th><td>${a ? yes : no}</td><td>${b ? yes : no}</td><td>${c ? yes : no}</td></tr>`).join('\n');
  const body = `${pageHead(tr('Éditions et tarifs', 'Editions and pricing'), tr('Chaque installation commence par <b>30 jours d\'essai gratuit de toutes les fonctions</b> (compte e-mail obligatoire, une fois par ordinateur). Ensuite, la version gratuite reste utilisable sans limite de durée ; les fonctions Premium demandent une licence.', 'Every installation starts with <b>a 30-day free trial of every feature</b> (e-mail account required, once per computer). After that, the free version remains available with no time limit; Premium features require a licence.'))}
<section class="sec">
  <div class="wrap">
    <h2 class="sr">${tr('Offres et prix', 'Offers and prices')}</h2>
    ${pricingCards(lang)}
    <p class="center muted">${tr(`Prix en francs CFA. Paiement par Wave ou MTN MoMo au ${PHONE} (${VENDEUR}).`, `Prices in CFA francs. Payment by Wave or MTN MoMo to ${PHONE} (${VENDEUR}).`)}</p>
  </div>
</section>
<section class="sec sec-alt">
  <div class="wrap">
    <h2 class="h2c">${tr('Comparatif des éditions', 'Edition comparison')}</h2>
    <div class="table-wrap">
      <table class="compare">
        <caption class="sr">${tr('Fonctions incluses dans chaque édition', 'Features included in each edition')}</caption>
        <thead><tr><th scope="col">${tr('Fonction', 'Feature')}</th><th scope="col">${tr('Gratuite', 'Free')}</th><th scope="col"><span class="l">${tr('Enseignant', 'Teacher')}</span><span class="s" aria-hidden="true">${tr('Enseig.', 'Teacher')}</span></th><th scope="col"><span class="l">${tr('Établissement', 'School')}</span><span class="s" aria-hidden="true">${tr('Établ.', 'School')}</span></th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>
    </div>
  </div>
</section>
<section class="sec">
  <div class="wrap cols2">
    <div class="card">
      <h2>${tr('Conditions de la licence', 'Licence terms')}</h2>
      ${licenceRules(lang)}
    </div>
    <div class="card card-navy">
      <h2>${tr('Prêt à commander ?', 'Ready to order?')}</h2>
      <p>${tr('Le plus simple : dans SknEDU-studio, menu <b>Aide › Obtenir une licence</b>. La demande est préparée avec votre adresse e-mail et le code de votre poste.', 'The easiest way: in SknEDU-studio, <b>Help › Get a licence</b>. The request is prepared with your e-mail address and your computer code.')}</p>
      <p>${tr('Vous pouvez aussi commander depuis ce site.', 'You can also order from this website.')}</p>
      <p><a class="btn btn-gold" href="${PAGES.order[lang]}">${tr('Commander une licence', 'Order a licence')}</a></p>
    </div>
  </div>
</section>`;
  return layout({ lang, key: 'pricing', body,
    title: tr('Éditions et tarifs — SknEDU-studio | ZintaServices', 'Editions and pricing — SknEDU-studio | ZintaServices'),
    desc: tr(`Établissement : ${price(offre('etab-1a').prix, 'fr')} par poste et par an (${offre('etab-1a').min} postes minimum). Enseignant : dès ${price(OFFRES[0].prix, 'fr')} pour 3 mois. Version gratuite, essai 30 jours.`, `School licence ${price(offre('etab-1a').prix, 'en')} per seat (one computer) per year, ${offre('etab-1a').min} seats minimum. Teacher licence from ${price(OFFRES[0].prix, 'en')} for 3 months, free version, 30-day free trial.`) });
}

// ------------------------------------------------------------------ Commander une licence
function order(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const data = { lang, wa: WA, email: EMAIL, vendeur: VENDEUR, phone: PHONE, devise: C.devise || 'FCFA',
    offres: OFFRES.map((o) => ({ id: o.id, label: offreLabel(o, lang), prix: o.prix, edition: o.edition, jours: o.jours, parPoste: !!o.parPoste, min: o.min || 1 })) };
  const mm = (C.mobileMoney || []).map((m) => `<div class="pay"><span class="pay-logo pay-${m.operateur.toLowerCase().replace(/[^a-z]/g, '')}">${esc(m.operateur)}</span><div><b class="pay-num">${PHONE}</b><small>${esc(m.nom || VENDEUR)}</small></div><button class="btn btn-sm btn-line" type="button" data-copy="${esc(m.numero)}">${ICON.copy} ${tr('Copier', 'Copy')}</button></div>`).join('\n');
  const opts = data.offres.map((o) => `<option value="${o.id}">${esc(o.label)} — ${price(o.prix, lang)}${o.parPoste ? tr(' par poste', ' per seat') : ''}</option>`).join('');
  const body = `${pageHead(tr('Commander une licence', 'Order a licence'), tr('Payez par Mobile Money, envoyez votre demande par WhatsApp ou par e-mail, et recevez votre clé de licence SknEDU-studio.', 'Pay by Mobile Money, send your request by WhatsApp or e-mail, and receive your SknEDU-studio licence key.'))}
<section class="sec">
  <div class="wrap order-grid">
    <div class="order-main">
      <div class="card">
        <h2><span class="num">1</span> ${tr('Préparez votre demande', 'Prepare your request')}</h2>
        <p>${tr('<b>Depuis le logiciel (recommandé)</b> : menu <b>Aide › 🛒 Obtenir une licence</b>, choisissez l\'offre puis « WhatsApp », « Mobile Money » ou « E-mail » : la demande est préparée avec l\'adresse e-mail de votre compte et le code de votre poste.', '<b>From the software (recommended)</b>: <b>Help › 🛒 Get a licence</b>, choose the offer, then “WhatsApp”, “Mobile Money” or “E-mail”: the request is prepared with your account e-mail address and your computer code.')}</p>
        <p>${tr('Vous avez choisi <b>« Page de paiement »</b> ? Votre demande a été copiée : collez-la ci-dessous. Vous pouvez aussi remplir le formulaire.', 'Did you choose <b>“Payment page”</b>? Your request has been copied: paste it below. You can also fill in the form.')}</p>
        <form id="order" class="form" novalidate>
          <script type="application/json" id="order-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
          <label class="full">${tr('Demande copiée depuis le logiciel (facultatif)', 'Request copied from the software (optional)')}
            <textarea id="o-paste" rows="5" placeholder="Commande SknEDU-studio — CMD-…"></textarea>
          </label>
          <div class="paste-row"><button class="btn btn-sm btn-line" type="button" id="o-pastebtn">📋 ${tr('Coller', 'Paste')}</button><p id="o-parsed" class="parsed" hidden></p></div>
          <fieldset id="o-manual">
            <legend>${tr('Ou remplissez le formulaire', 'Or fill in the form')}</legend>
            <label class="full">${tr('Offre', 'Offer')}<select id="o-offre">${opts}</select></label>
            <label id="o-qte-row" hidden>${tr('Nombre de postes (ordinateurs)', 'Number of seats (computers)')}<input id="o-qte" type="number" inputmode="numeric" min="1" max="500" value="1"></label>
            <label><span>${tr('Adresse e-mail du compte SknEDU-studio', 'SknEDU-studio account e-mail address')} <span class="req">*</span></span><input id="o-email" type="email" autocomplete="email" inputmode="email" placeholder="prenom.nom@exemple.com"></label>
            <label>${tr('Nom et prénom', 'Full name')}<input type="text" id="o-nom" autocomplete="name"></label>
            <label>${tr('Établissement', 'School')}<input type="text" id="o-org" autocomplete="organization"></label>
          </fieldset>
          <p class="total">${tr('Montant', 'Amount')} : <b id="o-total">—</b></p>
          <p class="muted small">${tr('La licence sera émise pour l\'adresse e-mail du compte créé dans le logiciel : utilisez la même adresse.', 'The licence is issued for the e-mail address of the account created in the software: use the same address.')}</p>
        </form>
      </div>

      <div class="card">
        <h2><span class="num">2</span> ${tr('Payez par Mobile Money', 'Pay by Mobile Money')}</h2>
        <p>${tr('Envoyez le montant à l\'un de ces numéros, depuis votre application ou le menu de votre opérateur :', 'Send the amount to one of these numbers, from your app or your operator\'s menu:')}</p>
        <div class="pays">
${mm}
        </div>
        <p class="muted small">${tr('Indiquez la référence de commande (CMD-…) dans le motif du transfert, si l\'opérateur le permet. Gardez le SMS ou la capture de confirmation.', 'Put the order reference (CMD-…) in the transfer note, if your operator allows it. Keep the confirmation SMS or screenshot.')}</p>
        <label class="inline">${tr('Moyen de paiement utilisé', 'Payment method used')}
          <select id="o-moyen" form="order"><option value="">${tr('Pas encore payé', 'Not paid yet')}</option>${(C.mobileMoney || []).map((m) => `<option>${esc(m.operateur)}</option>`).join('')}</select>
        </label>
        <label class="inline">${tr('Référence de la transaction (facultatif)', 'Transaction reference (optional)')}<input type="text" id="o-trx" form="order" autocomplete="off"></label>
      </div>

      <div class="card">
        <h2><span class="num">3</span> ${tr('Envoyez la demande et la preuve de paiement', 'Send the request and proof of payment')}</h2>
        <p>${tr('Le message s\'ouvre dans votre WhatsApp ou votre messagerie : vérifiez-le, ajoutez la capture du paiement, puis envoyez-le.', 'The message opens in your WhatsApp or e-mail app: check it, attach the payment screenshot, then send it.')}</p>
        <p id="o-error" class="error" role="alert" hidden></p>
        <p class="muted small">${tr(`En envoyant votre commande, vous acceptez les <a href="${PAGES.cgv.fr}">conditions de vente</a>.`, `By sending your order, you accept the <a href="${PAGES.cgv.en}">terms of sale</a>.`)}</p>
        <div class="send">
          <button class="btn btn-wa" type="submit" form="order" data-send="wa">${ICON.wa} ${tr('Envoyer par WhatsApp', 'Send by WhatsApp')}</button>
          <button class="btn btn-navy" type="button" data-send="mail">${ICON.mail} ${tr('Envoyer par e-mail', 'Send by e-mail')}</button>
          <button class="btn btn-line" type="button" data-send="copy">${ICON.copy} ${tr('Copier le message', 'Copy the message')}</button>
        </div>
        <details class="preview"><summary>${tr('Voir le message', 'Show the message')}</summary><pre id="o-preview"></pre></details>
        <p class="muted small">${tr('Quand vous cliquez sur un de ces boutons, la commande et vos coordonnées sont enregistrées chez nous pour la suivre. C\'est ensuite à vous d\'envoyer le message.', 'When you click one of these buttons, we record the order and your details so we can follow it up. You then need to send the message yourself.')}</p>
      </div>

      <div class="card">
        <h2><span class="num">4</span> ${tr('Activez votre licence', 'Activate your licence')}</h2>
        <p>${tr('Après vérification du paiement, vous recevez votre clé <code>SKN1.…</code> par WhatsApp ou par e-mail. Dans SknEDU-studio : <b>Aide › Licence et édition › Activer</b>, collez la clé. L\'activation demande une connexion Internet.', 'Once the payment is checked, you receive your <code>SKN1.…</code> key by WhatsApp or e-mail. In SknEDU-studio: <b>Help › Licence and edition › Activate</b>, paste the key. Activation needs an Internet connection.')}</p>
      </div>
    </div>
    <aside class="order-side">
      <div class="card card-navy">
        <h2>${tr('Rappel des offres', 'Offers')}</h2>
        <ul class="durations">${OFFRES.map((o) => `<li><span>${esc(offreLabel(o, lang).replace(/ \(.*\)$/, ''))}</span><b>${price(o.prix, lang)}</b>${o.parPoste ? `<small>${tr(`par poste (un ordinateur), ${o.min} postes minimum`, `per seat (one computer), ${o.min} seats minimum`)}</small>` : ''}</li>`).join('')}</ul>
        <p><a href="${PAGES.pricing[lang]}">${tr('Détail des éditions', 'Edition details')} →</a></p>
      </div>
      <div class="card">
        <h2>${tr('Bon à savoir', 'Good to know')}</h2>
        ${licenceRules(lang)}
      </div>
      <div class="card">
        <h2>${tr('Une question ?', 'A question?')}</h2>
        <p><a class="btn btn-wa btn-block" href="https://wa.me/${WA}" rel="noopener" aria-label="WhatsApp ${PHONE}">${ICON.wa} <span class="nw">${PHONE}</span></a></p>
        <p><a class="btn btn-line btn-block" href="mailto:${EMAIL}">${ICON.mail} ${EMAIL}</a></p>
      </div>
    </aside>
  </div>
</section>`;
  return layout({ lang, key: 'order', body,
    title: tr('Commander une licence SknEDU-studio — Wave, MTN MoMo | ZintaServices', 'Order a SknEDU-studio licence — Wave, MTN MoMo | ZintaServices'),
    desc: tr(`Commandez votre licence SknEDU-studio : paiement Wave ou MTN MoMo au ${PHONE}, demande par WhatsApp ou e-mail, clé reçue en retour.`, `Order your SknEDU-studio licence: pay by Wave or MTN MoMo to ${PHONE}, send the request by WhatsApp or e-mail, receive your key.`) });
}

// ------------------------------------------------------------------ Confidentialité (site, commandes, PRIVACY.md)
function privacy(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const R = [
    ['Mises à jour (github.com)', 'Updates (github.com)', 'Au démarrage puis toutes les 4 heures', 'At startup and every 4 hours', 'Aucune donnée personnelle : demande de la dernière version publiée', 'No personal data: a request for the latest published version', 'Aide › Préférences › « Rechercher les mises à jour automatiquement »', 'Help › Preferences › “Check for updates automatically”'],
    ['Assistant IA (Anthropic, OpenAI, Google, Mistral)', 'AI assistant (Anthropic, OpenAI, Google, Mistral)', 'Uniquement quand l\'utilisateur lance une demande à l\'IA avec sa propre clé', 'Only when the user sends a request to the AI with their own key', 'Le texte de la demande et la page, la sélection ou le document choisi', 'The request text and the chosen page, selection or document', 'Ne pas configurer de clé ; ou IA locale (Ollama), qui ne quitte pas l\'ordinateur ; l\'administrateur peut bloquer l\'IA', 'Do not set up a key; or use the local AI (Ollama), which never leaves the computer; the administrator can block AI'],
    ['Cloud (OneDrive, Google Drive, Dropbox…)', 'Cloud (OneDrive, Google Drive, Dropbox…)', 'Uniquement si l\'utilisateur enregistre dans un dossier synchronisé ou active la sauvegarde automatique', 'Only if the user saves to a synced folder or turns on automatic backup', 'Le document enregistré, transmis par l\'application officielle du service', 'The saved document, sent by the service\'s official app', 'Ne pas activer la sauvegarde automatique ; l\'administrateur peut bloquer le cloud', 'Do not turn on automatic backup; the administrator can block the cloud'],
    ['Classe connectée (réseau local)', 'Connected classroom (local network)', 'Uniquement quand l\'enseignant démarre un partage', 'Only when the teacher starts sharing', 'Le document partagé, aux appareils de la classe connectés au même réseau', 'The shared document, to classroom devices on the same network', 'Arrêter le partage (arrêt automatique à la fermeture)', 'Stop sharing (stops automatically on exit)'],
    ['Notifications d\'administration (ntfy)', 'Administration notifications (ntfy)', 'Uniquement si l\'administrateur de l\'établissement les configure', 'Only if the school administrator sets them up', 'Type d\'évènement, poste et utilisateur concernés', 'Event type, computer and user concerned', 'Console d\'administration', 'Administration console'],
    ['Activation des licences (service de l\'éditeur, Cloudflare)', 'Licence activation (publisher\'s service, Cloudflare)', 'Uniquement pour activer, désactiver ou revérifier une licence (au plus une fois par 12 h)', 'Only to activate, deactivate or re-check a licence (at most once every 12 h)', 'Clé de licence, adresse e-mail du compte, identifiant anonyme du poste', 'Licence key, account e-mail address, anonymous computer identifier', 'Ne pas activer de licence en ligne ; la version gratuite et l\'essai fonctionnent sans connexion', 'Do not activate a licence online; the free version and the trial work offline'],
    ['Commande d\'une licence', 'Ordering a licence', 'Uniquement si vous envoyez la demande (Aide › Obtenir une licence)', 'Only if you send the request (Help › Get a licence)', 'Adresse e-mail, nom, établissement, code du poste, offre choisie — envoyés à l\'éditeur par WhatsApp ou e-mail, depuis votre propre application', 'E-mail address, name, school, computer code, chosen offer — sent to the publisher by WhatsApp or e-mail, from your own app', 'Ne pas envoyer de demande', 'Do not send a request'],
    ['Compte et essai', 'Account and trial', 'Au premier démarrage', 'On first start', '<b>Rien n\'est envoyé</b> : l\'adresse e-mail, le nom et l\'établissement saisis restent sur l\'ordinateur, avec la date de début de l\'essai', '<b>Nothing is sent</b>: the e-mail address, name and school you enter stay on the computer, with the trial start date', '—', '—'],
    ['Installation d\'outils (winget, Ollama)', 'Installing tools (winget, Ollama)', 'Uniquement sur demande explicite (LibreOffice, Google Drive, IA locale…)', 'Only on explicit request (LibreOffice, Google Drive, local AI…)', 'Aucune donnée personnelle', 'No personal data', 'Ne pas lancer l\'installation', 'Do not start the installation'],
  ];
  const H = [tr('Connexion', 'Connection'), tr('Quand', 'When'), tr('Données envoyées', 'Data sent'), tr('Comment la désactiver', 'How to turn it off')];
  const rows = R.map((r) => `<tr><th scope="row" data-label="${H[0]}">${tr(r[0], r[1])}</th><td data-label="${H[1]}">${tr(r[2], r[3])}</td><td data-label="${H[2]}">${tr(r[4], r[5])}</td><td data-label="${H[3]}">${tr(r[6], r[7])}</td></tr>`).join('\n');
  const body = `${pageHead(tr('Confidentialité', 'Privacy'), tr('Ce site ne dépose aucun cookie et ne mesure la fréquentation que de façon anonyme. Le logiciel SknEDU-studio fonctionne hors connexion, sans statistiques d\'utilisation.', 'This website sets no cookies and only measures traffic anonymously. The SknEDU-studio software works offline, with no usage statistics.'))}
<section class="sec">
  <div class="wrap prose">
    <h2>${tr('Ce site', 'This website')}</h2>
    <ul>
      <li>${tr('<b>Aucun cookie</b> et aucun traceur publicitaire. Pour fonctionner hors connexion, le site garde une copie de ses pages sur votre appareil, retient les numéros de version déjà vus pour vous signaler une nouvelle version, et garde le contenu de votre panier : ces données restent sur l\'appareil et ne nous sont jamais envoyées. La fréquentation est mesurée par Cloudflare Web Analytics, sans cookie ni identifiant personnel : nombre de visites, pages vues, pays et type d\'appareil, en chiffres globaux uniquement.', '<b>No cookies</b> and no advertising trackers. To work offline, the site keeps a copy of its pages on your device and remembers the version numbers you have seen, to tell you about new versions, and keeps the contents of your cart: this data stays on the device and is never sent to us. Traffic is measured by Cloudflare Web Analytics, without cookies or personal identifiers: number of visits, pages viewed, country and device type, as totals only.')}</li>
      <li>${tr('<b>Commandes</b> : quand vous validez votre panier ou une commande de licence, nous enregistrons les articles, le total, les coordonnées saisies, le code du poste et le paiement que vous indiquez. Ces données servent à suivre la commande et la licence, et seul l\'administrateur du site les voit. Une empreinte de votre adresse IP est gardée 2 jours environ contre les envois en série. Pour les faire corriger ou supprimer, écrivez-nous. Tant que vous n\'avez rien validé, le panier reste sur votre appareil.', '<b>Orders</b>: when you submit your cart or a licence order, we record the items, the total, the details you entered, the computer code and the payment you mention. This data is used to follow up the order and the licence, and only the site administrator sees it. A fingerprint of your IP address is kept for about 2 days to prevent repeated submissions. To have it corrected or deleted, write to us. Until you submit, the cart stays on your device.')}</li>
      <li>${tr('<b>Commentaires</b> : le nom et le texte que vous envoyez sont enregistrés, puis publiés seulement après validation. Une empreinte de votre adresse IP, qui ne permet pas de la lire directement, est gardée 2 jours environ pour limiter les envois en série. N\'écrivez aucune information médicale. Pour retirer un commentaire, écrivez-nous.', '<b>Comments</b>: the name and text you send are stored, then published only after approval. A fingerprint of your IP address, which cannot be read directly, is kept for about 2 days to limit repeated submissions. Do not write any medical information. To remove a comment, message us.')}</li>
      <li>${tr('Certaines vidéos peuvent être hébergées par YouTube : rien n\'est chargé depuis YouTube avant que vous ne lanciez la lecture.', 'Some videos may be hosted by YouTube: nothing is loaded from YouTube until you press play.')}</li>
      <li>${tr('Le site est hébergé par Cloudflare (Cloudflare Pages), qui peut traiter des données techniques de connexion (adresse IP, navigateur) pour acheminer les pages et protéger le service.', 'The site is hosted by Cloudflare (Cloudflare Pages), which may process technical connection data (IP address, browser) to deliver pages and protect the service.')}</li>
      <li>${STUDIO_ZINTA ? tr('Les logiciels se téléchargent depuis telechargements.zintaservices.com, hébergé par Cloudflare (R2), qui reçoit les mêmes données techniques de connexion que pour ce site.', 'Software downloads come from telechargements.zintaservices.com, hosted by Cloudflare (R2), which receives the same technical connection data as for this site.') : tr('La page Télécharger demande à GitHub (api.github.com) le numéro et les fichiers de la dernière version, et les téléchargements se font depuis GitHub : GitHub reçoit alors les mêmes données techniques de connexion.', 'The Download page asks GitHub (api.github.com) for the number and files of the latest version, and downloads come from GitHub: GitHub then receives the same technical connection data.')}</li>
    </ul>
    <h2>${tr('Vos demandes et commandes', 'Your requests and orders')}</h2>
    <p>${tr('Les informations que vous nous envoyez (nom, téléphone, adresse e-mail, ville ou adresse de livraison, articles demandés, preuve de paiement et, pour une licence, l\'adresse e-mail du compte et le code du poste) servent uniquement à vous répondre, à traiter et livrer votre commande et à émettre votre licence. Elles ne sont ni vendues ni cédées. Vous pouvez demander à les consulter ou à les supprimer en nous écrivant.', 'The information you send us (name, phone, e-mail address, town or delivery address, items requested, proof of payment and, for a licence, the account e-mail address and computer code) is used only to reply to you, process and deliver your order and issue your licence. It is never sold or passed on. You can ask to see or delete it by writing to us.')}</p>

    <h2>${tr('Le logiciel SknEDU-studio', 'The SknEDU-studio software')}</h2>
    <p>${tr('SknEDU-studio fonctionne <b>hors connexion</b>. Le logiciel ne collecte aucune donnée personnelle, n\'envoie <b>aucune statistique d\'utilisation</b> et ne transfère aucune information vers un autre système en réseau, sauf dans les cas suivants, tous visibles et à l\'initiative de l\'utilisateur ou de son administrateur :', 'SknEDU-studio works <b>offline</b>. The software collects no personal data, sends <b>no usage statistics</b> and transfers no information to any other networked system, except in the following cases, all visible and started by the user or their administrator:')}</p>
  </div>
  <div class="wrap">
    <div class="table-wrap"><table class="rt">
      <thead><tr>${H.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
      <tbody>
${rows}
      </tbody>
    </table></div>
  </div>
  <div class="wrap prose">
    <p>${tr('Le compte (adresse e-mail obligatoire, nom et établissement facultatifs) et la date de début de l\'essai sont enregistrés sur l\'ordinateur, chiffrés (AES-256-GCM). Ces informations servent uniquement à l\'essai et à la vérification de la licence ; elles ne sont transmises à personne. Elles sont conservées après la désinstallation pour que l\'essai ne puisse pas être recommencé sur le même poste.', 'The account (e-mail address required, name and school optional) and the trial start date are stored on the computer, encrypted (AES-256-GCM). This information is used only for the trial and to check the licence; it is passed on to no one. It is kept after uninstalling so that the trial cannot be restarted on the same computer.')}</p>
    <p>${tr('Les clés d\'API de l\'assistant IA sont chiffrées sur l\'ordinateur et ne sont jamais envoyées ailleurs qu\'au fournisseur choisi. Les documents ouverts restent sur l\'ordinateur ; leurs copies de récupération (documents non enregistrés) sont chiffrées (AES-256-GCM).', 'AI assistant API keys are encrypted on the computer and are never sent anywhere other than the chosen provider. Opened documents stay on the computer; their recovery copies (unsaved documents) are encrypted (AES-256-GCM).')}</p>
    <p>${tr('Notes attribuées avec l\'outil « Noter » : la note, le barème et l\'appréciation de chaque page sont enregistrés dans les propriétés du PDF (en plus de leur affichage sur la copie), pour que le relevé des notes fonctionne après réouverture. Ils accompagnent donc le fichier s\'il est partagé ; un PDF ne contenant qu\'une copie ne contient que la note de cette copie.', 'Marks given with the “Grade” tool: the mark, the scale and the comment for each page are saved in the PDF properties (as well as being shown on the paper), so that the grade summary still works after reopening. They therefore travel with the file if it is shared; a PDF containing a single paper only contains that paper\'s mark.')}</p>
    <p>${tr('Composants tiers : les services ci-dessus appliquent leur propre politique de confidentialité lorsque l\'utilisateur choisit de les utiliser.', 'Third-party components: the services above apply their own privacy policy when the user chooses to use them.')}</p>
    <h2>${tr('Contact', 'Contact')}</h2>
    <p>${tr(`Pour toute question sur vos données : <a href="mailto:${EMAIL}">${EMAIL}</a> ou WhatsApp ${PHONE}. Pour un problème du logiciel : <a href="${REPO}/issues" rel="noopener">GitHub › Issues</a>.`, `For any question about your data: <a href="mailto:${EMAIL}">${EMAIL}</a> or WhatsApp ${PHONE}. For a software issue: <a href="${REPO}/issues" rel="noopener">GitHub › Issues</a>.`)}</p>
  </div>
</section>`;
  return layout({ lang, key: 'privacy', body,
    title: tr('Confidentialité — ZintaServices', 'Privacy — ZintaServices'),
    desc: tr('Confidentialité chez ZintaServices : pas de cookies sur le site, usage des données de commande, et fonctionnement hors connexion du logiciel SknEDU-studio.', 'Privacy at ZintaServices: no cookies on the website, how order data is used, and how the SknEDU-studio software works offline.') });
}

// ------------------------------------------------------------------ Contact
function contact(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const etab = OFFRES.find((o) => o.edition === 'etablissement');
  const L = (href, txt) => `<a href="${href}">${txt}</a>`;
  const QR = [
    ['prix tarif coût combien licence enseignant établissement poste price cost licence', tr('Combien coûte SknEDU-studio ?', 'How much is SknEDU-studio?'),
      tr(`Licence Enseignant dès ${price(OFFRES[0].prix, 'fr')} pour 3 mois ; licence Établissement ${price(etab.prix, 'fr')} par poste et par an, ${etab.min} postes minimum. Version gratuite et essai de 30 jours. ${L(PAGES.pricing.fr, 'Voir les tarifs')} ou ${L(PAGES.ecoles.fr + '#simulateur', 'calculer un devis')}.`,
        `Teacher licence from ${price(OFFRES[0].prix, 'en')} for 3 months; School licence ${price(etab.prix, 'en')} per seat per year, ${etab.min} seats minimum. Free version and 30-day trial. ${L(PAGES.pricing.en, 'See prices')} or ${L(PAGES.ecoles.en + '#simulateur', 'calculate a quote')}.`)],
    ['télécharger installer installation download install windows mac linux', tr('Comment installer SknEDU-studio ?', 'How do I install SknEDU-studio?'),
      tr(`Téléchargez la version pour votre système sur la ${L(PAGES.download.fr, 'page Télécharger')}, puis lancez l'installateur. Windows 10 ou 11, macOS et Linux.`, `Download the version for your system from the ${L(PAGES.download.en, 'Download page')}, then run the installer. Windows 10 or 11, macOS and Linux.`)],
    ['bloqué refuse smartscreen windows protège blocked refuses protected', tr('Windows bloque l\'installation', 'Windows blocks the installation'),
      tr(`L'installateur n'est pas encore signé. Prenez la ${L(PAGES.download.fr + '#windows', 'version sans installation')} (.zip), extrayez-la puis lancez SknEDU-studio.exe : elle fonctionne et se met à jour normalement.`, `The installer is not signed yet. Take the ${L(PAGES.download.en + '#windows', 'no-install version')} (.zip), extract it and run SknEDU-studio.exe: it works and updates normally.`)],
    ['payer paiement wave mtn momo mobile money pay payment', tr('Comment payer ?', 'How do I pay?'),
      tr(`Par Wave ou MTN Mobile Money, au nom de ${VENDEUR}, puis envoyez le numéro de transaction sur WhatsApp ou par e-mail. ${L(PAGES.order.fr, 'Commander une licence')}.`, `With Wave or MTN Mobile Money, in the name of ${VENDEUR}, then send the transaction number on WhatsApp or by e-mail. ${L(PAGES.order.en, 'Order a licence')}.`)],
    ['ordinateur changer pc transférer nouveau computer move transfer new', tr('Puis-je changer d\'ordinateur ?', 'Can I move to another computer?'),
      tr('Oui. Désactivez la licence sur l\'ancien PC (Aide › Licence et édition), puis activez la même clé sur le nouveau : elle garde ses jours restants.', 'Yes. Deactivate the licence on the old PC (Help › Licence and edition), then activate the same key on the new one: it keeps its remaining days.')],
    ['mémoire thèse plagiat similitude ia sknia detector thesis plagiarism similarity ai', tr('Vérifier un mémoire ou une thèse', 'Check a dissertation or thesis'),
      tr(`SknIADetector mesure le taux de similitude et repère les marques d'écriture IA. 3 000 FCFA par an, 15 jours d'essai gratuit en ligne. ${L(PAGES.sknia.fr, 'En savoir plus')}.`, `SknIADetector measures the similarity rate and spots signs of AI writing. 3,000 FCFA per year, 15-day free online trial. ${L(PAGES.sknia.en, 'Learn more')}.`)],
    ['école gestion finances scolarité vacations sge suivi school management finance fees', tr('Logiciels de gestion pour les écoles', 'School management software'),
      tr(`Calculateur des vacations (5 000 FCFA par école et par an), Suivi financier (5 000 FCFA, paiement unique) et SGE (${price(PRIX_SGE, 'fr')} par établissement et par an). ${L(PAGES.logiciels.fr, 'Voir tous les logiciels')}.`, `Teaching hours calculator (5,000 FCFA per school per year), Financial tracker (5,000 FCFA, one-time) and SGE (${price(PRIX_SGE, 'en')} per school per year). ${L(PAGES.logiciels.en, 'See all software')}.`)],
    ['fournitures cahiers liste rentrée matériel ordinateur supplies notebooks list equipment', tr('Fournitures et matériel', 'Supplies and equipment'),
      tr(`Envoyez votre liste, ou sa photo, depuis la ${L(PAGES.fournitures.fr + '#demande', 'page Fournitures')} : nous répondons avec un devis.`, `Send your list, or a photo of it, from the ${L(PAGES.fournitures.en + '#demande', 'Supplies page')}: we reply with a quote.`)],
  ];
  const assistant = `<section class="sec sec-alt" id="assistant">
  <div class="wrap narrow">
    <h2 class="h2c">${tr('Assistant Zinta : réponses immédiates', 'Zinta assistant: instant answers')}</h2>
    <div class="zinta" data-zinta data-wa="${WA}">
      <label>${tr('Votre question', 'Your question')}<input type="search" placeholder="${tr('Ex. : prix, installation, paiement…', 'E.g. price, installation, payment…')}" autocomplete="off" maxlength="200"></label>
      <div class="zinta-list">${QR.map(([k, q, a]) => `<details data-k="${esc(k)}"><summary>${q}</summary><p>${a}</p></details>`).join('\n')}</div>
      <p class="zinta-vide" hidden>${tr('Pas de réponse toute prête à cette question.', 'No ready answer to this question.')}</p>
      <p><button type="button" class="btn btn-wa" data-zinta-humain>${ICON.wa} ${tr('Poser la question à un conseiller', 'Ask an adviser')}</button></p>
      <p class="muted small">${tr('Les réponses sont tirées des informations de ce site. Votre question n\'est envoyée que si vous cliquez sur le bouton WhatsApp.', 'Answers come from the information on this site. Your question is only sent if you click the WhatsApp button.')}</p>
    </div>
  </div>
</section>`;
  const body = `${pageHead(tr('Contact', 'Contact'), tr('Une question, une liste de produits, un devis pour votre école ou votre entreprise, une licence SknEDU-studio ? Écrivez-nous.', 'A question, a list of products, a quote for your school or business, a SknEDU-studio licence? Get in touch.'))}
<section class="sec">
  <div class="wrap contact-grid">
    <article class="card contact-card"><span class="big-ic ic-wa">${ICON.wa}</span><h2>WhatsApp</h2><p>${tr('Le moyen le plus rapide : questions, demandes de produits, commandes, aide à l\'installation du logiciel.', 'The quickest way: questions, product requests, orders, help installing the software.')}</p><p class="big"><a href="tel:+${WA}">${PHONE.replace(/ /g, ' ')}</a></p><a class="btn btn-wa" href="https://wa.me/${WA}" rel="noopener">${tr('Écrire sur WhatsApp', 'Message on WhatsApp')}</a></article>
    <article class="card contact-card"><span class="big-ic ic-mail">${ICON.mail}</span><h2>E-mail</h2><p>${tr('Pour les commandes, les devis et les factures.', 'For orders, quotes and invoices.')}</p><p class="big">${EMAIL.replace('@', '<wbr>@')}</p><a class="btn btn-navy" href="mailto:${EMAIL}">${tr('Envoyer un e-mail', 'Send an e-mail')}</a></article>
    <article class="card contact-card"><span class="big-ic ic-mm">📱</span><h2>Mobile Money</h2><p>${tr(`Wave ou MTN MoMo, au nom de ${VENDEUR}, après confirmation de votre commande.`, `Wave or MTN MoMo, in the name of ${VENDEUR}, once your order is confirmed.`)}</p><p class="big">${PHONE}</p><button class="btn btn-line" type="button" data-copy="${esc(C.whatsapp)}">${ICON.copy} ${tr('Copier le numéro', 'Copy the number')}</button></article>
    <article class="card contact-card"><span class="big-ic ic-gh">${ICON.gh}</span><h2>${tr('Logiciel : signaler un problème', 'Software: report a problem')}</h2><p>${tr('Un bogue ou une idée pour SknEDU-studio ? Le code source est public.', 'A bug or an idea for SknEDU-studio? The source code is public.')}</p><p class="big">GitHub</p><a class="btn btn-line" href="${REPO}/issues" rel="noopener">${tr('Ouvrir une demande', 'Open an issue')}</a></article>
  </div>
  <div class="wrap narrow">
    <p class="center muted">${tr('Pour une question de licence, indiquez l\'adresse e-mail de votre compte SknEDU-studio.', 'For a licence question, please give the e-mail address of your SknEDU-studio account.')}<br>${VENDEUR} — ${TITULAIRE} — Côte d'Ivoire</p>
  </div>
</section>
${assistant}`;
  return layout({ lang, key: 'contact', body,
    title: tr('Contact — ZintaServices', 'Contact us — ZintaServices'),
    desc: tr(`Contactez ZintaServices : WhatsApp ${PHONE}, e-mail ${EMAIL}. Logiciel SknEDU-studio, fournitures, produits bio, électronique.`, `Contact ZintaServices: WhatsApp ${PHONE}, e-mail ${EMAIL}. SknEDU-studio software, supplies, organic products, electronics.`) });
}

// ------------------------------------------------------------------ Conditions de vente
/** RCCM et siège : ajoutés par le serveur quand l'administrateur les a verrouillés (onglet Entreprise). */
const IDENTITE = (tr) => `<span class="identite" data-entreprise="rccm" hidden>RCCM${tr(' : ', ': ')}</span><span class="identite" data-entreprise="adresse" hidden>${tr('Siège : ', 'Registered office: ')}</span>`;
function cgv(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en), li = (l) => `<ul>${l.map((x) => `<li>${x}</li>`).join('')}</ul>`;
  const mail = `<a href="mailto:${EMAIL}">${EMAIL}</a>`, wa = `<a href="https://wa.me/${WA}" rel="noopener">WhatsApp ${PHONE}</a>`;
  const body = `${pageHead(tr('Conditions de vente', 'Terms of sale'), tr('Livraison partout en Afrique, licences remises après paiement, 15 jours pour changer d\'avis sur un produit.', 'Delivery across Africa, licences sent after payment, 15 days to change your mind about a product.'))}
<section class="sec">
  <div class="wrap prose">
    <h2>${tr('Vendeur', 'Seller')}</h2>
    <p><b>${VENDEUR}</b>, ${TITULAIRE}, Côte d'Ivoire<br>${IDENTITE(tr)}${wa}<br>${mail}</p>
    <p>${tr('Ces conditions s\'appliquent aux commandes passées sur ce site, par WhatsApp ou par e-mail. Commander signifie les accepter.', 'These terms apply to orders placed on this website, by WhatsApp or by e-mail. Placing an order means accepting them.')}</p>

    <h2>${tr('Commande, prix et paiement', 'Order, price and payment')}</h2>
    ${li([tr('Les prix sont en francs CFA (FCFA). Nous confirmons la disponibilité, le prix et les frais de livraison avant tout paiement.', 'Prices are in CFA francs (FCFA). We confirm availability, price and delivery cost before any payment.'),
      tr(`Le paiement se fait par Wave ou MTN MoMo au ${PHONE} (${VENDEUR}). La commande est ferme quand nous avons vérifié le paiement.`, `Payment is made by Wave or MTN MoMo to ${PHONE} (${VENDEUR}). The order is final once we have checked the payment.`),
      tr('Si un article payé n\'est plus disponible, vous choisissez entre un article équivalent et un remboursement complet.', 'If a paid item is no longer available, you choose between an equivalent item and a full refund.')])}

    <h2>${tr('Livraison des produits', 'Product delivery')}</h2>
    ${li([tr('Nous livrons partout en Afrique. Le retrait est aussi possible, sur rendez-vous.', 'We deliver across Africa. Pick-up by appointment is also possible.'),
      tr('Les frais et le délai dépendent du pays, du poids et du transporteur. Ils vous sont indiqués par écrit avant le paiement.', 'Cost and delivery time depend on the country, weight and carrier. You receive them in writing before paying.'),
      tr('Hors de Côte d\'Ivoire, les droits de douane et taxes du pays d\'arrivée sont à la charge du client.', 'Outside Côte d\'Ivoire, customs duties and taxes in the destination country are paid by the customer.'),
      tr('Nous restons responsables du colis jusqu\'à sa remise. Vérifiez-le à l\'arrivée et signalez tout dommage, avec des photos si possible.', 'We remain responsible for the parcel until it is handed over. Check it on arrival and report any damage, with photos if possible.'),
      tr('Si le colis n\'est pas livré 15 jours après la date annoncée, vous pouvez annuler la commande et être remboursé entièrement.', 'If the parcel is not delivered 15 days after the announced date, you can cancel the order and get a full refund.')])}

    <h2>${tr('Remise des licences de logiciels', 'Software licence delivery')}</h2>
    ${li([tr('La clé de licence, ou l\'accès au logiciel, est remis après vérification du paiement, par WhatsApp ou par e-mail.', 'The licence key, or access to the software, is provided once the payment is checked, by WhatsApp or e-mail.'),
      tr('Aucune clé n\'est remise avant le paiement. Quand un essai gratuit existe, il permet de vérifier que le logiciel vous convient.', 'No key is provided before payment. Where a free trial exists, it lets you check that the software suits you.')])}

    <h2>${tr('Changer d\'avis sur un produit', 'Changing your mind about a product')}</h2>
    ${li([tr('Vous avez 15 jours après la réception pour nous demander un retour, sans donner de raison.', 'You have 15 days after receiving a product to ask for a return, without giving a reason.'),
      tr('Le produit doit revenir complet, non utilisé et dans son emballage d\'origine. Les frais de retour sont à votre charge.', 'The product must come back complete, unused and in its original packaging. You pay the return cost.'),
      tr('Pour des raisons d\'hygiène et de santé, les compléments alimentaires, aliments et produits de soin ouverts ne sont pas repris. Les articles fabriqués sur mesure non plus.', 'For hygiene and health reasons, opened food supplements, food and care products cannot be returned. Neither can made-to-order items.')])}

    <h2>${tr('Produit abîmé, défectueux ou différent', 'Damaged, faulty or wrong product')}</h2>
    <p>${tr('Écrivez-nous dès que vous le constatez, si possible dans les 7 jours après la réception. Nous échangeons le produit ou nous le remboursons, frais de retour compris. Les garanties prévues par la loi restent applicables après ce délai.', 'Write to us as soon as you notice it, if possible within 7 days of receiving it. We exchange or refund the product, including the return cost. Guarantees provided by law still apply after that period.')}</p>

    <h2>${tr('Remboursement d\'une licence', 'Licence refunds')}</h2>
    ${li([tr('Tant que la clé ou l\'accès n\'a pas été remis, vous pouvez annuler et être remboursé entièrement.', 'Until the key or access has been provided, you can cancel and get a full refund.'),
      tr('Une fois la clé ou l\'accès remis, la licence n\'est plus remboursable, sauf si le logiciel ne fonctionne pas comme décrit et que nous ne corrigeons pas le problème dans les 15 jours.', 'Once the key or access has been provided, the licence is no longer refundable, unless the software does not work as described and we do not fix the problem within 15 days.')])}

    <h2>${tr('Délai et moyen de remboursement', 'Refund time and method')}</h2>
    <p>${tr('Nous remboursons par le moyen utilisé pour payer, dans les 14 jours qui suivent la réception du produit retourné ou, sans retour, l\'acceptation de votre demande.', 'We refund using the payment method you used, within 14 days of receiving the returned product or, when there is nothing to return, of accepting your request.')}</p>

    <h2>${tr('Demander un retour ou faire une réclamation', 'Requesting a return or making a complaint')}</h2>
    <p>${tr(`Écrivez-nous sur ${wa} ou à ${mail}, avec la référence de votre commande (CMD-…). Nous cherchons d'abord une solution avec vous. Sans accord, le droit ivoirien s'applique et les tribunaux compétents peuvent être saisis.`, `Write to us on ${wa} or at ${mail}, with your order reference (CMD-…). We first look for a solution with you. Failing agreement, the law of Côte d'Ivoire applies and the competent courts may be called upon.`)}</p>
    <p>${tr('Ces conditions ne réduisent aucun droit que la loi vous accorde.', 'These terms do not reduce any right the law gives you.')}</p>
    <p class="muted small">${tr('Version du 30 décembre 2026.', 'Version of 30 December 2026.')}</p>
  </div>
</section>`;
  return layout({ lang, key: 'cgv', body, title: tr('Conditions de vente — ZintaServices', 'Terms of sale — ZintaServices'),
    desc: tr('Conditions de vente de ZintaServices : livraison partout en Afrique, remise des licences après paiement, retours sous 15 jours et remboursements.', 'ZintaServices terms of sale: delivery across Africa, licences sent after payment, 15-day returns and refunds.') });
}

// ------------------------------------------------------------------ Mentions légales
function legal(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const body = `${pageHead(tr('Mentions légales', 'Legal notice'), '')}
<section class="sec">
  <div class="wrap prose">
    <h2>${tr('Éditeur du site', 'Website publisher')}</h2>
    <p><b>${VENDEUR}</b><br>${tr('Titulaire', 'Owner')} : ${TITULAIRE}<br>${ADRESSE ? `${esc(ADRESSE)}, ` : ''}Côte d'Ivoire<br>${RCCM ? `RCCM : ${esc(RCCM)}<br>` : IDENTITE(tr)}WhatsApp / ${tr('téléphone', 'phone')} : ${PHONE}<br>E-mail : <a href="mailto:${EMAIL}">${EMAIL}</a></p>
    <p>${tr('Directeur de la publication', 'Publication director')} : ${TITULAIRE}.</p>
    <p>${tr('Activités : édition et vente du logiciel SknEDU-studio ; vente de fournitures scolaires et de bureau, de compléments alimentaires et produits bio, d\'appareils et accessoires électroniques et informatiques.', 'Activities: publishing and selling the SknEDU-studio software; selling school and office supplies, food supplements and organic products, electronic and computer devices and accessories.')}</p>

    <h2>${tr('Hébergement', 'Hosting')}</h2>
    <p>Cloudflare, Inc. (Cloudflare Pages), 101 Townsend St, San Francisco, CA 94107, ${tr('États-Unis', 'United States')} — <a href="https://www.cloudflare.com" rel="noopener">www.cloudflare.com</a>.</p>
    <p>${STUDIO_ZINTA ? tr('Les fichiers d\'installation des logiciels sont distribués depuis telechargements.zintaservices.com (Cloudflare R2) ; le code source est publié sur', 'The software installers are distributed from telechargements.zintaservices.com (Cloudflare R2); the source code is published on') : tr('Les fichiers d\'installation du logiciel sont distribués par GitHub', 'The software installers are distributed via GitHub')} (<a href="${RELEASES}" rel="noopener">github.com/ZintaSkn/edupdf-studio</a>).</p>

    <h2>${tr('Vente de produits', 'Product sales')}</h2>
    <ul>
      <li>${tr('Les produits présentés sur ce site sont des exemples de ce que nous proposons. La disponibilité et le prix de chaque article sont communiqués sur demande (WhatsApp ou e-mail), avant toute commande.', 'The products shown on this website are examples of what we offer. The availability and price of each item are given on request (WhatsApp or e-mail), before any order.')}</li>
      <li>${tr(`Le paiement se fait par Wave ou MTN MoMo au ${PHONE} (${VENDEUR}), après confirmation de la commande. Livraison, retour et remboursement : voir les <a href="${PAGES.cgv.fr}">conditions de vente</a>.`, `Payment is made by Wave or MTN MoMo to ${PHONE} (${VENDEUR}), once the order is confirmed. Delivery, returns and refunds: see the <a href="${PAGES.cgv.en}">terms of sale</a>.`)}</li>
      <li>${tr('Compléments alimentaires : ce ne sont pas des médicaments ; ils ne remplacent ni une alimentation variée et équilibrée, ni un traitement médical. Respectez la dose journalière et demandez l\'avis d\'un professionnel de santé en cas de doute.', 'Food supplements: they are not medicines; they replace neither a varied and balanced diet nor medical treatment. Follow the daily dose and ask a health professional if in doubt.')}</li>
    </ul>

    <h2>${tr('Vente des licences SknEDU-studio', 'SknEDU-studio licence sales')}</h2>
    <ul>
      <li>${tr('Une licence donne accès aux fonctions Premium de SknEDU-studio pour la durée achetée. Les offres et prix en vigueur sont ceux de la page', 'A licence gives access to SknEDU-studio\'s Premium features for the purchased period. Current offers and prices are those on the')} <a href="${PAGES.pricing[lang]}">${tr('Éditions et tarifs', 'Editions and pricing')}</a>${tr('', ' page')}.</li>
      <li>${tr(`Le paiement se fait par Wave ou MTN MoMo au ${PHONE} (${VENDEUR}). La clé de licence est envoyée par WhatsApp ou par e-mail après vérification du paiement.`, `Payment is made by Wave or MTN MoMo to ${PHONE} (${VENDEUR}). The licence key is sent by WhatsApp or e-mail once the payment is checked.`)}</li>
      <li>${tr('La licence est liée à l\'adresse e-mail du compte, active sur un seul ordinateur à la fois, transférable vers un autre poste pour ses jours restants ; deux licences au plus se cumulent sur un poste.', 'The licence is tied to the account e-mail address, active on one computer at a time, transferable to another computer for its remaining days; up to two licences can be stacked on one computer.')}</li>
      <li>${tr('L\'essai gratuit de 30 jours permet de vérifier que le logiciel convient avant tout achat.', 'The 30-day free trial lets you check that the software suits you before buying.')}</li>
    </ul>
    <p>${tr(`Pour toute question ou réclamation sur une commande : <a href="mailto:${EMAIL}">${EMAIL}</a> ou WhatsApp ${PHONE}.`, `For any question or complaint about an order: <a href="mailto:${EMAIL}">${EMAIL}</a> or WhatsApp ${PHONE}.`)}</p>

    <h2>${tr('Propriété intellectuelle', 'Intellectual property')}</h2>
    <p>${tr(`Le <b>code</b> de SknEDU-studio est un logiciel libre, publié sous licence <a href="https://www.gnu.org/licenses/agpl-3.0.html" rel="noopener">GNU AGPL-3.0</a> (Copyright © ${YEAR} ${TITULAIRE}) : vous pouvez l'utiliser, l'étudier, le modifier et le redistribuer selon les termes de cette licence.`, `SknEDU-studio's <b>code</b> is free software, published under the <a href="https://www.gnu.org/licenses/agpl-3.0.html" rel="noopener">GNU AGPL-3.0</a> licence (Copyright © ${YEAR} ${TITULAIRE}): you may use, study, modify and redistribute it under the terms of that licence.`)}</p>
    <p>${tr(`La <b>marque</b> est différente : les noms « SknEDU-studio » et « SknEDU », le logo et l'icône sont réservés à leur titulaire, ${TITULAIRE}. Une version modifiée doit porter un autre nom et un autre logo. Détails : <a href="${REPO}/blob/main/TRADEMARK.md" rel="noopener">politique de marque</a>.`, `The <b>trademark</b> is different: the names “SknEDU-studio” and “SknEDU”, the logo and the icon are reserved to their owner, ${TITULAIRE}. A modified version must use another name and logo. Details: <a href="${REPO}/blob/main/TRADEMARK.md" rel="noopener">trademark policy</a>.`)}</p>
    <p>${tr(`Les textes, captures d'écran et visuels de ce site appartiennent à ${VENDEUR}. Les marques des produits proposés et les noms Wave, MTN MoMo, WhatsApp, Windows, macOS, Linux et des services d'IA cités appartiennent à leurs propriétaires respectifs.`, `The texts, screenshots and visuals on this website belong to ${VENDEUR}. The brands of the products offered and the names Wave, MTN MoMo, WhatsApp, Windows, macOS, Linux and the AI services mentioned belong to their respective owners.`)}</p>

    <h2>${tr('Données personnelles', 'Personal data')}</h2>
    <p>${tr('Voir la page', 'See the')} <a href="${PAGES.privacy[lang]}">${tr('Confidentialité', 'Privacy')}</a>${tr('.', ' page.')}</p>

    <h2>${tr('Garantie du logiciel', 'Software warranty')}</h2>
    <p>${tr('Comme tout logiciel publié sous licence AGPL-3.0, SknEDU-studio est fourni sans garantie, dans les limites prévues par cette licence et par la loi applicable.', 'Like all software published under the AGPL-3.0 licence, SknEDU-studio is provided without warranty, within the limits set by that licence and by applicable law.')}</p>
  </div>
</section>`;
  return layout({ lang, key: 'legal', body,
    title: tr('Mentions légales — ZintaServices', 'Legal notice — ZintaServices'),
    desc: tr(`Mentions légales de ZintaServices : éditeur ${TITULAIRE}, hébergement, vente de produits et de licences SknEDU-studio, propriété intellectuelle.`, `ZintaServices legal notice: publisher ${TITULAIRE}, hosting, sale of products and SknEDU-studio licences, intellectual property.`) });
}

// ------------------------------------------------------------------ 404
function notFound() {
  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page introuvable — ZintaServices</title><meta name="robots" content="noindex">
<link rel="icon" href="/img/zinta.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/site.css?v=${ASSET_V}"></head>
<body class="nf">
<main class="wrap nf-box">
  <a href="/"><img src="/img/zinta.svg" width="96" height="96" alt="ZintaServices"></a>
  <h1>Page introuvable</h1>
  <p>Cette page n'existe pas ou a été déplacée.</p>
  <p class="cta"><a class="btn btn-gold" href="/">Accueil</a> ${MENU.map((k) => `<a class="btn btn-line" href="${PAGES[k].fr}">${NAV.find((n) => n[0] === k)[1]}</a>`).join(' ')} <a class="btn btn-line" href="/contact/">Contact</a></p>
  <p lang="en" class="muted">Page not found — <a href="/en/">English home page</a></p>
</main>
</body>
</html>
`;
}

// ------------------------------------------------------------------ écriture
function write(rel, content) {
  const f = path.join(OUT, rel.replace(/\/$/, '/index.html').replace(/^\//, ''));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
}
function panier(lang) {
  const tr = (fr, en) => (lang === 'fr' ? fr : en);
  const sections = MENU.map((k) => `<a class="btn btn-line" href="${PAGES[k][lang]}">${NAV.find((n) => n[0] === k)[lang === 'fr' ? 1 : 2]}</a>`).join('');
  const body = `${pageHead(`🛒 ${tr('Votre panier', 'Your cart')}`, tr('Logiciels, fournitures, électronique, bio : une seule commande, envoyée sur WhatsApp ou par e-mail.', 'Software, supplies, electronics, organic products: one order, sent on WhatsApp or by e-mail.'))}
<section class="sec">
  <div class="wrap panier" data-panier>
    <noscript><p class="card">${tr('Le panier a besoin de JavaScript. Vous pouvez aussi nous écrire directement sur WhatsApp au', 'The cart needs JavaScript. You can also message us on WhatsApp at')} <a href="https://wa.me/${WA}">${PHONE}</a>.</p></noscript>
    <div class="card panier-vide" data-panier-vide hidden>
      <h2>${tr('Votre panier est vide', 'Your cart is empty')}</h2>
      <p>${tr('Choisissez des produits dans nos 3 sections :', 'Pick products from our 3 sections:')}</p>
      <p class="cta">${sections}</p>
    </div>
    <div class="order-grid" data-panier-plein hidden>
      <div class="card">
        <h2>${tr('Articles', 'Items')}</h2>
        <div class="table-wrap"><table class="panier-table">
          <thead><tr><th>${tr('Article', 'Item')}</th><th>${tr('Quantité', 'Quantity')}</th><th>${tr('Montant', 'Amount')}</th><th><span class="sr-only">${tr('Retirer', 'Remove')}</span></th></tr></thead>
          <tbody data-panier-lignes></tbody>
          <tfoot><tr><th colspan="2">${tr('Total indicatif', 'Estimated total')}</th><td colspan="2"><b data-panier-total></b></td></tr></tfoot>
        </table></div>
        <p class="notice" role="status" data-panier-avis hidden></p>
        <p class="muted small">${tr('Prix indicatifs : nous confirmons la disponibilité et le montant avant tout paiement (Wave ou MTN MoMo).', 'Indicative prices: we confirm availability and the amount before any payment (Wave or MTN MoMo).')}</p>
        <p><button type="button" class="btn btn-sm btn-line" data-panier-vider>${tr('Vider le panier', 'Empty the cart')}</button></p>
      </div>
      <aside class="card">
        <h2>${tr('Vos coordonnées', 'Your details')}</h2>
        <form class="form panier-form" novalidate>
          <label class="full"><span>${tr('Nom et prénom', 'Full name')} <span class="req">*</span></span><input type="text" name="nom" autocomplete="name"></label>
          <label class="full"><span>${tr('Établissement', 'School')} <span data-org-facultatif>${tr('(facultatif)', '(optional)')}</span><span class="req" data-org-requis hidden>*</span></span><input type="text" name="org" autocomplete="organization"></label>
          <label class="full" data-poste hidden>${tr('Code du poste SknIADetector', 'SknIADetector computer code')}<input type="text" name="poste" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"><small class="muted">${tr('Affiché dans l\'encadré « Licence » du logiciel. Un code par ordinateur, séparés par des virgules. Sans ce code, votre clé ne peut pas être créée.', 'Shown in the “Licence” box of the software. One code per computer, separated by commas. Your key cannot be created without it.')}</small></label>
          <label class="full">${tr('Téléphone (facultatif)', 'Phone (optional)')}<input name="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="+225 …"></label>
          <label class="full">${tr('Ville / commune (facultatif)', 'Town / district (optional)')}<input type="text" name="ville" autocomplete="address-level2"></label>
          <label class="full">${tr('Réception', 'Receiving')}<select name="reception"><option>${tr('À convenir', 'To be agreed')}</option><option>${tr('Livraison', 'Delivery')}</option><option>${tr('Retrait', 'Pick-up')}</option></select></label>
          <label class="full">${tr('Remarque (facultatif)', 'Note (optional)')}<textarea name="note" rows="3"></textarea></label>
          <p class="error" role="alert" hidden></p>
          <p class="muted small">${tr(`En envoyant votre commande, vous acceptez les <a href="${PAGES.cgv.fr}">conditions de vente</a>.`, `By sending your order, you accept the <a href="${PAGES.cgv.en}">terms of sale</a>.`)}</p>
          <div class="send">
            <button class="btn btn-wa" type="submit">${ICON.wa} ${tr('Envoyer par WhatsApp', 'Send by WhatsApp')}</button>
            <button class="btn btn-navy" type="button" data-panier-envoi="mail">${ICON.mail} ${tr('Envoyer par e-mail', 'Send by e-mail')}</button>
            <button class="btn btn-line" type="button" data-panier-envoi="copy">${ICON.copy} ${tr('Copier', 'Copy')}</button>
          </div>
          <p class="muted small">${tr('Quand vous cliquez sur un de ces boutons, la commande et vos coordonnées sont enregistrées chez nous pour la suivre. Le message s\'ouvre ensuite dans votre WhatsApp ou votre messagerie : c\'est à vous de l\'envoyer.', 'When you click one of these buttons, we record the order and your details so we can follow it up. The message then opens in your WhatsApp or e-mail app: you still need to send it.')}</p>
        </form>
      </aside>
    </div>
  </div>
</section>`;
  return layout({ lang, key: 'panier', body, title: `${tr('Votre panier', 'Your cart')} — ${VENDEUR}`, desc: tr('Votre commande ZintaServices : logiciels, fournitures, électronique, bio et compléments.', 'Your ZintaServices order: software, supplies, electronics, organic products and supplements.'), noindex: true });
}
function build() {
  const css = fs.readFileSync(path.join(OUT, 'assets', 'site.css'));
  const js = fs.readFileSync(path.join(OUT, 'assets', 'site.js'));
  ASSET_V = crypto.createHash('sha256').update(css).update(js).digest('hex').slice(0, 10);
  const builders = { home, education, ecoles, sknia, logiciels, logiciel, download, pricing, order, privacy, contact, legal, cgv, panier };
  for (const [k, fn] of Object.entries(builders)) for (const lang of ['fr', 'en']) write(PAGES[k][lang], fn(lang));
  for (const k of Object.keys(CATS)) for (const lang of ['fr', 'en']) write(PAGES[k][lang], category(k, lang));
  write('/404.html', notFound());
  // pages HTML qui ne sont plus générées (à supprimer à la main avant publication)
  const made = new Set(['404.html', SUIVI_DEMO.slice(1) + 'index.html', ...Object.values(PAGES).flatMap((p) => ['fr', 'en'].map((l) => (p[l].slice(1) + 'index.html')))]);
  const stale = []; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.html') && !made.has(path.relative(OUT, p).split(path.sep).join('/'))) stale.push(p); } })(OUT);
  if (LONGUEURS.length) console.warn('Titres > 60 ou descriptions > 160 caractères :\n  ' + LONGUEURS.join('\n  '));
  if (stale.length) console.warn('Pages obsolètes (plus générées) :\n  ' + stale.join('\n  '));
  const urls = Object.entries(PAGES).filter(([k]) => k !== 'panier').map(([, p]) => p).flatMap((p) => ['fr', 'en'].map((l) => `  <url><loc>${BASE + p[l]}</loc>${['fr', 'en'].map((h) => `<xhtml:link rel="alternate" hreflang="${h}" href="${BASE + p[h]}"/>`).join('')}</url>`));
  write('/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`);
  // Contact pour signaler une faille (RFC 9116) ; à renouveler avant l'échéance
  write('/.well-known/security.txt', `Contact: mailto:${(require('../package.json').commercial || {}).email}\nExpires: 2027-11-01T00:00:00.000Z\nPreferred-Languages: fr, en\nCanonical: ${BASE}/.well-known/security.txt\nPolicy: https://github.com/ZintaSkn/edupdf-studio/blob/main/docs/SECURITE.md\n`);
  // Site installable (manifeste) et consultable hors connexion (service worker, cache par version des ressources)
  write('/manifest.webmanifest', JSON.stringify({
    name: 'ZintaServices', short_name: 'Zinta', lang: 'fr', dir: 'ltr', start_url: '/?source=app', scope: '/', id: '/',
    display: 'standalone', background_color: '#001871', theme_color: '#001871',
    description: 'Logiciels pédagogiques, fournitures scolaires, électronique, bio et compléments en Côte d\'Ivoire.',
    icons: [{ src: '/img/zinta-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: '/img/zinta-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }, { src: '/img/zinta.svg', sizes: 'any', type: 'image/svg+xml' }],
    shortcuts: [{ name: 'Éducation', url: PAGES.education.fr }, { name: 'Électronique', url: PAGES.electronique.fr }, { name: 'Bio santé', url: PAGES.bio.fr }, { name: 'Votre panier', url: PAGES.panier.fr }, ],
  }, null, 2) + '\n');
  write('/sw.js', `// ZintaServices — consultation hors connexion. Généré par tools/site.js : ne pas modifier à la main.
'use strict';
const CACHE = 'zinta-${ASSET_V}';
const BASE = ['/', '/en/', '/education/', '/logiciels/', '/en/software/', '${PAGES.panier.fr}', '${PAGES.panier.en}', '${PAGES.download.fr}', '${PAGES.ecoles.fr}', '/assets/site.css?v=${ASSET_V}', '/recherche-fr.json?v=${ASSET_V}', '/recherche-en.json?v=${ASSET_V}', '/assets/site.js?v=${ASSET_V}', '/img/zinta.svg', '/img/zinta-192.png', '/manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE))); });
self.addEventListener('message', (e) => { if (e.origin === self.location.origin && e.data === 'activer') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('zinta-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || /^\\/(video|admin|api|medias)(\\/|$)/.test(url.pathname) || url.pathname.startsWith('${SUIVI_DEMO}')) return;
  if (req.mode === 'navigate') {
    // Pages : le réseau d'abord (contenu à jour), la copie gardée si la connexion manque
    e.respondWith(fetch(req).then((r) => { if (r.ok) { const copie = r.clone(); caches.open(CACHE).then((c) => c.put(url.pathname, copie)); } return r; })
      .catch(() => caches.match(url.pathname).then((r) => r || caches.match(url.pathname.startsWith('/en/') ? '/en/' : '/'))));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/img/')) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((n) => { if (n.ok) { const copie = n.clone(); caches.open(CACHE).then((c) => c.put(req, copie)); } return n; })));
  }
});
`);
  // index de la recherche (pages et produits du tableur), lu par le navigateur à l'ouverture de la recherche
  const secDe = (u, lang) => (SECTIONS.find((k) => u === PAGES[k][lang] || u.startsWith(PAGES[k][lang])) || (Object.keys(PAGES).some((k) => SOFT.includes(k) && u.startsWith(PAGES[k][lang])) || u === PAGES.sknia[lang] ? 'logiciels' : ''));
  for (const lang of ['fr', 'en']) {
    const items = INDEX[lang].map((x) => ({ ...x, s: secDe(x.u, lang) })).concat(AJOUTS[lang]);
    for (const p of CATALOGUE) { const nom = (lang === 'en' && p.nom_en) || p.nom; const unite = (lang === 'en' && p.unite_en) || p.unite; items.push({ t: nom, d: [price(p.prix, lang), (lang === 'en' && p.description_en) || p.description || ''].filter(Boolean).join(' — '), u: PAGES[p.section][lang] + '#p-' + p.reference, s: p.section, ...(p.dispo ? { a: { id: p.section + ':' + p.reference, nom: nom + (unite ? ' (' + unite + ')' : ''), prix: p.prix } } : {}) }); }
    write('/recherche-' + lang + '.json', JSON.stringify(items));
  }
  // préchargement des pages au survol d'un lien (navigateurs qui le prennent en charge) : pages plus rapides
  write('/speculation.json', JSON.stringify({ prefetch: [{ where: { and: [{ href_matches: '/*' }, { not: { href_matches: SUIVI_DEMO + '*' } }, { not: { href_matches: '/admin*' } }, { not: { selector_matches: '[rel~=nofollow], [target=_blank]' } }] }, eagerness: 'moderate' }] }));
  write('/robots.txt', `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${BASE}/sitemap.xml\n`);
  // adresses courtes faciles à partager
  write('/_redirects', `/telecharger /sknedu-studio/telecharger/ 301
/tarifs /sknedu-studio/tarifs/ 301
/commander /sknedu-studio/commander/ 301
/logiciel /sknedu-studio/ 301
/sknedu /sknedu-studio/ 301
`);
  // favicon.ico (icône PNG 32 px dans un conteneur ICO) : évite une erreur 404 à chaque visite
  const png = fs.readFileSync(path.join(OUT, 'img', 'zinta-32.png'));
  const ico = Buffer.alloc(22); ico.writeUInt16LE(0, 0); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4);
  ico.writeUInt8(32, 6); ico.writeUInt8(32, 7); ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12); ico.writeUInt32LE(png.length, 14); ico.writeUInt32LE(22, 18);
  fs.writeFileSync(path.join(OUT, 'favicon.ico'), Buffer.concat([ico, png]));
  // Politique de sécurité du contenu : seul le petit script en ligne (classe « js ») est autorisé, par son empreinte
  const inlineHash = crypto.createHash('sha256').update(INLINE_JS).digest('base64');
  const csp = `default-src 'self'; script-src 'self' 'sha256-${inlineHash}' https://static.cloudflareinsights.com; style-src 'self'; img-src 'self' data:; connect-src 'self'${STUDIO_ZINTA ? '' : ' https://api.github.com'} https://telechargements.zintaservices.com https://cloudflareinsights.com; font-src 'self'; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`;
  // Pages complétées à la demande par l'espace admin (tools/pages-functions) : mêmes en-têtes, et liste des adresses concernées
  const dynamiques = ['home', 'education', 'electronique', 'bio', 'fournitures', 'legal', 'cgv'].flatMap((k) => [PAGES[k].fr, PAGES[k].en]);
  write('/_routes.json', JSON.stringify({ version: 1, include: [...dynamiques, '/admin', '/admin/*', '/api/*', '/medias/*', '/video/*'], exclude: [] }, null, 2) + '\n');
  // Fichiers de l'espace admin : intégrés au code protégé, jamais publiés comme fichiers du site
  const adm = (f) => JSON.stringify(fs.readFileSync(path.join(__dirname, 'pages-functions', 'admin', f), 'utf8').replace(/\r\n/g, '\n'));
  fs.writeFileSync(path.join(__dirname, 'pages-functions', 'lib', 'admin-fichiers.js'), `// Généré par tools/site.js depuis tools/pages-functions/admin : ne pas modifier à la main.\nexport const PAGE = ${adm('index.html')};\nexport const CSS = ${adm('admin.css')};\nexport const JS = ${adm('admin.js')};\n`);
  // Prix officiels, pour recalculer le total des commandes enregistrées
  fs.writeFileSync(path.join(__dirname, 'pages-functions', 'lib', 'prix.js'), `// Généré par tools/site.js : ne pas modifier à la main.\nexport const ARTICLES = ${JSON.stringify(Object.fromEntries(AJOUTS.fr.map(({ a }) => [a.id, [a.nom, a.prix]])), null, 1)};\nexport const OFFRES = ${JSON.stringify(OFFRES.map((o) => ({ id: o.id, edition: o.edition, jours: o.jours, libelle: o.libelle, prix: o.prix, parPoste: !!o.parPoste, min: o.min || 1 })), null, 1)};\n`);
  fs.writeFileSync(path.join(__dirname, 'pages-functions', 'lib', 'entetes.js'), `// Généré par tools/site.js : ne pas modifier à la main.
export const CSP = ${JSON.stringify(csp)};
export const ENTETES = ${JSON.stringify({ 'Strict-Transport-Security': 'max-age=31536000', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin', 'Speculation-Rules': '"/speculation.json"' }, null, 2)};
`);
  write('/_headers', `/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Resource-Policy: same-origin
  Speculation-Rules: "/speculation.json"
  ! Access-Control-Allow-Origin

/speculation.json
  Content-Type: application/speculationrules+json
  Cache-Control: public, max-age=3600

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/img/*
  Cache-Control: public, max-age=604800

/video/*
  Cache-Control: public, max-age=604800

/sw.js
  Cache-Control: no-cache

/manifest.webmanifest
  Cache-Control: public, max-age=3600
  Content-Type: application/manifest+json

${SUIVI_DEMO}*
  ! Content-Security-Policy
  Content-Security-Policy: ${SUIVI_DEMO_CSP}
`);
  if (!fs.existsSync(path.join(OUT, SUIVI_DEMO.slice(1), 'index.html'))) console.warn('Démonstration du Suivi financier absente : node tools/suivi-financier-demo.js <index.html du Suivi financier>');
  console.log(`Site généré dans ${OUT} (version des ressources ${ASSET_V}).`);
}
build();

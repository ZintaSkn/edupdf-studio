// ZintaServices — menu, copie des numéros, système détecté, demandes de produits, commandes et licences.

// Enregistre la commande dans le registre du vendeur. Sans réponse du serveur, le client envoie quand même son message.
window.zintaCommande = function (o) {
  try { fetch('/api/commandes', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }).catch(function () { /* hors connexion */ }); } catch (e) { /* navigateur ancien */ }
};

(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var EN = document.documentElement.lang === 'en';
  var t = function (fr, en) { return EN ? en : fr; };

  function toast(msg) {
    var el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
    document.body.appendChild(el); setTimeout(function () { el.remove(); }, 2200);
  }
  function copy(text, done) {
    var ok = function () { toast(done || t('Copié', 'Copied')); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, fallback); else fallback();
    function fallback() { var a = document.createElement('textarea'); a.value = text; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); ok(); } catch (e) { /* */ } a.remove(); }
  }

  // Menu : panneau qui monte du bas (téléphone)
  var btn = $('.menu'), nav = $('#nav');
  function menu(ouvrir, focus) {
    if (!btn || !nav) return;
    nav.classList.toggle('open', ouvrir); btn.setAttribute('aria-expanded', ouvrir ? 'true' : 'false');
    document.body.classList.toggle('menu-ouvert', ouvrir);
    if (ouvrir) setTimeout(function () { var l = $('a', nav); if (l) l.focus(); }, 60); else if (focus) btn.focus();
  }
  if (btn && nav) btn.addEventListener('click', function () { menu(!nav.classList.contains('open')); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (nav && nav.classList.contains('open')) menu(false, true);
  });
  document.addEventListener('click', function (e) {
    if (nav && nav.classList.contains('open') && !nav.contains(e.target) && !btn.contains(e.target)) menu(false);
  });

  // Sous-menus : la flèche affiche ou masque les rubriques ; Échap, un clic ailleurs ou la sortie au clavier les referment
  var large = window.matchMedia('(min-width: 900px)');
  $$('.nav-g').forEach(function (g) {
    var plus = $('.nav-plus', g), souris = window.matchMedia('(hover: hover)'), attente;
    function sous(o) { clearTimeout(attente); g.classList.toggle('ouvert', o); plus.setAttribute('aria-expanded', o ? 'true' : 'false'); }
    plus.addEventListener('click', function () { sous(!g.classList.contains('fixe') || !g.classList.contains('ouvert')); g.classList.toggle('fixe', g.classList.contains('ouvert')); });
    g.addEventListener('mouseenter', function () { if (large.matches && souris.matches) sous(true); });
    g.addEventListener('mouseleave', function () { if (large.matches && souris.matches && !g.classList.contains('fixe')) attente = setTimeout(function () { sous(false); }, 180); });
    g.addEventListener('focusout', function (e) { if (large.matches && e.relatedTarget && !g.contains(e.relatedTarget)) { sous(false); g.classList.remove('fixe'); } });
    document.addEventListener('click', function (e) { if (large.matches && !g.contains(e.target)) { sous(false); g.classList.remove('fixe'); } });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && large.matches && g.classList.contains('ouvert')) { var dedans = g.contains(document.activeElement); sous(false); g.classList.remove('fixe'); if (dedans) plus.focus(); } });
    var regler = function () { var o = !large.matches && !!$('[aria-current="page"]', g); sous(o); g.classList.toggle('fixe', o); };
    regler(); if (large.addEventListener) large.addEventListener('change', regler);
  });
  // Onglets SknEDU-studio : garder l'onglet de la page visible sur téléphone
  var onglet = $('.subnav a[aria-current="page"]');
  if (onglet) { var rang = onglet.parentNode; rang.scrollLeft = onglet.offsetLeft - rang.offsetLeft - (rang.clientWidth - onglet.offsetWidth) / 2; }

  // Copier un numéro ou un lien
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-copy]'); if (!b) return;
    copy(b.getAttribute('data-copy'), b.getAttribute('data-copy-msg') || t('Numéro copié : ', 'Number copied: ') + b.getAttribute('data-copy'));
  });

  // Téléchargement : mettre en avant le système du visiteur
  var oses = $$('.os[data-os]');
  if (oses.length) {
    var ua = navigator.userAgent || ''; var pf = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    var ipad = /Mac/i.test(pf + ua) && navigator.maxTouchPoints > 1; // iPad qui se présente comme un Mac
    var mobile = ipad || /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.userAgentData && navigator.userAgentData.mobile);
    var mine = mobile ? '' : /Win/i.test(pf + ua) ? 'win' : /Mac/i.test(pf + ua) ? 'mac' : /Linux|X11/i.test(pf + ua) ? 'linux' : '';
    // Seul le système du visiteur garde un bouton doré, pour ne pas prendre le fichier Mac par erreur sous Windows
    if (mine) oses.forEach(function (o) {
      if (o.getAttribute('data-os') === mine) { o.classList.add('mine'); return; }
      $$('.btn-gold', o).forEach(function (b) { b.classList.remove('btn-gold'); b.classList.add('btn-line'); });
    });
    // Téléphone ou tablette : le logiciel s'installe sur ordinateur ; proposer de s'envoyer le lien
    var note = $('#mobile-note');
    if (note && mobile) {
      note.hidden = false;
      var sh = $('[data-share]', note);
      if (sh && navigator.share) {
        sh.hidden = false;
        sh.addEventListener('click', function () { navigator.share({ title: document.title, url: sh.getAttribute('data-share') }).catch(function () { /* partage annulé */ }); });
      }
    }
    releaseLinks();
  }

  /** Liens directs vers les fichiers de la dernière version (API GitHub) ; sinon les boutons restent sur la page des versions. */
  function releaseLinks() {
    // Fichiers déjà servis depuis zintaservices.com : liens fixes, rien à demander à GitHub.
    if (!$$('a[data-asset]').length && !document.getElementById('release')) return;
    var API = 'https://api.github.com/repos/ZintaSkn/edupdf-studio/releases/latest', KEY = 'zinta.release';
    var RULES = { 'win-setup': /setup[^/]*\.exe$/i, 'win-zip': /-win\.zip$/i, 'mac-arm': /-arm64\.dmg$/i, 'mac-x64': /^(?!.*arm64).*\.dmg$/i, linux: /\.appimage$/i };
    function apply(r) {
      if (!r || !r.assets) return;
      var mo = function (n) { return Math.round(n / 1048576) + (EN ? ' MB' : ' Mo'); };
      $$('a[data-asset]').forEach(function (a) {
        var re = RULES[a.getAttribute('data-asset')]; if (!re) return;
        var f = r.assets.filter(function (x) { return re.test(x.name) && !/\.blockmap$/i.test(x.name); })[0]; if (!f) return;
        a.href = f.browser_download_url; a.removeAttribute('rel');
        var m = $('.dl-meta', a); if (m) m.textContent = f.name + ' — ' + mo(f.size);
      });
      var rel = $('#release');
      if (rel && r.tag_name) {
        var d = r.published_at ? new Date(r.published_at).toLocaleDateString(EN ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
        rel.textContent = t('Dernière version : ', 'Latest version: ');
        var b = document.createElement('b'); b.textContent = r.tag_name.replace(/^v/, ''); rel.appendChild(b);
        if (d) rel.appendChild(document.createTextNode(t(' — publiée le ', ' — released on ') + d));
      }
    }
    var cached = null;
    try { cached = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { cached = null; }
    if (cached && Date.now() - cached.at < 3600000) return apply(cached.r);
    if (!window.fetch) return;
    fetch(API, { headers: { Accept: 'application/vnd.github+json' } }).then(function (res) { return res.ok ? res.json() : null; }).then(function (j) {
      if (!j || !j.assets) return;
      var r = { tag_name: j.tag_name, published_at: j.published_at, assets: j.assets.map(function (x) { return { name: x.name, size: x.size, browser_download_url: x.browser_download_url }; }) };
      try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), r: r })); } catch (e) { /* */ }
      apply(r);
    }).catch(function () { /* hors ligne ou limite atteinte : les boutons mènent à la page des versions */ });
  }

  // ---------------------------------------------------------------- Demande de produits (fournitures, bio, électronique)
  var WA_NUM = '2250506848164', MAIL = 'contact@zintaservices.com';
  $$('.req-form').forEach(function (f) {
    var cat = f.getAttribute('data-cat'); var err = $('.error', f);
    var val = function (n) { var e = f.elements[n]; return e ? e.value.trim() : ''; };
    function msg() {
      var lines = [t('Demande — ', 'Request — ') + cat + t(' (site ZintaServices)', ' (ZintaServices website)'), '', t('Articles :', 'Items:'), val('items'), '', t('Nom : ', 'Name: ') + val('nom')];
      if (val('tel')) lines.push(t('Téléphone : ', 'Phone: ') + val('tel'));
      if (val('ville')) lines.push(t('Ville / commune : ', 'Town / district: ') + val('ville'));
      lines.push(t('Réception : ', 'Receiving: ') + val('reception'));
      return lines.join('\n');
    }
    function ok() {
      var bad = !val('items') ? 'items' : !val('nom') ? 'nom' : '';
      ['items', 'nom'].forEach(function (n) { f.elements[n].classList.toggle('invalid', n === bad); });
      if (!bad) { err.hidden = true; return true; }
      err.textContent = bad === 'items' ? t('Indiquez les articles et les quantités souhaités.', 'Please list the items and quantities you want.') : t('Indiquez votre nom.', 'Please enter your name.');
      err.hidden = false; f.elements[bad].focus(); return false;
    }
    f.addEventListener('input', function () { if (!err.hidden && val('items') && val('nom')) { err.hidden = true; f.elements.items.classList.remove('invalid'); f.elements.nom.classList.remove('invalid'); } });
    function send(how) {
      if (!ok()) return; var m = msg();
      if (how === 'wa') window.location.href = 'https://wa.me/' + WA_NUM + '?text=' + encodeURIComponent(m);
      else if (how === 'mail') window.location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent(t('Demande — ', 'Request — ') + cat) + '&body=' + encodeURIComponent(m);
      else copy(m, t('Demande copiée', 'Request copied'));
    }
    f.addEventListener('submit', function (e) { e.preventDefault(); send('wa'); }); // bouton « Envoyer par WhatsApp » ou touche Entrée
    $$('[data-req]', f).forEach(function (b) { if (b.type !== 'submit') b.addEventListener('click', function () { send(b.getAttribute('data-req')); }); });
    f.__msg = msg;
  });

  // ---------------------------------------------------------------- Commande d'une licence
  var form = $('#order'); if (!form) return;
  var D = JSON.parse($('#order-data').textContent);
  var fmt = function (n) { return Number(n).toLocaleString(EN ? 'en-US' : 'fr-FR') + ' ' + D.devise; };
  var el = { paste: $('#o-paste'), pasteBtn: $('#o-pastebtn'), parsed: $('#o-parsed'), manual: $('#o-manual'), offre: $('#o-offre'), qteRow: $('#o-qte-row'), qte: $('#o-qte'),
    email: $('#o-email'), nom: $('#o-nom'), org: $('#o-org'), moyen: $('#o-moyen'), trx: $('#o-trx'), total: $('#o-total'), err: $('#o-error'), preview: $('#o-preview') };
  var EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

  // ?offre=ens-1a
  var q = new URLSearchParams(location.search).get('offre');
  if (q && D.offres.some(function (o) { return o.id === q; })) el.offre.value = q;

  function current() { var id = el.offre.value; for (var i = 0; i < D.offres.length; i++) if (D.offres[i].id === id) return D.offres[i]; return D.offres[0]; }
  /** Demande collée depuis le logiciel (« Commande SknEDU-studio — CMD-… »). */
  function parsePaste() {
    var txt = el.paste.value.trim(); if (!txt) return null;
    var ref = (txt.match(/(CMD-[A-Z0-9-]+)/i) || [])[1] || '';
    var off = (txt.match(/^\s*Offre\s*:\s*(.+)$/im) || [])[1] || '';
    var acc = (txt.match(/^\s*Compte\s*:\s*(\S+@\S+)/im) || [])[1] || '';
    var amount = (off.match(/—\s*([\d\s  .,]+\s*FCFA)/) || [])[1] || '';
    return { txt: txt, ref: ref, off: off, acc: acc, amount: amount.replace(/\s+/g, ' ').trim(), valid: /SknEDU-studio/i.test(txt) && !!ref };
  }
  function update() {
    var o = current(); el.qteRow.hidden = !o.parPoste;
    var min = o.min || 1; el.qte.min = min; if (o.parPoste && (+el.qte.value || 0) < min) el.qte.value = min;
    var n = o.parPoste ? Math.max(min, Math.round(+el.qte.value || min)) : 1;
    var p = parsePaste();
    el.manual.disabled = !!(p && p.valid);
    if (p && p.valid) {
      el.parsed.hidden = false;
      el.parsed.textContent = '✓ ' + t('Demande reconnue', 'Request recognised') + ' — ' + p.ref + (p.off ? ' · ' + p.off : '') + (p.acc ? ' · ' + p.acc : '');
      el.total.textContent = p.amount || '—';
    } else {
      el.parsed.hidden = !p; if (p) el.parsed.textContent = t('Ce texte ne ressemble pas à une demande du logiciel : vérifiez-le, ou remplissez le formulaire.', 'This text does not look like a request from the software: check it, or fill in the form.');
      el.total.textContent = fmt(o.prix * n) + (o.parPoste ? ' (' + n + ' × ' + fmt(o.prix) + ')' : '');
    }
    el.preview.textContent = message();
    if (!el.err.hidden && ((p && p.valid) || EMAIL_RE.test(el.email.value.trim()))) { el.err.hidden = true; el.email.classList.remove('invalid'); }
  }
  // Référence et code de commande : même format que le logiciel, lu par l'outil de l'éditeur (tools/licence.js commande)
  var REF = 'CMD-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(6)), function (x) { return 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.charAt(x & 31); }).join('');
  function code(o, n) {
    var d = { v: 1, ref: REF, offre: o.id, edition: o.edition, jours: o.jours, qte: n, email: el.email.value.trim(), nom: el.nom.value.trim(), org: el.org.value.trim(), date: new Date().toISOString().slice(0, 10) };
    return 'SKNC.' + btoa(unescape(encodeURIComponent(JSON.stringify(d)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function payLine() {
    var m = el.moyen.value; var trx = el.trx.value.trim();
    if (!m) return t('Paiement : pas encore effectué', 'Payment: not made yet');
    return t('Paiement : ', 'Payment: ') + m + t(' au ', ' to ') + D.phone + ' (' + D.vendeur + ')' + (trx ? t(' — transaction ', ' — transaction ') + trx : '') + t(' — preuve jointe', ' — proof attached');
  }
  function message() {
    var p = parsePaste();
    if (p && p.valid) return p.txt + '\n\n' + payLine();
    var o = current(); var n = o.parPoste ? Math.max(o.min || 1, Math.round(+el.qte.value || o.min || 1)) : 1;
    return [t('Commande SknEDU-studio (site ZintaServices)', 'SknEDU-studio order (ZintaServices website)') + ' — ' + REF,
      t('Offre : ', 'Offer: ') + o.label + (o.parPoste ? ' × ' + n + t(' postes', ' seats') : '') + ' — ' + fmt(o.prix * n),
      t('Compte (e-mail) : ', 'Account (e-mail): ') + (el.email.value.trim() || '—'),
      t('Nom : ', 'Name: ') + (el.nom.value.trim() || '—') + (el.org.value.trim() ? ' — ' + el.org.value.trim() : ''),
      '', payLine(), '', t('Code de commande : ', 'Order code: ') + (EMAIL_RE.test(el.email.value.trim()) ? code(o, n) : '—')].join('\n');
  }
  function validate() {
    var p = parsePaste(); el.err.hidden = true; el.email.classList.remove('invalid');
    if (p && p.valid) return true;
    if (p && !p.valid && !el.email.value.trim()) { el.err.textContent = t('La demande collée n\'est pas reconnue. Collez la demande complète copiée par le logiciel, ou remplissez le formulaire.', 'The pasted request is not recognised. Paste the full request copied by the software, or fill in the form.'); el.err.hidden = false; return false; }
    if (!EMAIL_RE.test(el.email.value.trim())) {
      el.email.classList.add('invalid'); el.err.textContent = t('Indiquez l\'adresse e-mail de votre compte SknEDU-studio : la licence est émise pour cette adresse.', 'Enter the e-mail address of your SknEDU-studio account: the licence is issued for that address.'); el.err.hidden = false; el.email.focus(); return false;
    }
    return true;
  }
  ['input', 'change'].forEach(function (ev) { form.addEventListener(ev, update); el.moyen.addEventListener(ev, update); el.trx.addEventListener(ev, update); });
  el.pasteBtn.addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (txt) { el.paste.value = txt; update(); el.paste.focus(); }, function () { el.paste.focus(); toast(t('Collez avec Ctrl+V ou un appui long', 'Paste with Ctrl+V or a long press')); });
    else { el.paste.focus(); toast(t('Collez avec Ctrl+V ou un appui long', 'Paste with Ctrl+V or a long press')); }
  });
  function send(how) {
    if (!validate()) return;
    var msg = message(); var p = parsePaste(), code_ = msg.match(/SKNC\.[A-Za-z0-9_-]+/);
    if (code_) window.zintaCommande({ code: code_[0], canal: how, declare: el.moyen.value ? el.moyen.value + (el.trx.value.trim() ? ', transaction ' + el.trx.value.trim().slice(0, 60) : '') : '' });
    var ref = ' ' + (p && p.valid ? p.ref : REF);
    if (how === 'wa') window.location.href = 'https://wa.me/' + D.wa + '?text=' + encodeURIComponent(msg);
    else if (how === 'mail') window.location.href = 'mailto:' + D.email + '?subject=' + encodeURIComponent(t('Commande SknEDU-studio', 'SknEDU-studio order') + ref) + '&body=' + encodeURIComponent(msg);
    else copy(msg, t('Message copié', 'Message copied'));
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); send('wa'); }); // bouton « Envoyer par WhatsApp » ou touche Entrée
  $$('[data-send]').forEach(function (b) { if (b.type !== 'submit') b.addEventListener('click', function () { send(b.getAttribute('data-send')); }); });
  update();
})();

// Simulateur et devis des établissements (page Établissements) : calcul dans le navigateur, rien n'est envoyé.
(function () {
  'use strict';
  var root = document.querySelector('[data-simu]'); if (!root) return;
  var EN = document.documentElement.lang === 'en';
  var t = function (fr, en) { return EN ? en : fr; };
  var D = root.dataset, PRIX = Number(D.prix), MIN = Number(D.min), SEMAINES = 32;
  var form = root.querySelector('form'), out = {};
  Array.prototype.forEach.call(root.querySelectorAll('[data-out]'), function (el) { out[el.getAttribute('data-out')] = el; });
  var fmt = function (n) { return Math.round(n).toLocaleString(EN ? 'en-US' : 'fr-FR').replace(/\u202f|\u00a0/g, ' ') + ' FCFA'; };
  var nb = function (name, def) { var v = parseFloat(String(form.elements[name].value).replace(',', '.')); return isFinite(v) && v >= 0 ? v : def; };
  function calc() {
    var postes = Math.max(1, Math.round(nb('postes', MIN))), ens = Math.max(1, Math.round(nb('ens', 1))), h = Math.min(40, nb('heures', 0));
    var qte = Math.max(postes, MIN), total = qte * PRIX;
    return { postes: postes, qte: qte, ens: ens, total: total, mois: total / ens / 12, heures: Math.round(ens * h * SEMAINES),
      nom: form.elements.nom.value.trim(), ville: form.elements.ville.value.trim() };
  }
  // Le total défile jusqu'à sa nouvelle valeur (0,4 s) ; sans animation si l'appareil les limite
  var vu = null, image = 0, calme = window.matchMedia('(prefers-reduced-motion: reduce)');
  function compter(el, fin) {
    var de = vu; vu = fin; cancelAnimationFrame(image);
    if (de === null || de === fin || calme.matches) { el.textContent = fmt(fin); return; }
    var debut = performance.now(), zone = el.closest('[aria-live]'); if (zone) zone.setAttribute('aria-busy', 'true'); // un lecteur d'écran n'annonce que le total final
    (function pas(h) {
      var k = Math.min(1, Math.max(0, (h - debut) / 400)), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(de + (fin - de) * e); if (k < 1) image = requestAnimationFrame(pas); else if (zone) zone.removeAttribute('aria-busy');
    })(debut);
  }
  function update() {
    var r = calc();
    compter(out.total, r.total); out.mois.textContent = fmt(r.mois); out.heures.textContent = r.heures.toLocaleString(EN ? 'en-US' : 'fr-FR') + ' h';
    out.note.textContent = r.postes < MIN ? t('Le minimum est de ' + MIN + ' postes : le devis est calculé sur ' + MIN + ' postes.', 'The minimum is ' + MIN + ' seats: the quote is based on ' + MIN + ' seats.') : '';
    var d = new Date(), pad = function (n) { return (n < 10 ? '0' : '') + n; };
    out.ref.textContent = 'DEV-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
    out.date.textContent = d.toLocaleDateString(EN ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    out.client.textContent = (r.nom || t('(nom de l\'établissement)', '(school name)')) + (r.ville ? ', ' + r.ville : '');
    out.qte.textContent = r.qte; out.pu.textContent = fmt(PRIX); out.montant.textContent = fmt(r.total); out.total2.textContent = fmt(r.total);
    return r;
  }
  form.addEventListener('input', update); form.addEventListener('submit', function (e) { e.preventDefault(); });
  root.querySelector('[data-simu-print]').addEventListener('click', function () {
    update(); document.body.classList.add('print-devis');
    var off = function () { document.body.classList.remove('print-devis'); window.removeEventListener('afterprint', off); };
    window.addEventListener('afterprint', off); window.print(); setTimeout(off, 1000);
  });
  root.querySelector('[data-simu-wa]').addEventListener('click', function () {
    var r = update();
    var msg = [t('Bonjour ZintaServices, je souhaite ce devis pour mon établissement :', 'Hello ZintaServices, I would like this quote for my school:'),
      t('Établissement : ', 'School: ') + (r.nom || '—') + (r.ville ? ' (' + r.ville + ')' : ''),
      t('Licence SknEDU-studio Établissement, 1 an : ', 'SknEDU-studio School licence, 1 year: ') + r.qte + ' × ' + fmt(PRIX) + ' = ' + fmt(r.total),
      t('Enseignants : ', 'Teachers: ') + r.ens, t('Référence : ', 'Reference: ') + out.ref.textContent].join('\n');
    window.location.href = 'https://wa.me/' + D.wa + '?text=' + encodeURIComponent(msg);
  });
  update();
})();

// Site installable et hors connexion : enregistrement du service worker, bandeau « nouvelle version » (site et logiciels).
(function () {
  'use strict';
  var EN = document.documentElement.lang === 'en';
  var t = function (fr, en) { return EN ? en : fr; };
  function bandeau(texte, action, faire) {
    if (document.querySelector('.maj')) return;
    var b = document.createElement('div'); b.className = 'maj'; b.setAttribute('role', 'status');
    var p = document.createElement('span'); p.textContent = texte; b.appendChild(p);
    var a = document.createElement(typeof faire === 'string' ? 'a' : 'button');
    a.className = 'btn btn-gold'; a.textContent = action;
    if (typeof faire === 'string') a.href = faire; else { a.type = 'button'; a.addEventListener('click', faire); }
    var x = document.createElement('button'); x.type = 'button'; x.className = 'maj-x'; x.setAttribute('aria-label', t('Fermer', 'Close')); x.textContent = '×';
    x.addEventListener('click', function () { b.remove(); });
    b.appendChild(a); b.appendChild(x); document.body.appendChild(b);
  }
  // Nouvelle version d'un logiciel depuis la dernière visite (comparaison faite sur l'appareil, rien n'est envoyé)
  var meta = document.querySelector('meta[name="zinta-versions"]');
  var NOMS = { 'sknedu-studio': 'SknEDU-studio', 'sknia-detector': 'SknIADetector' };
  if (meta) try {
    var KEY = 'zinta.versions', avant = JSON.parse(localStorage.getItem(KEY) || 'null'), maintenant = {};
    meta.content.split(',').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) maintenant[kv.slice(0, i)] = kv.slice(i + 1); });
    var nouv = avant ? Object.keys(maintenant).filter(function (id) { return avant[id] && avant[id] !== maintenant[id]; }) : [];
    localStorage.setItem(KEY, JSON.stringify(maintenant));
    if (nouv.length) bandeau(nouv.map(function (id) { return (NOMS[id] || id) + ' ' + maintenant[id]; }).join(', ') + t(' : nouvelle version disponible.', ': new version available.'),
      t('Voir les téléchargements', 'See downloads'), EN ? '/en/software/' : '/logiciels/');
  } catch (e) { /* stockage indisponible (navigation privée) : pas d'alerte */ }
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').then(function (reg) {
      function proposer(w) {
        bandeau(t('Une nouvelle version du site est prête.', 'A new version of the site is ready.'), t('Actualiser', 'Refresh'), function () { w.postMessage('activer'); });
      }
      if (reg.waiting && navigator.serviceWorker.controller) proposer(reg.waiting);
      reg.addEventListener('updatefound', function () {
        var w = reg.installing; if (!w) return;
        w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) proposer(w); });
      });
    }).catch(function () { /* hors connexion ou refusé : le site marche normalement */ });
    var recharge = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (!recharge && document.querySelector('.maj')) { recharge = true; location.reload(); } });
  });
})();

// Liste de fournitures en photo (page Fournitures) : la photo reste sur l'appareil jusqu'au partage vers WhatsApp.
(function () {
  'use strict';
  var root = document.querySelector('[data-photo]'); if (!root) return;
  var EN = document.documentElement.lang === 'en';
  var t = function (fr, en) { return EN ? en : fr; };
  var input = root.querySelector('input[type=file]'), apercu = root.querySelector('.photo-apercu'), img = apercu.querySelector('img');
  var aide = root.querySelector('[data-photo-aide]'), fichier = null;
  input.addEventListener('change', function () {
    fichier = input.files && input.files[0]; if (!fichier || !/^image\//.test(fichier.type)) return;
    var r = new FileReader(); r.onload = function () { img.src = r.result; apercu.hidden = false; }; r.readAsDataURL(fichier);
  });
  root.querySelector('[data-photo-send]').addEventListener('click', function () {
    var data = { files: [fichier], text: t('Bonjour ZintaServices, voici ma liste de fournitures pour un devis.', 'Hello ZintaServices, here is my supplies list for a quote.') };
    if (fichier && navigator.canShare && navigator.canShare({ files: [fichier] })) navigator.share(data).catch(function () {});
    else aide.hidden = false;
  });
})();

// Assistant Zinta (page Contact) : filtre les réponses toutes prêtes ; la question n'est envoyée qu'en cliquant sur WhatsApp.
(function () {
  'use strict';
  var root = document.querySelector('[data-zinta]'); if (!root) return;
  var EN = document.documentElement.lang === 'en';
  var t = function (fr, en) { return EN ? en : fr; };
  var q = root.querySelector('input'), items = Array.prototype.slice.call(root.querySelectorAll('details')), vide = root.querySelector('.zinta-vide');
  var norm = function (x) { return x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
  var VIDES = ['avec', 'pour', 'dans', 'comment', 'est', 'une', 'des', 'les', 'que', 'qui', 'the', 'and', 'with', 'how', 'can', 'does', 'what'];
  function filtre() {
    var mots = norm(q.value).split(/[^a-z0-9]+/).filter(function (m) { return m.length > 2 && VIDES.indexOf(m) < 0; });
    var meilleur = null, max = 0, n = 0;
    items.forEach(function (d) {
      var txt = norm(d.getAttribute('data-k') + ' ' + d.querySelector('summary').textContent);
      var score = mots.filter(function (m) { return txt.indexOf(m) >= 0; }).length;
      var ok = !mots.length || score > 0; d.hidden = !ok; d.open = false; if (ok) n++;
      if (score > max) { max = score; meilleur = d; }
    });
    if (meilleur && mots.length) { meilleur.open = true; meilleur.parentNode.insertBefore(meilleur, meilleur.parentNode.firstChild); }
    vide.hidden = n > 0;
  }
  q.addEventListener('input', filtre);
  root.querySelector('[data-zinta-humain]').addEventListener('click', function () {
    var msg = t('Bonjour ZintaServices, j\'ai une question : ', 'Hello ZintaServices, I have a question: ') + (q.value.trim() || '');
    window.location.href = 'https://wa.me/2250506848164?text=' + encodeURIComponent(msg);
  });
})();

// Panier unique (logiciels, fournitures, électronique, bio) : gardé sur l'appareil (localStorage), envoyé par le visiteur sur WhatsApp ou par e-mail.
(function () {
  'use strict';
  var EN = document.documentElement.lang === 'en';
  var t = function (fr, en) { return EN ? en : fr; };
  var CLE = 'zinta.panier', WA_NUM = '2250506848164', MAIL = 'contact@zintaservices.com';
  var fmt = function (n) { return Number(n).toLocaleString(EN ? 'en-US' : 'fr-FR').replace(/[\u202f\u00a0]/g, ' ') + ' FCFA'; };
  var valide = function (x) { return x && typeof x.id === 'string' && typeof x.nom === 'string' && x.nom.length < 200 && Number(x.prix) >= 0 && Number(x.qte) >= 1; };
  // prix 0 = article « sur devis » (familles de Fournitures, Électronique, Bio)
  var unite = function (x) { return x.prix > 0 ? fmt(x.prix) + t(' l\'unité', ' each') : t('Prix sur devis', 'Price on quote'); };
  var ligne = function (x) { return x.prix > 0 ? fmt(x.prix * x.qte) : t('Sur devis', 'On quote'); };
  var totalTxt = function (p) { var d = p.some(function (x) { return !(x.prix > 0); }), n = total(p); if (!n && d) return t('Sur devis', 'On quote'); return fmt(n) + (d ? t(' + articles sur devis', ' + items on quote') : ''); };
  function lire() {
    try { var p = JSON.parse(localStorage.getItem(CLE) || '[]'); return Array.isArray(p) ? p.filter(valide).slice(0, 100) : []; } catch (e) { return []; }
  }
  function ecrire(p) { try { localStorage.setItem(CLE, JSON.stringify(p)); } catch (e) { /* stockage indisponible */ } maj(); }
  var total = function (p) { return p.reduce(function (s, x) { return s + x.prix * x.qte; }, 0); };

  // Ajout depuis un bouton « Ajouter au panier »
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-panier-ajout]'); if (!b) return;
    var p = lire(), id = b.getAttribute('data-id'), nom = b.getAttribute('data-nom'), q = 1;
    var zone = b.hasAttribute('data-libre') && b.closest('[data-ajout-libre]');
    if (zone) {
      var det = zone.querySelector('input[type="text"]'), nb = zone.querySelector('input[type="number"]');
      var txt = det ? det.value.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
      q = Math.max(1, Math.min(999, parseInt(nb && nb.value, 10) || 1));
      if (txt) { nom += ' : ' + txt; id += ':' + txt.toLowerCase(); }
      if (det) det.value = ''; if (nb) nb.value = '1';
    }
    var x = p.filter(function (y) { return y.id === id; })[0];
    if (x) x.qte = Math.min(999, x.qte + q);
    else p.push({ id: id, nom: nom, prix: Number(b.getAttribute('data-prix')) || 0, qte: q });
    ecrire(p);
    var d = b.closest('dialog'); if (d && d.id === 'recherche') d.close();
    if (dlg && typeof dlg.showModal === 'function' && !page && !dlg.open) { tiroir(); dlg.showModal(); return; }
    var avant = b.innerHTML; b.textContent = t('✓ Ajouté au panier', '✓ Added to cart'); b.disabled = true;
    setTimeout(function () { b.innerHTML = avant; b.disabled = false; }, 1400);
  });

  var ECOLE = /^logiciel:(calculateur-vacations|suivi-financier|sge)$/; // licences au nom d'un établissement
  var page = document.querySelector('[data-panier]'), pret = false; // pret : pas d'effet au chargement de la page
  function maj() {
    var p = lire(), n = p.reduce(function (s, x) { return s + x.qte; }, 0);
    Array.prototype.forEach.call(document.querySelectorAll('[data-panier-nb]'), function (b) {
      var plus = n > Number(b.textContent || 0) && pret; b.textContent = n; b.hidden = !n;
      if (plus && b.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.7)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(.3, 1.6, .5, 1)' });
    });
    pret = true;
    Array.prototype.forEach.call(document.querySelectorAll('.outil[data-panier-lien]'), function (l) { l.setAttribute('aria-label', t('Votre panier : ', 'Your cart: ') + n + t(' article(s)', ' item(s)')); });
    tiroir();
    if (!page) return;
    page.querySelector('[data-panier-vide]').hidden = n > 0;
    page.querySelector('[data-panier-plein]').hidden = !n;
    var corps = page.querySelector('[data-panier-lignes]'); corps.textContent = '';
    p.forEach(function (x) {
      var tr = document.createElement('tr');
      var td1 = document.createElement('td'); td1.textContent = x.nom;
      var pu = document.createElement('small'); pu.className = 'muted'; pu.textContent = ' · ' + unite(x); td1.appendChild(pu);
      var td2 = document.createElement('td'); var q = document.createElement('input');
      q.type = 'number'; q.min = '1'; q.max = '999'; q.value = x.qte; q.className = 'panier-qte'; q.setAttribute('aria-label', t('Quantité : ', 'Quantity: ') + x.nom);
      q.addEventListener('change', function () { var v = Math.max(1, Math.min(999, parseInt(q.value, 10) || 1)); var l = lire(); l.forEach(function (y) { if (y.id === x.id) y.qte = v; }); ecrire(l); });
      td2.appendChild(q);
      var td3 = document.createElement('td'); td3.textContent = ligne(x);
      var td4 = document.createElement('td'); var r = document.createElement('button');
      r.type = 'button'; r.className = 'btn btn-sm btn-line'; r.textContent = '✕'; r.setAttribute('aria-label', t('Retirer ', 'Remove ') + x.nom);
      r.addEventListener('click', function () { ecrire(lire().filter(function (y) { return y.id !== x.id; })); });
      td4.appendChild(r);
      [td1, td2, td3, td4].forEach(function (td) { tr.appendChild(td); }); corps.appendChild(tr);
    });
    page.querySelector('[data-panier-total]').textContent = totalTxt(p);
    var ecole = p.some(function (x) { return ECOLE.test(x.id); });
    page.querySelector('[data-poste]').hidden = !p.some(function (x) { return x.id === 'logiciel:sknia-detector'; });
    page.querySelector('[data-org-facultatif]').hidden = ecole; page.querySelector('[data-org-requis]').hidden = !ecole;
  }
  // Prix et disponibilité relus à l'ouverture du panier : un article ajouté il y a longtemps suit le prix du jour
  function actualiser() {
    var r = document.getElementById('recherche'), avis = page.querySelector('[data-panier-avis]'); if (!r || !lire().length) return;
    var lit = function (u) { return fetch(u).then(function (x) { if (!x.ok) throw 0; return x.json(); }).catch(function () { return null; }); };
    Promise.all([lit(r.getAttribute('data-index')), lit('/api/recherche?lang=' + (EN ? 'en' : 'fr'))]).then(function (deux) {
      var prix = {}, dit = [];
      deux.forEach(function (l) { (l || []).forEach(function (x) { if (x.a) prix[x.a.id] = Number(x.a.prix) || 0; }); });
      var tout = deux[1] && deux[1].length < 400; // liste complète des produits de l'espace admin
      var p = lire().filter(function (x) {
        if (x.id in prix) { if (prix[x.id] !== x.prix) { x.prix = prix[x.id]; dit.push(x.nom + t(' : nouveau prix, ', ': new price, ') + unite(x)); } return true; }
        if (tout && /^c:/.test(x.id)) { dit.push(x.nom + t(' : plus disponible, retiré du panier', ': no longer available, removed')); return false; }
        return true;
      });
      if (!dit.length) return;
      ecrire(p); avis.textContent = t('Panier mis à jour. ', 'Cart updated. ') + dit.join(' ; ') + '.'; avis.hidden = false;
    });
  }
  // Panier latéral : s'ouvre depuis l'icône du panier, sans quitter la page
  var dlg = document.getElementById('tiroir');
  function tiroir() {
    if (!dlg) return;
    var p = lire(), ul = dlg.querySelector('[data-tiroir-lignes]'); ul.textContent = '';
    dlg.querySelector('[data-tiroir-vide]').hidden = p.length > 0;
    dlg.querySelector('[data-tiroir-pied]').hidden = !p.length;
    dlg.querySelector('[data-tiroir-total]').textContent = totalTxt(p);
    p.forEach(function (x) {
      var li = document.createElement('li');
      var d = document.createElement('div'); var b = document.createElement('b'); b.textContent = x.nom; var sm = document.createElement('small'); sm.textContent = unite(x); d.appendChild(b); d.appendChild(document.createElement('br')); d.appendChild(sm);
      var pr = document.createElement('span'); pr.className = 'prix'; pr.textContent = ligne(x);
      var pas = document.createElement('span'); pas.className = 'pas';
      var moins = document.createElement('button'); moins.type = 'button'; moins.textContent = '−'; moins.setAttribute('aria-label', t('Un de moins : ', 'One less: ') + x.nom);
      var q = document.createElement('span'); q.textContent = x.qte; q.setAttribute('aria-label', t('Quantité ', 'Quantity ') + x.qte);
      var plus = document.createElement('button'); plus.type = 'button'; plus.textContent = '+'; plus.setAttribute('aria-label', t('Un de plus : ', 'One more: ') + x.nom);
      var change = function (dq) { var l = lire(); l.forEach(function (y) { if (y.id === x.id) y.qte = Math.max(1, Math.min(999, y.qte + dq)); }); ecrire(l); };
      moins.disabled = x.qte <= 1; moins.addEventListener('click', function () { change(-1); }); plus.addEventListener('click', function () { change(1); });
      pas.appendChild(moins); pas.appendChild(q); pas.appendChild(plus);
      var r = document.createElement('button'); r.type = 'button'; r.className = 'retirer'; r.textContent = t('Retirer', 'Remove'); r.setAttribute('aria-label', t('Retirer ', 'Remove ') + x.nom);
      r.addEventListener('click', function () { ecrire(lire().filter(function (y) { return y.id !== x.id; })); });
      [d, pr, pas, r].forEach(function (el) { li.appendChild(el); }); ul.appendChild(li);
    });
  }
  if (dlg && typeof dlg.showModal === 'function' && !page) {
    document.addEventListener('click', function (e) {
      var l = e.target.closest && e.target.closest('[data-panier-lien]'); if (!l || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault(); tiroir(); dlg.showModal();
    });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  }
  window.addEventListener('storage', function (e) { if (e.key === CLE) maj(); });
  maj();
  if (!page) return;

  page.querySelector('[data-panier-vider]').addEventListener('click', function () { if (window.confirm(t('Vider le panier ?', 'Empty the cart?'))) ecrire([]); });
  var f = page.querySelector('.panier-form'), err = f.querySelector('.error');
  var val = function (n) { return f.elements[n].value.trim(); };
  var REF = 'CMD-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(6)), function (x) { return 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.charAt(x & 31); }).join('');
  var postes = function () { return val('poste').toUpperCase().split(/[\s,;]+/).filter(Boolean); };
  actualiser();
  function message() {
    var p = lire(), lignes = [t('Commande — site ZintaServices', 'Order — ZintaServices website') + ' — ' + REF, ''];
    p.forEach(function (x) { lignes.push('- ' + x.qte + ' × ' + x.nom + ' : ' + ligne(x)); });
    lignes.push('', t('Total indicatif : ', 'Estimated total: ') + totalTxt(p), '', t('Nom : ', 'Name: ') + val('nom'));
    if (val('org')) lignes.push(t('Établissement : ', 'School: ') + val('org'));
    if (!page.querySelector('[data-poste]').hidden) lignes.push(t('Code du poste SknIADetector : ', 'SknIADetector computer code: ') + (postes().join(', ') || t('à envoyer', 'to be sent')));
    if (val('tel')) lignes.push(t('Téléphone : ', 'Phone: ') + val('tel'));
    if (val('ville')) lignes.push(t('Ville / commune : ', 'Town / district: ') + val('ville'));
    lignes.push(t('Réception : ', 'Receiving: ') + val('reception'));
    if (val('note')) lignes.push(t('Remarque : ', 'Note: ') + val('note'));
    return lignes.join('\n');
  }
  function envoyer(comment) {
    if (!val('nom')) { err.textContent = t('Indiquez votre nom.', 'Please enter your name.'); err.hidden = false; f.elements.nom.classList.add('invalid'); f.elements.nom.focus(); return; }
    f.elements.nom.classList.remove('invalid'); f.elements.org.classList.remove('invalid'); f.elements.poste.classList.remove('invalid');
    var refus = function (n, m) { err.textContent = m; err.hidden = false; f.elements[n].classList.add('invalid'); f.elements[n].focus(); };
    if (!page.querySelector('[data-org-requis]').hidden && !val('org')) return refus('org', t('Indiquez le nom de l\'établissement : la licence est à son nom.', 'Enter the school name: the licence is issued in its name.'));
    if (!page.querySelector('[data-poste]').hidden && postes().some(function (c) { return c === '1A2B-3C4D-5E6F-7A8B' || !/^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/.test(c); })) return refus('poste', t('Ce code n\'est pas valable. Copiez-le depuis l\'encadré « Licence » de SknIADetector, ou laissez vide.', 'This code is not valid. Copy it from the “Licence” box in SknIADetector, or leave it empty.'));
    err.hidden = true;
    var m = message();
    window.zintaCommande({ ref: REF, canal: comment, articles: lire().map(function (x) { return { id: x.id, nom: x.nom, prix: x.prix, qte: x.qte }; }), postes: page.querySelector('[data-poste]').hidden ? [] : postes(),
      nom: val('nom'), org: val('org'), tel: val('tel'), ville: val('ville'), reception: val('reception'), remarque: val('note') });
    if (comment === 'mail') window.location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent(t('Commande — site ZintaServices', 'Order — ZintaServices website')) + '&body=' + encodeURIComponent(m);
    else if (comment === 'copy') {
      var fini = function () { var b = f.querySelector('[data-panier-envoi="copy"]'), a = b.innerHTML; b.textContent = t('✓ Commande copiée', '✓ Order copied'); setTimeout(function () { b.innerHTML = a; }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(m).then(fini, function () { window.prompt(t('Copiez la commande :', 'Copy the order:'), m); });
      else window.prompt(t('Copiez la commande :', 'Copy the order:'), m);
    } else window.location.href = 'https://wa.me/' + WA_NUM + '?text=' + encodeURIComponent(m);
  }
  f.addEventListener('submit', function (e) { e.preventDefault(); envoyer('wa'); });
  Array.prototype.forEach.call(f.querySelectorAll('[data-panier-envoi]'), function (b) { b.addEventListener('click', function () { envoyer(b.getAttribute('data-panier-envoi')); }); });
})();

// Recherche sur tout le site : l'index (pages et produits) est chargé à la première ouverture ; rien n'est envoyé.
(function () {
  'use strict';
  var dlg = document.getElementById('recherche'); if (!dlg || typeof dlg.showModal !== 'function') return;
  var EN = document.documentElement.lang === 'en', t = function (fr, en) { return EN ? en : fr; };
  var champ = dlg.querySelector('input'), ul = dlg.querySelector('.recherche-res'), vide = dlg.querySelector('.recherche-vide'), annonce = dlg.querySelector('[data-recherche-annonce]'), index = null, minuterie = 0;
  champ.setAttribute('aria-controls', 'recherche-res');
  function dire(txt) { if (!annonce) return; clearTimeout(minuterie); minuterie = setTimeout(function () { annonce.textContent = txt; }, 350); }
  function libelle(a) { var b = a.querySelector('b'); return b ? b.textContent : a.textContent; }
  var CLS = { education: 'u-edu', logiciels: 'u-soft', fournitures: 'u-four', electronique: 'u-elec', bio: 'u-bio' };
  var norm = function (x) { return String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  function charger() {
    if (index) return Promise.resolve(index);
    // pages du site, puis contenus ajoutés dans l'espace admin (absents si le service ne répond pas)
    var ajouts = fetch('/api/recherche?lang=' + (document.documentElement.lang === 'en' ? 'en' : 'fr')).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
    return Promise.all([fetch(dlg.getAttribute('data-index')).then(function (r) { return r.json(); }), ajouts]).then(function (deux) {
      index = deux[0].concat(deux[1]).map(function (x) { x.nt = norm(x.t); x.nd = norm(x.d); return x; }); return index;
    }).catch(function () { index = []; return index; });
  }
  function chercher() {
    var mots = norm(champ.value).split(/[^a-z0-9]+/).filter(function (m) { return m.length > 1; });
    ul.textContent = ''; vide.hidden = true;
    if (!mots.length || !index) { dire(''); return; }
    var res = index.map(function (x) {
      var sc = 0;
      for (var i = 0; i < mots.length; i++) { var m = mots[i], st = x.nt.indexOf(m) >= 0, sd = x.nd.indexOf(m) >= 0; if (!st && !sd) return null; sc += (st ? 3 : 0) + (sd ? 1 : 0) + (x.nt.indexOf(m) === 0 ? 3 : 0); }
      sc -= x.nt.length / 200;
      return { x: x, sc: sc };
    }).filter(Boolean).sort(function (a, b) { return b.sc - a.sc; }).slice(0, 8);
    vide.hidden = res.length > 0;
    dire(!res.length ? t('Aucun résultat.', 'No results.') : res.length === 1 ? t('1 résultat : ', '1 result: ') + res[0].x.t + t('. Entrée pour l\'ouvrir.', '. Press Enter to open it.') : res.length + t(' résultats. Flèches haut et bas pour choisir, Entrée pour ouvrir.', ' results. Use the up and down arrows to choose, Enter to open.'));
    res.forEach(function (r, n) {
      var li = document.createElement('li'), a = document.createElement('a'); a.href = r.x.u; if (!n) { a.className = 'actif'; a.setAttribute('aria-current', 'true'); }
      var p = document.createElement('span'); p.className = 'pastille ' + (CLS[r.x.s] || ''); p.setAttribute('aria-hidden', 'true');
      var d = document.createElement('span'), b = document.createElement('b'), sm = document.createElement('small');
      b.textContent = r.x.t; sm.textContent = r.x.d; d.appendChild(b); d.appendChild(sm);
      a.appendChild(p); a.appendChild(d); li.appendChild(a);
      if (r.x.a && r.x.a.id && r.x.a.nom) {
        var ab = document.createElement('button'); ab.type = 'button'; ab.className = 'recherche-ajout';
        ab.setAttribute('data-panier-ajout', ''); ab.setAttribute('data-id', r.x.a.id); ab.setAttribute('data-nom', r.x.a.nom); ab.setAttribute('data-prix', String(Number(r.x.a.prix) || 0));
        ab.textContent = t('Ajouter', 'Add'); ab.setAttribute('aria-label', t('Ajouter au panier : ', 'Add to cart: ') + r.x.a.nom);
        li.appendChild(ab);
      }
      ul.appendChild(li);
    });
  }
  function ouvrir() { dlg.showModal(); champ.select(); charger().then(chercher); }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-recherche]'); if (b) { e.preventDefault(); ouvrir(); } });
  document.addEventListener('keydown', function (e) {
    var tape = /^(input|textarea|select)$/i.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
    if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !tape)) { if (!dlg.open) { e.preventDefault(); ouvrir(); } }
  });
  var croix = dlg.querySelector('button[value="fermer"]');
  function etiquette() { if (croix) croix.setAttribute('aria-label', champ.value ? t('Effacer la recherche', 'Clear the search') : t('Fermer', 'Close')); }
  champ.addEventListener('input', function () { chercher(); etiquette(); });
  dlg.addEventListener('close', function () { champ.value = ''; ul.textContent = ''; vide.hidden = true; clearTimeout(minuterie); if (annonce) annonce.textContent = ''; etiquette(); });
  champ.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    var l = Array.prototype.slice.call(ul.querySelectorAll('a')); if (!l.length) return;
    e.preventDefault(); var i = l.indexOf(ul.querySelector('a.actif'));
    if (i >= 0) { l[i].classList.remove('actif'); l[i].removeAttribute('aria-current'); } i = (i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length; l[i].classList.add('actif'); l[i].setAttribute('aria-current', 'true'); l[i].scrollIntoView({ block: 'nearest' });
    clearTimeout(minuterie); if (annonce) annonce.textContent = (i + 1) + t(' sur ', ' of ') + l.length + ' : ' + libelle(l[i]);
  });
  dlg.querySelector('form').addEventListener('submit', function (e) {
    if (e.submitter && e.submitter.value === 'fermer') { if (champ.value) { e.preventDefault(); champ.value = ''; chercher(); etiquette(); champ.focus(); } return; }
    e.preventDefault(); var a = ul.querySelector('a.actif') || ul.querySelector('a'); if (a) window.location.href = a.href;
  });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
})();

/* En-tête qui se réduit après le premier écran */
(function () {
  var top = document.querySelector('.top'); if (!top) return;
  var r = false;
  function maj() { var n = window.scrollY > 160; if (n !== r) { r = n; top.classList.toggle('reduit', n); } }
  window.addEventListener('scroll', maj, { passive: true }); maj();
})();

/* Accueil : deux portes (enseignant / établissement), choix mémorisé */
(function () {
  var tabs = [].slice.call(document.querySelectorAll('.portes [role="tab"]'));
  if (!tabs.length) return;
  function choisir(t, focus) {
    t.parentNode.classList.add('pret');
    tabs.forEach(function (x) {
      var on = x === t;
      x.setAttribute('aria-selected', on ? 'true' : 'false');
      x.tabIndex = on ? 0 : -1;
      var p = document.getElementById(x.getAttribute('aria-controls')); if (p) p.hidden = !on;
      var s = document.querySelector('[data-scene="' + x.getAttribute('aria-controls') + '"]'); if (s) s.toggleAttribute('hidden', !on); // réaffichée, la scène se rejoue
    });
    if (focus) t.focus();
    try { localStorage.setItem('zinta.porte', t.id); } catch (e) {}
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { choisir(t); });
    t.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault(); choisir(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length], true);
    });
  });
  var garde = null; try { garde = document.getElementById(localStorage.getItem('zinta.porte')); } catch (e) {}
  choisir(tabs.indexOf(garde) >= 0 ? garde : tabs[0]);
})();

/* Accueil : les scènes animées attendent d'être à l'écran pour se jouer (sur téléphone, elles sont sous le texte) */
(function () {
  var s = document.querySelectorAll('.scene'); if (!s.length || !('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.remove('attend'); io.unobserve(e.target); } });
  }, { threshold: .5 });
  [].forEach.call(s, function (x) { x.classList.add('attend'); io.observe(x); });
})();

/* Bouton de téléchargement unique : adapté au système du visiteur (Windows par défaut) */
(function () {
  var liens = document.querySelectorAll('[data-dl-os]'); if (!liens.length) return;
  var ua = navigator.userAgent;
  var os = /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'mobile'
    : /Mac OS X|Macintosh/.test(ua) ? 'mac' : /CrOS|Linux|X11/.test(ua) ? 'linux' : 'win';
  if (os === 'win') return;
  [].forEach.call(liens, function (a) {
    var url = a.getAttribute('data-' + os); if (!url) return;
    a.href = url; if (os === 'mobile') a.rel = 'noopener';
    var s = a.querySelector('span'); if (s) s.textContent = a.getAttribute('data-l-' + os);
  });
})();

/* Accueil : arrêt des animations à la demande, et pause des panneaux hors de l'écran */
(function () {
  var b = document.querySelector('[data-pause]'), volets = document.querySelectorAll('.volet');
  if (!volets.length) return;
  var en = document.documentElement.lang === 'en', calme = window.matchMedia('(prefers-reduced-motion: reduce)');
  var leger = navigator.connection && navigator.connection.saveData;
  function fond(v, jouer) { var f = v.querySelector('video[data-fond]'); if (!f) return; if (jouer) { var p = f.play(); if (p) p.catch(function () {}); } else f.pause(); }
  var arret = false; try { arret = localStorage.getItem('zinta.anim') === 'non'; } catch (e) {}
  function appliquer() {
    document.documentElement.classList.toggle('sans-anim', arret);
    if (b) { b.textContent = arret ? (en ? 'Play animations' : 'Relancer les animations') : (en ? 'Stop animations' : 'Arrêter les animations'); }
    [].forEach.call(volets, function (v) { fond(v, !arret && !calme.matches && !leger && !v.classList.contains('loin')); });
  }
  if (b) { b.hidden = calme.matches; b.removeAttribute('aria-pressed'); b.addEventListener('click', function () { arret = !arret; try { localStorage.setItem('zinta.anim', arret ? 'non' : 'oui'); } catch (e) {} appliquer(); }); }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('loin', !e.isIntersecting); }); appliquer(); }, { threshold: .15 });
    [].forEach.call(volets, function (v) { v.classList.add('loin'); io.observe(v); });
  }
  appliquer();
})();

/* Contenus de l'espace admin : filtres par famille, vidéos YouTube chargées au clic, commentaires */
(function () {
  var en = document.documentElement.lang === 'en', t = function (fr, a) { return en ? a : fr; };
  document.addEventListener('click', function (e) {
    var f = e.target.closest && e.target.closest('[data-filtre]');
    if (f) {
      var z = f.closest('.zone'), v = f.getAttribute('data-filtre');
      [].forEach.call(z.querySelectorAll('[data-filtre]'), function (x) { x.setAttribute('aria-pressed', x === f ? 'true' : 'false'); });
      var maj = function () { [].forEach.call(z.querySelectorAll('[data-famille]'), function (x) { x.hidden = !!v && x.getAttribute('data-famille') !== v; }); };
      if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(maj); else maj();
      return;
    }
    var y = e.target.closest && e.target.closest('[data-youtube]');
    if (y && /^[\w-]{11}$/.test(y.getAttribute('data-youtube'))) {
      var c = document.createElement('iframe'); c.className = 'yt'; c.title = y.getAttribute('data-titre'); c.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; c.allowFullscreen = true;
      c.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(y.getAttribute('data-youtube')) + '?autoplay=1&rel=0'; y.replaceWith(c); c.focus();
    }
  });
  [].forEach.call(document.querySelectorAll('[data-commentaire]'), function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var b = f.querySelector('button'), etat = f.querySelector('[data-etat]'), x = f.elements;
      b.disabled = true; etat.textContent = t('Envoi…', 'Sending…');
      fetch('/api/commentaires', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ section: f.getAttribute('data-commentaire'), nom: x.nom.value, texte: x.texte.value, site: x.site.value, langue: en ? 'en' : 'fr' }) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (o) { if (!r.ok) throw new Error((!en && o.erreur) || ''); }); })
        .then(function () { f.reset(); etat.textContent = t('Merci. Votre commentaire sera publié après validation.', 'Thank you. Your comment will be published after approval.'); })
        .catch(function (er) { etat.textContent = (er instanceof TypeError ? '' : er.message) || t('Envoi impossible pour le moment. Écrivez-nous sur WhatsApp.', 'Could not send right now. Message us on WhatsApp.'); })
        .then(function () { b.disabled = false; });
    });
  });
})();

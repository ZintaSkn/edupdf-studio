// Espace admin de zintaservices.com : contenus, médias, commentaires. Chaque enregistrement publié est visible aussitôt sur le site.
(function () {
  'use strict';
  const NOMS = { education: 'Éducation', electronique: 'Électronique', sante: 'Bio santé' };
  const TYPES = { produit: 'Produit', annonce: 'Annonce publicitaire', astuce: 'Astuce ou conseil', video: 'Vidéo', photo: 'Photos' };
  const ETATS = { publie: 'En ligne', brouillon: 'Brouillon', archive: 'Archivé', attente: 'À valider' };
  const FAMILLES = { education: ['Logiciels', 'Écriture', 'Cahiers et papier', 'Classement', 'Matériel de classe', 'Calculatrices'], electronique: ['Appareils', 'Accessoires informatiques', 'Stockage', 'Charge et énergie', 'Impression', 'Réseau'], sante: ['Compléments alimentaires', 'Alimentation bio', 'Bien-être et soins'] };
  const $ = (s, r = document) => r.querySelector(s), vue = $('#vue'), dlg = $('#fenetre');
  let E = null, onglet = location.hash.slice(1) || 'education', filtre = { q: '', type: '', statut: '' };

  // construction sûre : les textes ne sont jamais interprétés comme du HTML
  function h(nom, a, ...enfants) {
    const el = document.createElement(nom);
    for (const [k, v] of Object.entries(a || {})) { if (v === null || v === undefined || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'value') el.value = v; else if (k === 'checked') el.checked = v; else el.setAttribute(k, v === true ? '' : v); }
    el.append(...enfants.flat(9).filter((x) => x !== null && x !== undefined && x !== false)); return el;
  }
  const bouton = (t, f, cls = '', a = {}) => h('button', { type: 'button', class: 'b ' + cls, onclick: f, ...a }, t);
  let minuterie; const dire = (t) => { $('#annonce').textContent = t; clearTimeout(minuterie); minuterie = setTimeout(() => { $('#annonce').textContent = ''; }, 5000); };
  const jour = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Abidjan' });
  const fcfa = (n) => Number(n).toLocaleString('fr-FR') + ' FCFA';

  async function api(m, chemin, corps) {
    let r;
    try { r = await fetch('/api/admin/' + chemin, { method: m, redirect: 'manual', headers: { 'X-Zinta': '1', ...(corps ? { 'Content-Type': 'application/json' } : {}) }, body: corps ? JSON.stringify(corps) : undefined }); }
    catch { throw new Error('Pas de connexion. Rien n’a été perdu : réessayez.'); }
    if (r.type === 'opaqueredirect' || r.status === 401) throw new Error('Votre session a expiré. Ouvrez l’espace admin dans un nouvel onglet pour vous reconnecter, puis réessayez ici.');
    const o = await r.json().catch(() => ({})); if (!r.ok) throw new Error(o.erreur || 'Erreur ' + r.status); return o;
  }
  const recharger = async () => { E = await api('GET', 'etat'); afficher(); };
  async function agir(f, message) { try { await f(); await recharger(); if (message) dire(message); } catch (e) { dire(e.message); } }

  // ---------------------------------------------------------------- médias
  const media = (id) => E.medias.find((m) => m.id === id);
  const apercu = (m) => (m && m.tailles.length ? `/medias/${m.id}/${m.tailles[0]}.${m.ext.split('+')[0]}` : '');
  const vignette = (m, cls = 'vig') => { const s = apercu(m); return s ? h('img', { class: cls, src: s, alt: m.alt_fr || m.nom, loading: 'lazy' }) : h('span', { class: cls === 'vig' ? 'vig' : 'sans' }, m ? 'Vidéo' : ''); };
  const versBlob = (c, type, q) => new Promise((ok) => c.toBlob(ok, type, q));
  /** Réduit une image en 3 tailles : pages légères, et données cachées de la photo (lieu, appareil) retirées. */
  async function tailles(source, L, H) {
    const out = [];
    for (const t of [480, 960, 1600]) {
      if (out.length && L <= [480, 960, 1600][out.length - 1]) break;
      const l = Math.min(t, L), c = h('canvas', { width: l, height: Math.max(1, Math.round(l * H / L)) }), x = c.getContext('2d');
      x.drawImage(source, 0, 0, c.width, c.height);
      let b = await versBlob(c, 'image/webp', 0.82), ext = 'webp';
      if (!b || b.type !== 'image/webp') { const j = h('canvas', { width: c.width, height: c.height }), y = j.getContext('2d'); y.fillStyle = '#fff'; y.fillRect(0, 0, j.width, j.height); y.drawImage(c, 0, 0); b = await versBlob(j, 'image/jpeg', 0.84); ext = 'jpg'; }
      if (!b) throw new Error('Image illisible.');
      out.push({ nom: `${t}.${ext}`, blob: b });
    }
    return out;
  }
  function envoyer(url, blob, avance) {
    return new Promise((ok, ko) => {
      const x = new XMLHttpRequest(); x.open('PUT', url); x.setRequestHeader('X-Zinta', '1');
      x.upload.onprogress = (e) => { if (e.lengthComputable) avance(e.loaded); };
      x.onload = () => { if (x.status === 200 && /json/.test(x.getResponseHeader('content-type') || '')) ok(); else { let m; try { m = JSON.parse(x.responseText).erreur; } catch { /* réponse vide */ } ko(new Error(m || 'Envoi refusé (' + x.status + ').')); } };
      x.onerror = () => ko(new Error('Envoi interrompu. Vérifiez la connexion.')); x.send(blob);
    });
  }
  function ouvrirVideo(f) {
    return new Promise((ok, ko) => {
      const v = document.createElement('video'), u = URL.createObjectURL(f); v.muted = true; v.playsInline = true; v.preload = 'auto';
      const non = () => ko(new Error(`« ${f.name} » : ce format vidéo ne se lit pas dans le navigateur. Utilisez un fichier MP4 (H.264).`));
      const trop = setTimeout(non, 20000); v.onerror = non; v.onloadeddata = () => { if (!v.videoWidth) return non(); v.onseeked = () => { clearTimeout(trop); ok(v); }; v.currentTime = Math.min(1, (v.duration || 2) / 2); }; v.src = encodeURI(u);
    });
  }
  async function televerser(f, avance) {
    let genre, L, H, fichiers;
    if (/^image\/(jpeg|png|webp|gif|avif|heic|heif|bmp)$/.test(f.type)) {
      genre = 'image'; let b; try { b = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch { throw new Error(`« ${f.name} » : image illisible par ce navigateur. Utilisez une photo JPEG ou PNG.`); }
      L = b.width; H = b.height; fichiers = await tailles(b, L, H);
    } else if (/^video\/(mp4|quicktime|webm)$/.test(f.type)) {
      if (f.size > 95 * 1048576) throw new Error(`« ${f.name} » dépasse 95 Mo. Réduisez la vidéo ou mettez-la sur YouTube.`);
      genre = 'video'; const v = await ouvrirVideo(f); L = v.videoWidth; H = v.videoHeight;
      fichiers = [...await tailles(v, L, H), { nom: f.type === 'video/webm' ? 'video.webm' : 'video.mp4', blob: f }]; URL.revokeObjectURL(v.src);
    } else throw new Error(`« ${f.name} » : format non accepté. Images JPEG, PNG, WebP ; vidéos MP4, WebM.`);
    const { id } = await api('POST', 'medias', { genre, nom: f.name, largeur: L, hauteur: H }), total = fichiers.reduce((s, x) => s + x.blob.size, 0); let fait = 0;
    for (const x of fichiers) { await envoyer(`/api/admin/medias/${id}/${x.nom}`, x.blob, (n) => avance((fait + n) / total)); fait += x.blob.size; }
    await api('POST', `medias/${id}/fini`, {}); return id;
  }
  function zoneDepot(apres) {
    const etat = h('div'), entree = h('input', { type: 'file', multiple: true, accept: 'image/*,video/mp4,video/quicktime,video/webm' });
    const traiter = async (l) => {
      const ids = [], erreurs = []; entree.disabled = true;
      for (const f of l) { const p = h('progress', { max: 1, value: 0, 'aria-label': 'Envoi de ' + f.name }); etat.replaceChildren(h('p', { class: 'aide' }, 'Envoi de ' + f.name + '…'), p); try { ids.push(await televerser(f, (x) => { p.value = x; })); } catch (e) { erreurs.push(e.message); } }
      entree.disabled = false; entree.value = ''; etat.replaceChildren(...erreurs.map((x) => h('p', { class: 'erreur' }, x)));
      if (ids.length) { E.medias = (await api('GET', 'etat')).medias; apres(ids); }
    };
    entree.addEventListener('change', () => traiter([...entree.files]));
    const d = h('label', { class: 'depot' }, entree, h('b', {}, 'Ajouter des photos ou des vidéos'), h('br'), h('span', { class: 'aide' }, 'Touchez ici ou glissez les fichiers. Les photos sont allégées automatiquement ; vidéos de 95 Mo au plus.'));
    d.addEventListener('dragover', (e) => { e.preventDefault(); d.classList.add('sur'); }); d.addEventListener('dragleave', () => d.classList.remove('sur'));
    d.addEventListener('drop', (e) => { e.preventDefault(); d.classList.remove('sur'); traiter([...e.dataTransfer.files]); });
    return h('div', {}, d, etat);
  }
  /** Choix des médias d'un contenu : envoi direct ou médiathèque. */
  function selecteur(ids, max = 12) {
    const boite = h('div'); let ouvert = false;
    const dessiner = () => {
      const bouger = (i, n) => { const [x] = ids.splice(i, 1); ids.splice(i + n, 0, x); dessiner(); };
      const libres = E.medias.filter((m) => !m.archive && !ids.includes(m.id));
      boite.replaceChildren(zoneDepot((n) => { ids.push(...n); ids.splice(0, Math.max(0, ids.length - max)); dessiner(); }),
        h('ul', { class: 'vignettes' }, ids.map((id, i) => h('li', {}, vignette(media(id), 'v'), h('div', { class: 'act' }, max > 1 && i ? bouton('←', () => bouger(i, -1), 's', { 'aria-label': 'Avancer ce média' }) : null, bouton('Retirer', () => { ids.splice(i, 1); dessiner(); }, 's d'))))),
        libres.length ? bouton(ouvert ? 'Fermer la médiathèque' : 'Choisir dans la médiathèque', () => { ouvert = !ouvert; dessiner(); }, 's') : '',
        ouvert ? h('ul', { class: 'vignettes' }, libres.map((m) => h('li', {}, h('button', { type: 'button', class: 'choix', onclick: () => { if (max === 1) ids.splice(0); if (ids.length < max) ids.push(m.id); dessiner(); } }, vignette(m, 'v'), m.nom)))) : '');
    };
    dessiner(); return boite;
  }

  // ---------------------------------------------------------------- fenêtre
  let modifie = false;
  function fenetre(titre, contenu, pied) {
    modifie = false; const err = h('p', { class: 'erreur', role: 'alert' });
    dlg.replaceChildren(h('div', { class: 'f-tete' }, h('h2', { id: 'f-titre' }, titre), bouton('Fermer', fermer, 's')), h('div', { class: 'f-corps' }, contenu), h('div', { class: 'f-pied' }, err, pied(err)));
    if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
  }
  function fermer() { if (modifie && !confirm('Fermer sans enregistrer vos modifications ?')) return; modifie = false; dlg.close(); }
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); fermer(); }); dlg.addEventListener('input', () => { modifie = true; });
  addEventListener('beforeunload', (e) => { if (modifie && dlg.open) e.preventDefault(); });
  const champ = (l, nom, v, a = {}, aide) => h('label', { class: a.large ? 'large' : null }, l, aide ? h('small', {}, ' — ' + aide) : null, a.zone ? h('textarea', { name: nom, maxlength: a.max, value: v || '' }) : h('input', { name: nom, value: v ?? '', type: a.type || 'text', maxlength: a.max, min: a.min, step: a.step, list: a.list, inputmode: a.inputmode, required: a.requis, placeholder: a.ex }));

  function editer(e, type) {
    const neuf = !e; e = e || { section: onglet, type, medias: [], dispo: 1, titre_fr: '' }; const ids = e.medias.filter(media), prod = e.type === 'produit';
    const f = h('form', { class: 'champs', onsubmit: (x) => x.preventDefault() },
      champ('Titre', 'titre_fr', e.titre_fr, { max: 120, requis: true, large: true }),
      champ({ produit: 'Description', annonce: 'Texte de l’annonce', astuce: 'Conseil', video: 'Présentation', photo: 'Légende' }[e.type], 'texte_fr', e.texte_fr, { zone: true, max: 4000, large: true }, e.section === 'sante' && e.type !== 'photo' ? 'pas de promesse de guérison ; la mention « ne remplace pas un avis médical » s’affiche sous les astuces' : 'une ligne vide sépare deux paragraphes'),
      prod ? [champ('Prix en FCFA', 'prix', e.prix, { type: 'number', min: 0, step: 1, inputmode: 'numeric' }, 'vide = prix sur devis'), champ('Prix promotionnel', 'prix_promo', e.prix_promo, { type: 'number', min: 0, step: 1, inputmode: 'numeric' }, 'facultatif'),
        champ('Unité', 'unite_fr', e.unite_fr, { max: 40, ex: 'l’unité, le paquet de 5' }), champ('Famille', 'famille', e.famille, { max: 40, list: 'familles' }, 'crée les filtres de la page'), h('datalist', { id: 'familles' }, [...new Set([...FAMILLES[e.section], ...E.elements.filter((x) => x.section === e.section).map((x) => x.famille)])].filter(Boolean).map((x) => h('option', { value: x })))] : null,
      e.type === 'video' ? champ('Adresse YouTube', 'youtube', e.youtube, { large: true, ex: 'https://youtu.be/…' }, 'ou envoyez un fichier vidéo ci-dessous') : null,
      h('div', { class: 'large' }, h('h3', {}, 'Photos et vidéos'), selecteur(ids)),
      champ('Lien du bouton', 'lien', e.lien, { large: true, ex: 'https://… ou /contact/' }, 'facultatif'),
      champ('Afficher à partir du', 'debut', e.debut, { type: 'date' }, 'facultatif'), champ('Retirer après le', 'fin', e.fin, { type: 'date' }, 'facultatif'),
      h('label', {}, h('input', { type: 'checkbox', name: 'vedette', checked: !!e.vedette }), 'Mettre en premier'), prod ? h('label', {}, h('input', { type: 'checkbox', name: 'dispo', checked: !!e.dispo }), 'Disponible') : null,
      h('details', { class: 'large' }, h('summary', {}, 'Version anglaise (facultatif)'), h('div', { class: 'champs' }, champ('Titre anglais', 'titre_en', e.titre_en, { max: 120, large: true }), champ('Texte anglais', 'texte_en', e.texte_en, { zone: true, max: 4000, large: true }), prod ? champ('Unité en anglais', 'unite_en', e.unite_en, { max: 40 }) : null)));
    fenetre((neuf ? 'Ajouter : ' : 'Modifier : ') + TYPES[e.type].toLowerCase(), f, (err) => {
      const garder = async (statut, message) => {
        err.textContent = ''; if (!f.reportValidity()) return;
        const v = Object.fromEntries(new FormData(f)), nb = (x) => (x === '' || x === undefined ? null : Number(x));
        const c = { ...v, section: e.section, type: e.type, version: e.version, prix: nb(v.prix), prix_promo: nb(v.prix_promo), vedette: !!v.vedette, dispo: prod ? !!v.dispo : true, medias: ids, statut };
        const bs = dlg.querySelectorAll('.f-pied button'); bs.forEach((b) => { b.disabled = true; });
        try { await (neuf ? api('POST', 'elements', c) : api('PUT', 'elements/' + e.id, c)); modifie = false; dlg.close(); await recharger(); dire(message); }
        catch (x) { err.textContent = x.message; } finally { bs.forEach((b) => { b.disabled = false; }); }
      };
      return [bouton('Enregistrer en brouillon', () => garder('brouillon', 'Brouillon enregistré : il n’est pas visible sur le site.')), bouton('Publier', () => garder('publie', 'Publié : le site est à jour.'), 'p')];
    });
  }

  // ---------------------------------------------------------------- vues
  function carte(e, i, l) {
    const statut = (s, m) => agir(() => api('POST', `elements/${e.id}/statut`, { statut: s }), m), periode = e.fin && e.fin < new Date().toISOString().slice(0, 10) ? 'terminé le ' + e.fin : e.debut && e.debut > new Date().toISOString().slice(0, 10) ? 'prévu le ' + e.debut : '';
    const bouger = (n) => { const ids = l.map((x) => x.id); const [x] = ids.splice(i, 1); ids.splice(i + n, 0, x); agir(() => api('POST', 'elements/ordre', { ids })); };
    return h('li', {}, vignette(media(e.medias[0])), h('div', {}, h('h3', {}, e.titre_fr), h('p', { class: 'meta' }, h('span', { class: 'etat ' + e.statut }, ETATS[e.statut]), ' ' + [TYPES[e.type], e.famille, e.type === 'produit' ? (e.prix_promo ?? e.prix ? fcfa(e.prix_promo ?? e.prix) : 'sur devis') : '', e.type === 'produit' && !e.dispo ? 'indisponible' : '', periode, e.statut === 'archive' ? NOMS[e.section] : ''].filter(Boolean).join(', '))),
      h('div', { class: 'act' }, e.statut === 'archive'
        ? [bouton('Restaurer', () => statut('brouillon', 'Restauré en brouillon.'), 's'), bouton('Supprimer', () => { if (confirm(`Supprimer définitivement « ${e.titre_fr} » ? Cette action ne peut pas être annulée.`)) agir(() => api('DELETE', 'elements/' + e.id), 'Supprimé.'); }, 's d')]
        : [l && i ? bouton('↑', () => bouger(-1), 's', { 'aria-label': 'Monter ' + e.titre_fr }) : null, l && i < l.length - 1 ? bouton('↓', () => bouger(1), 's', { 'aria-label': 'Descendre ' + e.titre_fr }) : null, bouton('Modifier', () => editer(e), 's'),
          e.statut === 'publie' ? bouton('Retirer du site', () => statut('brouillon', 'Retiré du site, gardé en brouillon.'), 's') : bouton('Publier', () => statut('publie', 'Publié : le site est à jour.'), 's p'), bouton('Archiver', () => statut('archive', 'Archivé. Retrouvez-le dans Archives.'), 's')]));
  }
  function vueSection(s) {
    const tout = E.elements.filter((e) => e.section === s && e.statut !== 'archive'), r = E.reglages[s] || {};
    const liste = h('div'), dessiner = () => {
      const q = filtre.q.toLowerCase(), l = tout.filter((e) => (!filtre.type || e.type === filtre.type) && (!filtre.statut || e.statut === filtre.statut) && (!q || (e.titre_fr + ' ' + e.famille).toLowerCase().includes(q))), libre = !q && !filtre.statut;
      liste.replaceChildren(l.length ? h('ul', { class: 'liste' }, l.map((e, i) => carte(e, i, libre ? l : null))) : h('p', { class: 'vide' }, tout.length ? 'Aucun contenu ne correspond à ce filtre.' : 'Rien pour l’instant. Ajoutez un premier produit, une annonce ou une vidéo.'));
    };
    const choix = (nom, o, tous) => h('select', { 'aria-label': tous, onchange: (e) => { filtre[nom] = e.target.value; dessiner(); } }, h('option', { value: '' }, tous), Object.entries(o).map(([k, v]) => h('option', { value: k, selected: filtre[nom] === k }, v)));
    dessiner();
    return [h('div', { class: 'tete' }, h('h1', {}, NOMS[s]), bouton('Modifier le panneau d’accueil', () => panneau(s, r))),
      h('section', { class: 'bloc' }, h('h2', {}, 'Ajouter'), h('div', { class: 'barre' }, Object.entries(TYPES).map(([k, v]) => bouton(v, () => editer(null, k), k === 'produit' ? 'p' : '')))),
      h('div', { class: 'barre' }, h('input', { type: 'search', placeholder: 'Rechercher un contenu', 'aria-label': 'Rechercher un contenu', value: filtre.q, oninput: (e) => { filtre.q = e.target.value; dessiner(); } }), choix('type', TYPES, 'Tous les types'), choix('statut', { publie: 'En ligne', brouillon: 'Brouillon' }, 'Tous les états')), liste];
  }
  function panneau(s, r) {
    const ids = r.media && media(r.media) ? [r.media] : [];
    const f = h('form', { class: 'champs', onsubmit: (x) => x.preventDefault() }, h('p', { class: 'large aide' }, 'Laissez un champ vide pour garder le texte et l’animation d’origine.'), champ('Titre', 'titre_fr', r.titre_fr, { max: 40 }), champ('Titre anglais', 'titre_en', r.titre_en, { max: 40 }), champ('Accroche', 'accroche_fr', r.accroche_fr, { max: 160, large: true }), champ('Accroche anglaise', 'accroche_en', r.accroche_en, { max: 160, large: true }), h('div', { class: 'large' }, h('h3', {}, 'Photo ou vidéo de fond'), selecteur(ids, 1)));
    fenetre('Panneau d’accueil : ' + NOMS[s], f, (err) => bouton('Publier', async () => { try { await api('PUT', 'reglages/' + s, { ...Object.fromEntries(new FormData(f)), media: ids[0] || '' }); modifie = false; dlg.close(); await recharger(); dire('Panneau mis à jour sur le site.'); } catch (e) { err.textContent = e.message; } }, 'p'));
  }
  function vueMedias() {
    const l = E.medias.filter((m) => !m.archive), poids = E.medias.reduce((s, m) => s + m.octets, 0);
    return [h('div', { class: 'tete' }, h('h1', {}, 'Médiathèque'), h('p', { class: 'aide' }, `${E.medias.length} fichier(s), ${(poids / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`)), zoneDepot(() => { afficher(); dire('Médias ajoutés.'); }),
      l.length ? h('ul', { class: 'vignettes' }, l.map((m) => h('li', {}, vignette(m, 'v'), m.nom, h('div', { class: 'act' }, bouton('Décrire', () => decrire(m), 's'), bouton('Archiver', () => agir(() => api('PUT', 'medias/' + m.id, { ...m, archive: true }), 'Média archivé.'), 's'))))) : h('p', { class: 'vide' }, 'Aucun média.')];
  }
  function decrire(m) {
    const f = h('form', { class: 'champs', onsubmit: (x) => x.preventDefault() }, h('p', { class: 'large aide' }, 'Décrivez ce qu’on voit : ce texte est lu aux personnes aveugles et par Google.'), champ('Description', 'alt_fr', m.alt_fr, { max: 200, large: true }), champ('Description anglaise', 'alt_en', m.alt_en, { max: 200, large: true }));
    fenetre(m.nom, f, (err) => bouton('Enregistrer', async () => { try { await api('PUT', 'medias/' + m.id, { ...Object.fromEntries(new FormData(f)), archive: !!m.archive }); modifie = false; dlg.close(); await recharger(); dire('Description enregistrée.'); } catch (e) { err.textContent = e.message; } }, 'p'));
  }
  // ---------------------------------------------------------------- commandes
  const SUIVI = { recue: 'Reçue', payee: 'Payée, à livrer', livree: 'Livrée', annulee: 'Annulée' }, CANAL = { wa: 'WhatsApp', mail: 'e-mail', copy: 'message copié' };
  const totalDe = (c) => (c.total ? fcfa(c.total) : '') + (c.devis ? (c.total ? ' + ' : '') + 'articles sur devis' : '');
  // Le nom vient du client : seuls lettres, chiffres et espaces entrent dans une commande à copier dans PowerShell
  const sur = (t) => String(t).normalize('NFC').replace(/[^\p{L}\p{N} .]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'Client';
  const DOSSIER = '"$env:USERPROFILE\\SknEDUpdf-licences"';
  function lienWa(c, message, titre = 'Écrire sur WhatsApp') {
    let n = c.tel.replace(/^\+|^00/, '').replace(/\D/g, ''); if (/^0\d{9}$/.test(n)) n = '225' + n; if (n.length < 10) return null;
    return h('a', { class: 'b s', target: '_blank', rel: 'noopener', href: `https://wa.me/${n}?text=${encodeURIComponent(message || `Bonjour, au sujet de votre commande ${c.ref} chez ZintaServices : `)}` }, titre);
  }
  // ---- coffre des licences : réservé à l'adresse de l'administrateur, sur n'importe quel appareil ; une clé à la fois
  const enLigne = (k) => !!(E.coffre && E.coffre.logiciels.includes(k)), emise = (c, k) => E.coffre && E.coffre.emises.find((x) => x.ref === c.ref && x.logiciel === k);
  const exacte = (t) => new Date(t).toLocaleString('fr-FR', { timeZone: 'Africa/Abidjan', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' (heure d’Abidjan)';
  const enCours = (x) => x.nb < x.total && !x.arret;
  /** Bouton d'une fenêtre : bloqué pendant l'action, l'erreur s'affiche à côté. */
  const action = (t, err, f) => { const b = bouton(t, async () => { b.disabled = true; err.textContent = ''; try { await f(); } catch (e) { err.textContent = e.message; } b.disabled = false; }, 'p'); return b; };
  async function creerLicence(c, k, postes, remplacer) {
    const titre = remplacer ? 'Remplacer la licence' : 'Créer la licence';
    let p; const demander = () => api('POST', 'coffre/preparer', { ref: c.ref, logiciel: k, postes, remplacer }); try { p = await demander(); } catch (e) { dire(e.message); return recharger(); }
    fenetre(titre, [h('p', {}, gras(p.nom), ' : ' + p.resume + '.'), h('p', { class: 'aide' }, `Commande ${c.ref}, ${c.nom || c.org || c.email}. Vérifiez ces informations : ${remplacer ? 'une licence ne se remplace qu’une fois. L’ancienne clé reste valable sur l’ordinateur pour lequel elle a été créée.' : 'une licence créée ne se modifie plus.'}`),
      h('p', { class: 'aide' }, `Les clés sont créées une par une, avec au moins ${p.delai / 1000} secondes entre deux clés.` + (p.nb > 1 ? ` Pour ${p.nb} clés, comptez environ ${Math.ceil((p.nb - 1) * p.delai / 60000)} minutes. Vous pouvez fermer la page.` : ''))],
      (err) => action(titre, err, async () => {
        if (!p) p = await demander(); const { accord } = p; p = null; // un accord ne sert qu'une fois
        const o = await api('POST', 'coffre/creer', { accord }); modifie = false; dlg.close(); await recharger();
        if (o.nb === o.total) return revoirCle(c, k); dire('Demande enregistrée : les clés se créent une par une.');
      }));
  }
  async function revoirCle(c, k) { try { montrerCle(c, await api('POST', 'coffre/revoir', { ref: c.ref, logiciel: k })); } catch (e) { dire(e.message); } }
  function montrerCle(c, o) {
    const zone = h('textarea', { readonly: true, rows: 12, 'aria-label': 'Message à envoyer au client', value: o.message }), court = o.message.length < 3000;
    const fichier = () => { const u = URL.createObjectURL(new Blob([o.message], { type: 'text/plain;charset=utf-8' })); h('a', { href: u, download: `licence-${o.ref}.txt` }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
    fenetre(o.cles.length > 1 ? `${o.cles.length} licences prêtes` : 'Licence prête', [h('p', {}, 'Envoyez ce message au client. Vous pourrez le revoir depuis cette commande.'), zone],
      () => [bouton('Copier le message', async () => { try { await navigator.clipboard.writeText(o.message); dire('Message copié.'); } catch { zone.select(); dire('Copie impossible : le texte est sélectionné, copiez-le à la main.'); } }, 'p'), court ? lienWa(c, o.message, 'Envoyer sur WhatsApp') : null,
        court && c.email ? h('a', { class: 'b s', href: `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent('Votre licence ' + o.nom)}&body=${encodeURIComponent(o.message)}` }, 'Envoyer par e-mail') : null, o.cles.length > 1 ? bouton('Télécharger en fichier', fichier, 's') : null].filter(Boolean));
  }
  /** Code mal saisi ou nouvel ordinateur : une seule nouvelle clé par commande, avec la même échéance. */
  function remplacement(c, k) {
    const code = h('input', { type: 'text', placeholder: 'XXXX-XXXX-XXXX-XXXX', autocomplete: 'off', spellcheck: 'false' });
    return h('details', { class: 'remplacer' }, h('summary', {}, 'Mauvais code ou nouvel ordinateur ?'), h('p', { class: 'aide' }, 'Une seule fois par commande, sans prolonger la licence. L’ancienne clé reste valable sur son ordinateur.'),
      h('label', {}, 'Nouveau code du poste', code), bouton('Remplacer la licence', () => { const l = code.value.toUpperCase().split(/[\s,;]+/).filter(Boolean); if (!l.length) { code.focus(); return dire('Saisissez le nouveau code du poste.'); } creerLicence(c, k, l, true); }, 's'));
  }
  /** Bouton de création, avancement, ou rappel de la licence déjà créée. */
  function blocLicence(c, k, postes) {
    const x = emise(c, k); if (!x) return h('div', { class: 'act licence' }, bouton('Créer la licence', () => creerLicence(c, k, postes), 's p'));
    if (enCours(x)) return h('div', { class: 'act licence' }, h('p', { class: 'aide', role: 'status' }, `Création en cours : ${x.nb} clé(s) sur ${x.total}.` + (E.coffre.prochaine ? ` Prochaine clé vers ${exacte(E.coffre.prochaine)}.` : '')), bouton('Actualiser', recharger, 's'));
    const h1 = x.heures[0], h2 = x.heures[x.heures.length - 1];
    return h('div', { class: 'act licence' }, h('p', { class: x.arret ? 'alerte' : 'aide' }, x.arret ? `Arrêtée après ${x.nb} clé(s) sur ${x.total} : ${x.arret}` : h1 === h2 ? `Créée le ${exacte(h1)}.` : `${x.nb} clés créées, du ${exacte(h1)} au ${exacte(h2)}.`), bouton('Revoir la clé', () => revoirCle(c, k), 's'),
      x.remplacee ? h('p', { class: 'aide' }, 'Cette licence a déjà été remplacée une fois.') : x.remplacable ? remplacement(c, k) : null);
  }
  // ---- guide de livraison : licences créées par le coffre s'il est activé, sinon sur le PC du vendeur
  const POSTE = /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/;
  const gras = (t) => h('b', {}, t), lien = (url, t) => h('a', { href: url, target: '_blank', rel: 'noopener' }, t);
  const copiable = (cmd) => h('div', { class: 'cmd' }, h('code', {}, cmd), bouton('Copier', async () => { try { await navigator.clipboard.writeText(cmd); dire('Commande copiée. Collez-la dans PowerShell.'); } catch { dire('Copie impossible : sélectionnez le texte à la main.'); } }, 's'));
  const ouvrir = () => ['Sur votre PC, ouvrez ', gras('PowerShell'), ' (menu Démarrer, tapez « PowerShell »).'];
  const envoiCle = (c) => ['Copiez tout le texte affiché sous « Message à envoyer au client », puis collez-le dans WhatsApp ou un e-mail', c ? ', avec les boutons en bas de cette commande.' : '.', ' Ne collez jamais la clé dans cet espace admin.'];
  const LOGICIELS = {
    sknedu: { nom: 'SknEDU-studio', etapes: (c) => (enLigne('sknedu') && !(c && !c.code) ? [
      c ? ['Cliquez sur ce bouton, puis vérifiez le résumé et confirmez.', blocLicence(c, 'sknedu')] : ['Dans la commande payée, cliquez sur ', gras('Créer la licence'), ', puis vérifiez le résumé.'],
      ['Envoyez au client le message préparé.'],
      ['Le client ouvre ', gras('Aide › Licence et édition'), ', colle la clé et clique sur ', gras('Activer'), '. Il lui faut Internet et l’adresse e-mail de sa commande', c && c.email ? ` (${c.email})` : '', '.'],
    ] : [
      ouvrir(),
      c && !c.code ? ['Il manque le code « SKNC. » du client. Demandez-lui de renvoyer sa commande depuis ', lien('/sknedu-studio/commander/', 'la page de commande'), ', puis suivez les étapes de cette nouvelle commande.']
        : [c ? 'Copiez cette commande, collez-la dans PowerShell, puis appuyez sur Entrée.' : 'Dans la commande du client, copiez la ligne préparée, collez-la dans PowerShell, puis appuyez sur Entrée.', c ? copiable(`cd D:\\EduPDF; node tools/licence.js commande ${DOSSIER} ${c.code} --paye`) : null],
      ['Comparez « MONTANT À AVOIR REÇU » avec l’argent réellement arrivé.', c && c.total ? ` Pour cette commande : ${fcfa(c.total)}.` : ''],
      envoiCle(c),
      ['Le client ouvre ', gras('Aide › Licence et édition'), ', colle la clé et clique sur ', gras('Activer'), '. Il lui faut Internet et l’adresse e-mail de sa commande', c && c.email ? ` (${c.email})` : '', '.'],
    ]), aide: 'PowerShell répond « a déjà été émise » : la clé existe. Ouvrez le fichier indiqué avec le Bloc-notes et envoyez son contenu. « Commande différente des offres » : vérifiez avec le client avant de continuer.' },
    sknia: { nom: 'SknIADetector', etapes: (c, qte) => {
      const zone = h('div'), saisie = c && h('input', { type: 'text', value: c.postes.join(' '), placeholder: 'XXXX-XXXX-XXXX-XXXX', autocomplete: 'off', spellcheck: 'false', oninput: () => preparer() });
      const preparer = () => {
        const l = [...new Set(saisie.value.toUpperCase().split(/[\s,;]+/).filter(Boolean))], faux = l.filter((p) => !POSTE.test(p));
        zone.replaceChildren(!l.length ? h('p', { class: 'aide' }, enLigne('sknia') ? 'Le bouton de création apparaîtra ici quand le code du poste sera saisi.' : 'La commande à copier apparaîtra ici.') : faux.length ? h('p', { class: 'alerte' }, 'Code incomplet : il compte quatre groupes de quatre caractères.') : l.includes('1A2B-3C4D-5E6F-7A8B') ? h('p', { class: 'alerte' }, 'Ce code est un exemple. Copiez celui de l’encadré « Licence » du logiciel.')
          : enLigne('sknia') ? (l.length === qte ? blocLicence(c, 'sknia', l) : h('p', { class: 'alerte' }, `Il faut ${qte} code(s) de poste : ${l.length} saisi(s).`))
          : h('div', {}, l.length !== qte ? h('p', { class: 'alerte' }, `Attention : ${qte} licence(s) commandée(s), ${l.length} code(s) de poste.`) : null, copiable(`cd "$env:USERPROFILE\\dev\\SknIADetector"; node outils/licence.js emettre ${DOSSIER} --client '${sur(c.org || c.nom)}' ${l.map((p) => '--poste ' + p).join(' ')} --ref ${c.ref}`)));
      };
      if (c) preparer();
      const fin = ['Le client ouvre l’encadré ', gras('Licence'), ' en haut de la page du logiciel, clique sur ', gras('Activer une licence'), ', colle la clé, puis clique sur ', gras('Activer'), '. La licence dure un an.'];
      if (enLigne('sknia')) return [
        ['Il faut le code affiché dans l’encadré « Licence » du logiciel, sur l’ordinateur du client. S’il manque, demandez-le-lui.', c && !emise(c, 'sknia') ? h('label', {}, 'Code du poste', h('small', {}, qte > 1 ? ` — ${qte} codes, séparés par un espace` : ''), saisie) : null],
        ['Cliquez sur ', gras(c && emise(c, 'sknia') ? 'Revoir la clé' : 'Créer la licence'), c && emise(c, 'sknia') ? '.' : ', puis vérifiez le résumé et confirmez.', c ? (emise(c, 'sknia') ? blocLicence(c, 'sknia') : zone) : null],
        ['Envoyez au client le message préparé.'], fin,
      ];
      return [
        ['Il faut le code affiché dans l’encadré « Licence » du logiciel, sur l’ordinateur du client. S’il manque, demandez-le-lui.', c ? h('label', {}, 'Code du poste', h('small', {}, qte > 1 ? ` — ${qte} codes, séparés par un espace` : ''), saisie) : null],
        ouvrir(),
        [c ? 'Copiez cette commande, collez-la dans PowerShell, puis appuyez sur Entrée.' : 'Dans la commande du client, copiez la ligne préparée, collez-la dans PowerShell, puis appuyez sur Entrée.', c ? zone : null],
        envoiCle(c),
        fin,
      ]; }, aide: 'PowerShell répond « une licence porte déjà la référence » : la clé existe. Ouvrez le fichier du même nom dans le dossier SknEDUpdf-licences, avec le Bloc-notes. La clé ne marche que sur l’ordinateur dont vous avez saisi le code.' },
    vacations: { nom: 'Calculateur des vacations', etapes: (c, qte) => [
      ['Ouvrez ', lien('https://vacations.zintaservices.com/plateforme/', 'la page des licences du Calculateur'), ' et connectez-vous.'],
      ['Si l’école figure dans « Commandes en attente de paiement », cliquez sur ', gras('Paiement reçu'), ' et passez à l’étape 5.'],
      ['Sinon, dans « Délivrer une licence à la main », choisissez ', gras('Annuelle'), ', 1 an, puis saisissez le titulaire', c ? [' : ', gras([c.org || c.nom, c.ville].filter(Boolean).join(', '))] : ' (établissement et ville)', c && c.tel ? [' et le téléphone : ', gras(c.tel)] : ' et le téléphone', '.', qte > 1 ? ` Recommencez pour chaque établissement : ${qte} licences commandées.` : ''],
      ['École nouvelle : laissez « Joindre un code d’installation » coché. École déjà installée : cliquez d’abord sur « Licence pour cet établissement » dans le tableau, puis vérifiez le titulaire. Cliquez sur ', gras('Délivrer'), '.'],
      ['Cliquez sur ', gras('Envoyer à l’acheteur sur WhatsApp'), ' : la clé et le code partent dans le message.'],
      ['Le client ouvre ', gras('Paramètres › Licence'), ', choisit « Saisir une clé de licence » et colle la clé.'],
    ], aide: 'La clé reste disponible dans le tableau « Licences » de la même page, si le client la perd.' },
    suivi: { nom: 'Suivi financier', etapes: (c) => [
      ['Ce logiciel n’a pas de clé : vous envoyez un fichier. Sur votre PC, ouvrez le dossier ', gras('D:\\Suivi-financier'), '.'],
      ['Envoyez seulement le fichier ', gras('index.html'), ', comme document WhatsApp ou pièce jointe. N’envoyez jamais les fichiers .json et .csv : ce sont les données d’une école.'],
      ['Envoyez ensuite les consignes.', c ? h('div', { class: 'act' }, lienWa(c, `Bonjour, merci pour votre paiement (commande ${c.ref}). Je vous envoie le Suivi financier : enregistrez le fichier index.html sur l’ordinateur de gestion, puis ouvrez-le avec Chrome ou Edge. Cliquez sur « Nom de l’établissement » pour saisir le vôtre. Pensez à télécharger régulièrement une sauvegarde.`, 'Envoyer les consignes sur WhatsApp')) : null],
      ['Le client enregistre le fichier, l’ouvre avec Chrome ou Edge, puis saisit le nom de son établissement.'],
    ], aide: 'Les données restent dans le navigateur du client : rappelez-lui de garder ses sauvegardes.' },
    sge: { nom: 'SGE', etapes: (c) => [
      ['Appelez l’établissement pour fixer la date de mise en service et de formation.'],
      ['Installez le logiciel sur son serveur, puis créez le compte de la direction.'],
      ['Remettez les accès à la direction, en main propre ou par téléphone. Ne les notez pas ici.'],
      ['Vérifiez avec elle une inscription et un encaissement d’essai', c ? '. Notez la date de fin de l’abonnement dans « Paiement et note ».' : ', puis notez la date de fin de l’abonnement.'],
    ] },
    autre: { nom: 'Autres articles', etapes: () => [
      ['Confirmez au client le prix, la disponibilité et le lieu de remise.'], ['Préparez les articles et vérifiez les quantités.'], ['Remettez-les au client et demandez-lui de confirmer la réception.'],
    ] },
  };
  /** Quel guide pour cet article ? Les commandes ajoutées à la main sont reconnues à leur nom. */
  const guideDe = (a) => ({ 'logiciel:sknia-detector': 'sknia', 'logiciel:calculateur-vacations': 'vacations', 'logiciel:suivi-financier': 'suivi', 'logiciel:sge': 'sge' })[a.id] || (a.id.startsWith('offre:') ? 'sknedu'
    : a.id !== 'libre' ? 'autre' : /sknedu/i.test(a.nom) ? 'sknedu' : /sknia/i.test(a.nom) ? 'sknia' : /vacation/i.test(a.nom) ? 'vacations' : /suivi financier/i.test(a.nom) ? 'suivi' : /\bsge\b/i.test(a.nom) ? 'sge' : 'autre');
  const etapes = (k, c, qte = 1) => { const g = LOGICIELS[k]; return [h('ol', { class: 'etapes' }, g.etapes(c, qte).map((e) => h('li', {}, e))), g.aide && !enLigne(k) ? h('p', { class: 'aide' }, g.aide) : null]; };
  /** Étapes de livraison d'une commande payée, logiciel par logiciel. */
  function livraison(c) {
    const l = new Map(); for (const a of c.articles) { const k = guideDe(a); l.set(k, (l.get(k) || 0) + a.qte); }
    return h('details', { class: 'guide', open: c.statut === 'payee' }, h('summary', {}, c.statut === 'payee' ? 'Livrer cette commande, étape par étape' : 'Revoir les étapes de livraison'),
      [...l].map(([k, n]) => [h('h4', {}, LOGICIELS[k].nom), etapes(k, c, n)]), c.statut === 'payee' ? h('p', {}, 'Quand le client confirme que tout marche, cliquez sur ', gras('Marquer livrée'), '.') : null);
  }
  const aideGenerale = () => h('details', { class: 'bloc guide' }, h('summary', {}, 'Guide : vérifier, livrer, terminer une commande'),
    h('ol', { class: 'etapes' }, h('li', {}, gras('Vérifier le paiement. '), 'Ouvrez Wave ou MTN MoMo et cherchez l’argent reçu. Une capture envoyée par le client ne suffit pas.'), h('li', {}, gras('Marquer payée. '), 'Dans la commande, saisissez le montant reçu et le numéro de transaction, puis cliquez sur « Marquer payée ».'),
      h('li', {}, gras('Livrer. '), 'Les étapes du logiciel acheté s’affichent alors dans la commande, avec la ligne à copier. Vous pouvez aussi les lire ci-dessous.'), h('li', {}, gras('Marquer livrée. '), 'Seulement quand le client confirme que sa clé ou son logiciel marche.')),
    Object.entries(LOGICIELS).map(([k, g]) => h('details', {}, h('summary', {}, g.nom), etapes(k, null))));
  function commande(c) {
    const f = h('form', { class: 'champs', onsubmit: (x) => x.preventDefault() }, champ('Montant reçu (FCFA)', 'montant', c.montant, { type: 'number', min: 0, step: 1, inputmode: 'numeric' }, 'à vérifier dans Wave ou MTN'), champ('Moyen de paiement', 'moyen', c.moyen, { max: 40, ex: 'Wave, MTN MoMo, espèces' }), champ('Numéro de transaction', 'transaction_ref', c.transaction_ref, { max: 80 }), champ('Note privée', 'note', c.note, { max: 1000 }));
    const maj = (statut, m) => {
      const b = Object.fromEntries(new FormData(f)), recu = Number(b.montant);
      if (statut === 'payee' && c.statut === 'recue' && b.montant !== '' && recu < c.total && !confirm(`Montant reçu : ${fcfa(recu)}. Total de la commande : ${fcfa(c.total)}. Marquer quand même comme payée ?`)) return;
      agir(() => api('PUT', 'commandes/' + c.ref, { ...b, statut, version: c.version }), m);
    };
    const info = (t, v) => (v ? h('p', { class: 'meta pre' }, h('b', {}, t + ' : '), v) : null);
    return h('li', {}, h('div', {}, h('h3', {}, [c.nom, c.org].filter(Boolean).join(' — ') || c.email), h('p', { class: 'meta' }, h('span', { class: 'etat ' + c.statut }, SUIVI[c.statut]), ` ${c.ref}, ${jour(c.cree_le)}${c.canal ? ', ' + CANAL[c.canal] : c.origine === 'admin' ? ', ajoutée par vous' : ''}`)),
      h('ul', { class: 'lignes' }, c.articles.map((a) => h('li', {}, `${a.qte} × ${a.nom} : ${a.prix ? fcfa(a.prix * a.qte) : 'sur devis'}`, a.vu !== undefined ? h('b', { class: 'alerte' }, ` Prix affiché au client : ${a.vu ? fcfa(a.vu) : 'sur devis'}`) : null))),
      h('p', {}, h('b', {}, 'Total : ' + totalDe(c)), c.montant === null ? null : h('span', { class: c.montant < c.total ? 'alerte' : null }, ` — reçu : ${fcfa(c.montant)}${c.montant < c.total ? `, il manque ${fcfa(c.total - c.montant)}` : ''}`)),
      h('div', {}, info('Téléphone', c.tel), info('E-mail', c.email), info('Ville', c.ville), info('Réception', c.reception), info('Remarque', c.remarque), info('Code du poste', c.postes.join(', ')), info('Paiement annoncé par le client, à vérifier', c.declare), info('Payée le', c.payee_le && jour(c.payee_le)), info('Livrée le', c.livree_le && jour(c.livree_le))),
      stockCommande(c), ['payee', 'livree'].includes(c.statut) ? livraison(c) : null, c.statut === 'recue' && c.articles.some((a) => enLigne(guideDe(a))) ? h('p', { class: 'aide' }, 'Licence : le bouton ', gras('Créer la licence'), ' apparaîtra ici après ', gras('Marquer payée'), '.') : null, c.statut === 'annulee' ? null : h('details', { open: c.statut === 'recue' }, h('summary', {}, 'Paiement et note'), f),
      h('div', { class: 'act' }, lienWa(c), c.email ? h('a', { class: 'b s', href: `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent('Votre commande ' + c.ref)}` }, 'Écrire par e-mail') : null,
        c.statut === 'annulee' ? [bouton('Rétablir', () => maj('recue', 'Commande rétablie.'), 's'), bouton('Supprimer', () => { if (confirm('Supprimer définitivement cette commande ? Cette action ne peut pas être annulée.')) agir(() => api('DELETE', 'commandes/' + c.ref), 'Commande supprimée.'); }, 's d')]
          : [bouton('Enregistrer', () => maj(c.statut, 'Commande enregistrée.'), 's'), c.statut === 'recue' ? bouton('Annuler la commande', () => maj('annulee', 'Commande annulée.'), 's') : bouton(c.statut === 'payee' ? 'Remettre en « reçue »' : 'Remettre en « payée »', () => maj(c.statut === 'payee' ? 'recue' : 'payee', 'État modifié.'), 's'),
            c.statut === 'recue' ? bouton('Marquer payée', () => maj('payee', 'Commande payée. Il reste à la livrer.'), 's p') : c.statut === 'payee' ? bouton('Marquer livrée', () => maj('livree', 'Commande livrée.'), 's p') : null]));
  }
  function nouvelleCommande() {
    const f = h('form', { class: 'champs', onsubmit: (x) => x.preventDefault() }, h('p', { class: 'large aide' }, 'Pour une demande SknEDU-studio reçue sur WhatsApp, collez le message : le reste est rempli tout seul. Sinon, remplissez les champs.'),
      champ('Message contenant le code « SKNC. »', 'code', '', { zone: true, max: 5000, large: true }), champ('Nom du client', 'nom', '', { max: 100 }), champ('Établissement', 'org', '', { max: 120 }), champ('Téléphone', 'tel', '', { max: 30, type: 'tel' }), champ('E-mail', 'email', '', { max: 254, type: 'email' }),
      champ('Article', 'article', '', { max: 200, large: true }), champ('Prix unitaire (FCFA)', 'prix', '', { type: 'number', min: 0, step: 1 }, 'vide : sur devis'), champ('Quantité', 'qte', 1, { type: 'number', min: 1, step: 1 }));
    fenetre('Ajouter une commande', f, (err) => bouton('Ajouter', async () => { try { await api('POST', 'commandes', Object.fromEntries(new FormData(f))); modifie = false; dlg.close(); await recharger(); dire('Commande ajoutée.'); } catch (e) { err.textContent = e.message; } }, 'p'));
  }
  function vueCommandes() {
    const liste = h('div'), nb = (s) => E.commandes.filter((c) => c.statut === s).length;
    const dessiner = () => {
      const q = filtre.q.trim().toLowerCase(), l = E.commandes.filter((c) => (filtre.statut ? c.statut === filtre.statut : q || ['recue', 'payee'].includes(c.statut)) && (!q || [c.ref, c.nom, c.org, c.tel, c.email, c.transaction_ref, ...c.articles.map((a) => a.nom)].join(' ').toLowerCase().includes(q)));
      liste.replaceChildren(l.length ? h('ul', { class: 'liste txt' }, l.map(commande)) : h('p', { class: 'vide' }, E.commandes.length ? 'Aucune commande ici.' : 'Aucune commande pour l’instant.'));
    };
    dessiner();
    return [h('div', { class: 'tete' }, h('h1', {}, 'Commandes'), bouton('Ajouter une commande', nouvelleCommande)), h('p', { class: 'aide' }, `${nb('recue')} à vérifier, ${nb('payee')} à livrer. Une commande enregistrée ne prouve ni l’envoi du message, ni le paiement : vérifiez toujours l’argent reçu.`), E.coffre ? null : h('p', { class: 'alerte' }, 'La création des licences en ligne ne répond pas. Rechargez la page ; si ce message reste, créez la clé sur votre PC.'), aideGenerale(),
      h('div', { class: 'barre' }, h('input', { type: 'search', placeholder: 'Nom, téléphone, référence…', 'aria-label': 'Rechercher une commande', value: filtre.q, oninput: (e) => { filtre.q = e.target.value; dessiner(); } }),
        h('select', { 'aria-label': 'État des commandes', onchange: (e) => { filtre.statut = e.target.value; dessiner(); } }, h('option', { value: '' }, 'À traiter'), Object.entries(SUIVI).map(([k, v]) => h('option', { value: k, selected: filtre.statut === k }, v)))), liste];
  }
  // ---------------------------------------------------------------- stocks
  const RAYONS = { fournitures: 'Fournitures', bio: 'Produits bio', informatique: 'Informatique' }, RAYON_SECTION = { fournitures: 'education', bio: 'sante', informatique: 'electronique' };
  const MVT = { entree: 'Entrée', vente: 'Vente', perte: 'Perte', retour: 'Retour client', inventaire: 'Comptage', annulation: 'Livraison annulée' };
  const nb = (n) => Number(n).toLocaleString('fr-FR'), actifs = () => E.stocks.articles.filter((a) => a.actif), article = (id) => E.stocks.articles.find((a) => a.id === id);
  const aujourdhui = () => new Date().toISOString().slice(0, 10), jourCourt = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { dateStyle: 'medium', timeZone: 'UTC' });
  /** Vitesse de comptage : les produits qui se vendent le plus sont vérifiés tous les 30 jours, les autres tous les 90. */
  const aCompter = () => actifs().filter((a) => a.stock > 0 && Date.now() - (a.compte_le || a.cree_le) > (a.classe === 'A' ? 30 : 90) * 864e5).sort((x, y) => x.classe.localeCompare(y.classe) || y.valeur - x.valeur);
  const ficheSite = (a) => a.element_id && E.elements.find((e) => e.id === a.element_id);
  const ETAT_STOCK = { commander: ['À commander', (a) => a.commander > 0], rupture: ['En rupture', (a) => a.dispo <= 0], perime: ['Périmé ou bientôt', (a) => a.perimes > 0 || a.bientot > 0], dormant: ['Ne se vend plus', (a) => a.dormant], archive: ['Archivés', (a) => !a.actif] };

  /** Fenêtre à un seul formulaire, enregistré par une requête. */
  function saisir(titre, champs, bouton_, envoyer_, message) {
    const f = h('form', { class: 'champs', onsubmit: (x) => { x.preventDefault(); dlg.querySelector('.f-pied .p').click(); } }, champs);
    fenetre(titre, f, (err) => bouton(bouton_, async (ev) => {
      err.textContent = ''; if (!f.reportValidity()) return; const b = ev.currentTarget; b.disabled = true;
      try { await envoyer_(Object.fromEntries(new FormData(f))); modifie = false; dlg.close(); await recharger(); dire(message); } catch (e) { err.textContent = e.message; } finally { b.disabled = false; }
    }, 'p'));
    const p = f.querySelector('input:not([type=hidden]), select'); if (p) p.focus();
  }
  const choixDe = (l, nom, o, v, a = {}) => h('label', { class: a.large ? 'large' : null }, l, a.aide ? h('small', {}, ' — ' + a.aide) : null, h('select', { name: nom }, o.map(([k, t]) => h('option', { value: k, selected: k === v }, t))));
  const nombre = (min = 0) => ({ type: 'number', min, step: 1, inputmode: 'numeric' });
  function editerArticle(a, rayon) {
    const neuf = !a; a = a || { rayon: rayon || 'fournitures', seuil: 5, delai: 7 };
    const pris = new Set(E.stocks.articles.filter((x) => x.id !== a.id).map((x) => x.element_id)), fiches = E.elements.filter((e) => e.type === 'produit' && e.statut !== 'archive' && !pris.has(e.id));
    const noms = (c) => [...new Set(E.stocks.articles.map((x) => x[c]).filter(Boolean))].map((x) => h('option', { value: x }));
    saisir(neuf ? 'Nouveau produit' : 'Modifier : ' + a.nom, [a.exemple ? h('p', { class: 'large aide' }, 'Cet exemple deviendra un vrai produit. Faites ensuite un comptage pour corriger la quantité.') : null,
      champ('Nom du produit', 'nom', a.nom, { max: 120, requis: true, large: true }), choixDe('Rayon', 'rayon', Object.entries(RAYONS), a.rayon), champ('Famille', 'famille', a.famille, { max: 40, list: 's-familles' }), h('datalist', { id: 's-familles' }, [...new Set(Object.values(FAMILLES).flat())].map((x) => h('option', { value: x }))),
      champ('Prix de vente (FCFA)', 'prix', a.prix, nombre()), champ('Unité', 'unite', a.unite, { max: 40, ex: 'l’unité, la boîte de 50' }),
      neuf ? [champ('Quantité en stock', 'qte', '', nombre(), 'maintenant'), champ('Prix d’achat unitaire (FCFA)', 'cout', '', nombre()), champ('Date de péremption', 'peremption', '', { type: 'date' }, 'produits bio'), champ('Numéro de lot', 'numero', '', { max: 40 }, 'facultatif')] : null,
      champ('Stock de sécurité', 'seuil', a.seuil, nombre(), 'quantité à toujours garder'), champ('Délai du fournisseur', 'delai', a.delai, nombre(), 'en jours'),
      champ('Fournisseur', 'fournisseur', a.fournisseur, { max: 100, list: 's-fournisseurs' }), h('datalist', { id: 's-fournisseurs' }, noms('fournisseur')), champ('WhatsApp du fournisseur', 'fournisseur_tel', a.fournisseur_tel, { max: 30, type: 'tel', ex: '+225…' }),
      champ('Emplacement', 'emplacement', a.emplacement, { max: 60, ex: 'Étagère A1' }), champ('Code-barres du fabricant', 'code_barres', a.code_barres, { max: 40 }, 'facultatif'),
      choixDe('Fiche sur le site', 'element_id', [['', 'Aucune'], ...fiches.map((e) => [e.id, e.titre_fr])], a.element_id || '', { large: true, aide: 'reliée, elle passe seule en « indisponible » quand le stock est vide' })],
    neuf ? 'Ajouter' : 'Enregistrer', (v) => (neuf ? api('POST', 'stocks', v) : api('PUT', 'stocks/' + a.id, { ...v, version: a.version })), neuf ? 'Produit ajouté.' : 'Produit enregistré.');
  }
  function mouvement(a, type, defaut = {}) {
    const lots = E.stocks.lots.filter((l) => l.article === a.id), nomLot = (l) => [l.numero || 'Lot du ' + jourCourt(new Date(l.recu_le).toISOString().slice(0, 10)), l.peremption && 'périme le ' + jourCourt(l.peremption), nb(l.restant) + ' restant(s)'].filter(Boolean).join(', ');
    const qte = (l, aide, min = 1) => champ(l, 'qte', defaut.qte ?? '', { ...nombre(min), requis: true }, aide), motif = (l, requis, ex) => champ(l, 'motif', defaut.motif || '', { max: 200, large: true, requis, ex });
    const C = {
      entree: ['Entrée : ', () => [qte('Quantité reçue'), champ('Prix d’achat unitaire (FCFA)', 'cout', a.cout, nombre()), champ('Date de péremption', 'peremption', '', { type: 'date', requis: a.rayon === 'bio' }, a.rayon === 'bio' ? 'écrite sur le produit' : 'facultatif'), champ('Numéro de lot', 'numero', '', { max: 40 }, 'facultatif'), motif('Facture ou fournisseur', false, a.fournisseur)], 'Entrée enregistrée.'],
      vente: ['Vente directe : ', () => [h('p', { class: 'large aide' }, 'Pour une vente hors du site. Les commandes du site sortent seules quand vous les marquez livrées.'), qte('Quantité vendue', nb(Math.max(0, a.dispo)) + ' disponible(s)'), motif('Client ou note', false)], 'Vente enregistrée.'],
      perte: ['Perte : ', () => [qte('Quantité perdue'), choixDe('Lot', 'lot', [['', 'Le plus ancien'], ...lots.map((l) => [l.id, nomLot(l)])], defaut.lot || '', { large: true }), motif('Raison', true, 'casse, vol, périmé…')], 'Perte enregistrée.'],
      retour: ['Retour client : ', () => [h('p', { class: 'large aide' }, 'Seulement si le produit est intact et peut être revendu.'), qte('Quantité rendue'), motif('Client et raison', false)], 'Retour enregistré.'],
      inventaire: ['Comptage : ', () => [h('p', { class: 'large aide' }, `Comptez ce qui est réellement sur l’étagère${a.emplacement ? ' (' + a.emplacement + ')' : ''}, produits réservés et périmés compris. Quantité attendue : ${nb(a.stock)}.`), qte('Quantité comptée', '', 0), motif('Raison de l’écart', false, 'obligatoire si le compte est différent')], 'Comptage enregistré.'],
    }[type];
    saisir(C[0] + a.nom, C[1](), 'Enregistrer', (v) => api('POST', `stocks/${a.id}/mouvement`, { ...v, type }), C[2]);
  }
  const tableau = (tetes, lignes) => h('div', { class: 'defile' }, h('table', {}, h('thead', {}, h('tr', {}, tetes.map((x) => h('th', { scope: 'col' }, x)))), h('tbody', {}, lignes.map((l) => h('tr', {}, l.map((x) => h('td', {}, x)))))));
  const lignesMvt = (l, avecNom) => l.map((m) => [jour(m.le), ...(avecNom ? [(article(m.article) || {}).nom || ''] : []), MVT[m.type], (m.qte > 0 ? '+' : '') + nb(m.qte), [m.ref, m.motif].filter(Boolean).join(', '), m.qui]);
  function historique(a) {
    const l = E.stocks.mouvements.filter((m) => m.article === a.id), lots = E.stocks.lots.filter((x) => x.article === a.id);
    fenetre('Historique : ' + a.nom, [h('h3', {}, 'Lots en stock'), lots.length ? tableau(['Lot', 'Reste', 'Péremption', 'Prix d’achat'], lots.map((x) => [x.numero || '—', nb(x.restant), x.peremption ? h('span', { class: x.peremption < aujourdhui() ? 'alerte' : null }, jourCourt(x.peremption)) : '—', x.cout === null ? '—' : fcfa(x.cout)])) : h('p', { class: 'aide' }, 'Aucun lot en stock.'),
      h('h3', { class: 'suite' }, 'Mouvements'), tableau(['Quand', 'Type', 'Quantité', 'Détail', 'Par'], lignesMvt(l))], () => null);
  }

  /** Étiquette Code 39 : lisible par toutes les douchettes et par l'appareil photo du téléphone. */
  const BARRES39 = ['nnwwn', 'wnnnw', 'nwnnw', 'wwnnn', 'nnwnw', 'wnwnn', 'nwwnn', 'nnnww', 'wnnwn', 'nwnwn'], RANGS39 = [['1234567890', 1], ['ABCDEFGHIJ', 2], ['KLMNOPQRST', 3], ['UVWXYZ-. *', 0]];
  function motif39(c) { for (const [r, esp] of RANGS39) { const i = r.indexOf(c); if (i >= 0) { const b = BARRES39[(i + 1) % 10]; return [0, 1, 2, 3, 4].map((k) => b[k] + (k < 4 ? (k === esp ? 'w' : 'n') : '')).join(''); } } throw new Error('Caractère impossible dans un code-barres : ' + c); }
  function codeBarres(t) {
    const S = 'http://www.w3.org/2000/svg', g = document.createElementNS(S, 'svg'); let x = 10;
    for (const c of `*${t}*`) { [...motif39(c)].forEach((m, i) => { const l = m === 'w' ? 3 : 1; if (i % 2 === 0) { const r = document.createElementNS(S, 'rect'); r.setAttribute('x', x); r.setAttribute('width', l); r.setAttribute('height', 40); g.append(r); } x += l; }); x += 1; }
    g.setAttribute('viewBox', `0 0 ${x + 9} 40`); g.setAttribute('preserveAspectRatio', 'none'); g.setAttribute('role', 'img'); g.setAttribute('aria-label', t); return g;
  }
  function etiquettes(l) {
    const f = h('form', { class: 'champs', onsubmit: (x) => x.preventDefault() }, champ('Étiquettes par produit', 'n', 1, { ...nombre(1), requis: true, large: true }, `${l.length} produit(s)`));
    fenetre('Imprimer des étiquettes', f, () => bouton('Imprimer', () => {
      const n = Math.min(100, Math.max(1, Number(new FormData(f).get('n')) || 1)); let z = $('#etiquettes'); if (!z) { z = h('div', { id: 'etiquettes' }); document.body.append(z); }
      z.replaceChildren(...l.flatMap((a) => Array.from({ length: n }, () => h('div', { class: 'etiq' }, h('b', {}, a.nom), codeBarres(a.code), h('span', {}, a.code), a.prix ? h('strong', {}, fcfa(a.prix)) : null)))); modifie = false; dlg.close(); window.print();
    }, 'p'));
  }
  /** Lecture d'un code-barres avec l'appareil photo (Chrome sur Android) ; une douchette USB écrit directement dans la recherche. */
  async function scanner(trouve) {
    let flux; try { flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch { return dire('Appareil photo refusé ou absent. Tapez le code dans la recherche.'); }
    const v = h('video', { class: 'camera', playsinline: true, 'aria-label': 'Image de l’appareil photo' }); v.muted = true; v.srcObject = flux; const lecteur = new window.BarcodeDetector();
    fenetre('Scanner un produit', [h('p', { class: 'aide' }, 'Placez le code-barres au milieu de l’image.'), v], () => null); await v.play().catch(() => {});
    const fin = () => flux.getTracks().forEach((t) => t.stop()); dlg.addEventListener('close', fin, { once: true });
    while (dlg.open && v.isConnected) { let c = []; try { c = await lecteur.detect(v); } catch { /* image pas encore prête */ } if (c.length) { dlg.close(); return trouve(c[0].rawValue); } await new Promise((r) => setTimeout(r, 250)); }
    fin();
  }
  function exporter(nom, tetes, lignes) {
    // une cellule qui commence par = + - @ serait exécutée comme une formule par Excel
    const c = (x) => { let s = String(x ?? ''); if (typeof x !== 'number' && /^[=+\-@\t]/.test(s)) s = "'" + s; return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const u = URL.createObjectURL(new Blob(['\ufeff' + [tetes, ...lignes].map((l) => l.map(c).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); const l = h('a', { href: u, download: `${nom}-${aujourdhui()}.csv` }); document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000);
  }

  function carteStock(a) {
    const e = ficheSite(a), px = e && (e.prix_promo ?? e.prix), suite = a.jours === null ? 'pas de vente récente' : a.dispo <= 0 ? 'rupture' : `rupture dans environ ${nb(a.jours)} jour(s)`;
    return h('li', { class: a.commander ? 'urgent' : null }, h('div', {}, h('h3', {}, a.nom, a.exemple ? h('span', { class: 'etat brouillon' }, 'Exemple') : null), h('p', { class: 'meta' }, [a.code, RAYONS[a.rayon], a.famille, a.emplacement, a.prix ? fcfa(a.prix) : 'sans prix', 'classe ' + a.classe].filter(Boolean).join(', '))),
      h('dl', { class: 'chiffres' }, [['Disponible', nb(a.dispo), a.dispo <= 0], ['En stock', nb(a.stock)], ['Réservé', nb(a.reserve)], ['Vendu en 30 jours', nb(a.v30)]].map(([t, v, r]) => h('div', {}, h('dt', {}, t), h('dd', { class: r ? 'alerte' : null }, v)))),
      h('p', { class: 'meta' }, suite.charAt(0).toUpperCase() + suite.slice(1) + '.', a.commander ? h('b', { class: 'alerte' }, ` À commander : ${nb(a.commander)}.`) : null, a.perimes ? h('b', { class: 'alerte' }, ` ${nb(a.perimes)} périmé(s).`) : null, a.bientot ? h('b', {}, ` ${nb(a.bientot)} à écouler avant 90 jours.`) : null, a.prix && a.cout ? ` Marge : ${fcfa(a.prix - a.cout)} par unité.` : ''),
      e && px !== a.prix ? h('p', { class: 'alerte' }, `Prix différent sur le site : ${px ? fcfa(px) : 'sur devis'}.`) : null,
      h('div', { class: 'act' }, a.actif ? [bouton('Entrée', () => mouvement(a, 'entree'), 's p'), bouton('Vente', () => mouvement(a, 'vente'), 's'), bouton('Compter', () => mouvement(a, 'inventaire'), 's'), bouton('Perte', () => mouvement(a, 'perte'), 's'), bouton('Retour', () => mouvement(a, 'retour'), 's')] : null, bouton('Historique', () => historique(a), 's'), a.actif ? [bouton('Modifier', () => editerArticle(a), 's'), bouton('Étiquettes', () => etiquettes([a]), 's'),
        e ? null : a.exemple ? null : bouton('Mettre en vente sur le site', () => agir(() => api('POST', `stocks/${a.id}/vitrine`, {}), `Fiche préparée en brouillon dans ${NOMS[RAYON_SECTION[a.rayon]]} : ajoutez une photo, puis publiez.`), 's'), a.stock ? null : bouton('Archiver', () => agir(() => api('POST', `stocks/${a.id}/actif`, { actif: false }), 'Produit archivé.'), 's')] : bouton('Restaurer', () => agir(() => api('POST', `stocks/${a.id}/actif`, { actif: true }), 'Produit restauré.'), 's')));
  }
  /** Ce qu'il y a à faire, calculé à chaque ouverture. */
  function aFaire() {
    const l = actifs(), blocs = [], cmd = l.filter((a) => a.commander), par = new Map(); for (const a of cmd) par.set(a.fournisseur || 'Fournisseur à préciser', [...(par.get(a.fournisseur || 'Fournisseur à préciser') || []), a]);
    if (cmd.length) blocs.push(h('details', { open: true }, h('summary', {}, `Commander ${cmd.length} produit(s)`), [...par].map(([f, p]) => {
      const texte = `Bonjour, je souhaite commander :\n${p.map((a) => `- ${a.commander} × ${a.nom}${a.unite ? ` (${a.unite})` : ''}`).join('\n')}\nMerci de confirmer le prix, la disponibilité et le délai de livraison.\nZintaServices`, tel = (p.find((a) => a.fournisseur_tel) || {}).fournisseur_tel, n = (tel || '').replace(/\D/g, ''), cout = p.reduce((s, a) => s + a.commander * (a.cout || 0), 0);
      return h('div', { class: 'bon' }, h('h4', {}, f), h('ul', {}, p.map((a) => h('li', {}, `${nb(a.commander)} × ${a.nom}`))), cout ? h('p', { class: 'aide' }, `Environ ${fcfa(cout)} aux derniers prix d’achat.`) : null, h('div', { class: 'act' }, bouton('Copier le bon de commande', () => navigator.clipboard.writeText(texte).then(() => dire('Bon de commande copié.'), () => dire('Copie refusée par le navigateur.')), 's'), n.length >= 8 ? h('a', { class: 'b s', target: '_blank', rel: 'noopener', href: `https://wa.me/${n.length === 10 ? '225' + n : n}?text=${encodeURIComponent(texte)}` }, 'Envoyer sur WhatsApp') : null));
    })));
    const per = E.stocks.lots.filter((x) => x.peremption && x.peremption < aujourdhui() && article(x.article)); if (per.length) blocs.push(h('details', { open: true }, h('summary', {}, `Retirer ${per.length} lot(s) périmé(s)`), h('ul', { class: 'taches' }, per.map((x) => h('li', {}, `${article(x.article).nom} : ${nb(x.restant)}, périmé le ${jourCourt(x.peremption)}`, bouton('Retirer', () => mouvement(article(x.article), 'perte', { qte: x.restant, lot: x.id, motif: 'Périmé' }), 's'))))));
    const bien = l.filter((a) => a.bientot); if (bien.length) blocs.push(h('details', {}, h('summary', {}, `Écouler ${bien.length} produit(s) avant péremption`), h('ul', { class: 'taches' }, bien.map((a) => h('li', {}, `${a.nom} : ${nb(a.bientot)} à vendre avant 90 jours. Une promotion peut aider.`)))));
    const cpt = aCompter(); if (cpt.length) blocs.push(h('details', {}, h('summary', {}, `Compter ${Math.min(5, cpt.length)} produit(s) aujourd’hui`), h('ul', { class: 'taches' }, cpt.slice(0, 5).map((a) => h('li', {}, `${a.nom}${a.emplacement ? ', ' + a.emplacement : ''}`, bouton('Compter', () => mouvement(a, 'inventaire'), 's'))))));
    const dor = l.filter((a) => a.dormant); if (dor.length) blocs.push(h('details', {}, h('summary', {}, `${dor.length} produit(s) sans vente depuis 90 jours`), h('ul', { class: 'taches' }, dor.map((a) => h('li', {}, `${a.nom} : ${nb(a.stock)} en stock${a.valeur ? ', ' + fcfa(a.valeur) + ' immobilisés' : ''}`)))));
    return h('section', { class: 'bloc' }, h('h2', {}, 'À faire'), blocs.length ? blocs : h('p', { class: 'aide' }, 'Rien d’urgent : aucun produit à commander, à retirer ou à compter.'));
  }
  function vueStocks() {
    const l = actifs(), ex = l.filter((a) => a.exemple).length, vide = !E.stocks.articles.length;
    const exemples = () => agir(() => api('POST', 'stocks/exemples', {}), '12 exemples ajoutés. Modifiez-les ou retirez-les quand vous voulez.');
    const tete = h('div', { class: 'tete' }, h('h1', {}, 'Stocks'), h('div', { class: 'act' }, bouton('Nouveau produit', () => editerArticle(null, filtre.type), 'p')));
    if (vide) return [tete, h('div', { class: 'bloc vide' }, h('p', {}, 'Aucun produit pour l’instant. Ajoutez le premier, ou essayez avec 12 produits fictifs que vous pourrez modifier ou retirer.'), bouton('Charger les exemples', exemples))];
    const liste = h('div'), visibles = () => { const q = filtre.q.trim().toLowerCase(), t = ETAT_STOCK[filtre.statut]; return E.stocks.articles.filter((a) => (filtre.statut === 'archive' ? !a.actif : a.actif) && (!t || t[1](a)) && (!filtre.type || a.rayon === filtre.type) && (!q || [a.nom, a.code, a.code_barres, a.famille, a.fournisseur, a.emplacement].join(' ').toLowerCase().includes(q))); };
    const dessiner = () => { const v = visibles(); liste.replaceChildren(v.length ? h('ul', { class: 'liste txt' }, v.map(carteStock)) : h('p', { class: 'vide' }, 'Aucun produit ne correspond.')); };
    const chercher = h('input', { type: 'search', placeholder: 'Nom, code ou code-barres', 'aria-label': 'Rechercher un produit du stock', value: filtre.q, oninput: (e) => { filtre.q = e.target.value; dessiner(); }, onkeydown: (e) => { if (e.key !== 'Enter') return; const v = visibles(); if (v.length === 1) mouvement(v[0], 'vente'); else dire(v.length ? 'Plusieurs produits correspondent.' : 'Code inconnu.'); } });
    const choix = (nom, o, tous) => h('select', { 'aria-label': tous, onchange: (e) => { filtre[nom] = e.target.value; dessiner(); } }, h('option', { value: '' }, tous), Object.entries(o).map(([k, v]) => h('option', { value: k, selected: filtre[nom] === k }, [].concat(v)[0])));
    const lu = (c) => { filtre.q = c; chercher.value = c; dessiner(); const v = visibles(); if (v.length !== 1) dire('Code inconnu : ' + c); };
    dessiner();
    return [tete, h('dl', { class: 'chiffres grands' }, [['Valeur du stock, au prix d’achat', fcfa(l.reduce((s, a) => s + a.valeur, 0))], ['Produits à commander', nb(l.filter((a) => a.commander).length)], ['En rupture', nb(l.filter((a) => a.dispo <= 0).length)], ['Ventes sur 30 jours', fcfa(l.reduce((s, a) => s + a.v30 * (a.prix || 0), 0))]].map(([t, v]) => h('div', {}, h('dt', {}, t), h('dd', {}, v)))),
      ex ? h('p', { class: 'bloc ligne' }, `${ex} produit(s) fictif(s) : ils n’apparaissent jamais sur le site, mais comptent dans les totaux ci-dessus.`, bouton('Retirer les exemples', () => { if (confirm('Retirer tous les produits fictifs et leurs mouvements ? Les produits que vous avez modifiés restent.')) agir(() => api('DELETE', 'stocks/exemples'), 'Exemples retirés.'); }, 's')) : null, aFaire(),
      h('div', { class: 'barre' }, chercher, 'BarcodeDetector' in window ? bouton('Scanner', () => scanner(lu)) : null, choix('type', RAYONS, 'Tous les rayons'), choix('statut', ETAT_STOCK, 'Tous les états')), h('p', { class: 'aide' }, 'Avec une douchette, scannez dans la recherche : la fenêtre de vente s’ouvre seule.'), liste,
      h('div', { class: 'barre' }, bouton('Étiquettes de la liste', () => etiquettes(visibles()), 's'), bouton('Exporter le stock', () => exporter('stock', ['Code', 'Produit', 'Rayon', 'Famille', 'Disponible', 'En stock', 'Réservé', 'À commander', 'Prix d’achat', 'Prix de vente', 'Valeur', 'Fournisseur', 'Emplacement'], visibles().map((a) => [a.code, a.nom, RAYONS[a.rayon], a.famille, a.dispo, a.stock, a.reserve, a.commander, a.cout, a.prix, a.valeur, a.fournisseur, a.emplacement])), 's'), bouton('Exporter les mouvements', () => exporter('mouvements', ['Date', 'Produit', 'Type', 'Quantité', 'Détail', 'Par'], lignesMvt(E.stocks.mouvements, true)), 's')),
      h('details', { class: 'bloc' }, h('summary', {}, 'Derniers mouvements'), tableau(['Quand', 'Produit', 'Type', 'Quantité', 'Détail', 'Par'], lignesMvt(E.stocks.mouvements.slice(0, 50), true)))];
  }
  /** Dans une commande : les produits qui sortiront du stock à la livraison. */
  function stockCommande(c) {
    const lies = new Map(); for (const a of c.articles) if (a.id.startsWith('c:')) { const s = E.stocks.articles.find((x) => x.element_id === a.id.slice(2)); if (s) lies.set(s.id, (lies.get(s.id) || 0) + a.qte); }
    if (c.statut === 'annulee' || !E.stocks.articles.length || (!lies.size && !c.stock.length && !c.articles.some((a) => guideDe(a) === 'autre'))) return null;
    const enregistrer = (l) => agir(() => api('PUT', `commandes/${c.ref}/stock`, { lignes: l, version: c.version }), 'Produits de la commande enregistrés.'), ouverte = ['recue', 'payee'].includes(c.statut), restants = actifs().filter((a) => !c.stock.some((x) => x.article === a.id));
    const dit = (id, n) => { const a = article(id) || { nom: 'Produit retiré' }, manque = ouverte && a.id && (c.statut === 'payee' ? a.dispo < 0 : a.dispo < n); return [`${nb(n)} × ${a.nom}`, manque ? h('b', { class: 'alerte' }, ' Stock insuffisant') : null]; };
    const choix = h('select', { 'aria-label': 'Produit du stock' }, restants.map((a) => h('option', { value: a.id }, `${a.nom} (${nb(a.dispo)} disponible(s))`))), qte = h('input', { type: 'number', min: 1, step: 1, value: 1, inputmode: 'numeric', 'aria-label': 'Quantité' });
    return h('div', { class: 'guide sortie' }, h('h4', {}, c.statut === 'livree' ? 'Produits sortis du stock' : 'Produits à sortir du stock'), h('ul', { class: 'taches' }, [...lies].map(([id, n]) => h('li', {}, dit(id, n))), c.stock.map((x) => h('li', {}, dit(x.article, x.qte), ouverte ? bouton('Retirer', () => enregistrer(c.stock.filter((y) => y !== x)), 's') : null))),
      ouverte ? [restants.length ? h('div', { class: 'barre' }, choix, qte, bouton('Ajouter', () => { const n = Number(qte.value); if (Number.isInteger(n) && n > 0) enregistrer([...c.stock, { article: choix.value, qte: n }]); else dire('Quantité invalide.'); }, 's')) : null, h('p', { class: 'aide' }, 'Ils sont réservés dès « Marquer payée », puis sortent du stock avec « Marquer livrée ».')] : null);
  }

  // ---------------------------------------------------------------- entreprise
  function vueEntreprise() {
    const e = E.entreprise, f = h('form', { class: 'champs', onsubmit: (x) => x.preventDefault() }, champ('Numéro RCCM', 'rccm', e.rccm, { max: 40, ex: 'CI-ABJ-03-2026-B12-01234' }, 'recopié de votre registre'), champ('Adresse du siège', 'adresse', e.adresse, { max: 160, ex: 'Commune, quartier, ville' }));
    const garder = (action, m) => agir(() => api('PUT', 'entreprise', { ...Object.fromEntries(new FormData(f)), action }), m);
    return [h('div', { class: 'tete' }, h('h1', {}, 'Entreprise')), h('section', { class: 'bloc' }, h('h2', {}, 'Registre du commerce (RCCM)'), e.verrou
      ? [h('p', {}, h('span', { class: 'etat publie' }, 'Verrouillé et publié')), h('p', {}, gras(e.rccm)), e.adresse ? h('p', {}, e.adresse) : null, h('p', { class: 'aide' }, `Verrouillé le ${jour(e.le)}. Affiché dans les mentions légales et les conditions de vente.`), bouton('Déverrouiller pour modifier', () => { const v = prompt('Le RCCM disparaîtra du site jusqu’au prochain verrouillage. Pour confirmer, retapez le numéro actuel :'); if (v !== null) agir(() => api('PUT', 'entreprise', { action: 'deverrouiller', confirme: v }), 'RCCM déverrouillé : il n’est plus affiché sur le site.'); }, 's d')]
      : [h('p', { class: 'aide' }, 'Le numéro n’apparaît sur le site qu’après verrouillage. Verrouillé, il ne peut plus être changé par erreur.'), f, h('div', { class: 'act' }, bouton('Enregistrer sans publier', () => garder('', 'Enregistré, pas encore affiché sur le site.')), bouton('Verrouiller et publier', () => { const v = f.elements.rccm.value.trim().toUpperCase(); if (!v) dire('Saisissez d’abord le RCCM.'); else if (confirm(`Vérifiez le numéro : ${v}\n\nLe verrouiller et l’afficher sur le site ?`)) garder('verrouiller', 'RCCM verrouillé et publié.'); }, 'p'))])];
  }
  function commentaire(c) {
    const rep = h('textarea', { maxlength: 1000, value: c.reponse, 'aria-label': 'Votre réponse à ' + c.nom }), maj = (statut, m) => agir(() => api('PUT', 'commentaires/' + c.id, { statut, reponse: rep.value }), m);
    return h('li', {}, h('div', {}, h('h3', {}, c.nom), h('p', { class: 'meta' }, h('span', { class: 'etat ' + c.statut }, ETATS[c.statut]), ` ${NOMS[c.section]}, ${jour(c.cree_le)}`), h('p', { class: 'pre' }, c.texte)),
      c.statut === 'archive' ? null : h('label', {}, 'Votre réponse', h('small', {}, ' — publiée sous le commentaire'), rep),
      h('div', { class: 'act' }, c.statut === 'archive' ? [bouton('Restaurer', () => maj('attente', 'Commentaire restauré.'), 's'), bouton('Supprimer', () => { if (confirm('Supprimer définitivement ce commentaire ? Cette action ne peut pas être annulée.')) agir(() => api('DELETE', 'commentaires/' + c.id), 'Supprimé.'); }, 's d')]
        : [bouton('Archiver', () => maj('archive', 'Commentaire archivé.'), 's'), c.statut === 'publie' ? bouton('Retirer du site', () => maj('attente', 'Commentaire retiré du site.'), 's') : null, bouton(c.statut === 'publie' ? 'Enregistrer la réponse' : 'Publier', () => maj('publie', 'Commentaire à jour sur le site.'), 's p')]));
  }
  const vueCommentaires = () => { const l = E.commentaires.filter((c) => c.statut !== 'archive').sort((a, b) => (b.statut === 'attente') - (a.statut === 'attente') || b.cree_le - a.cree_le); return [h('div', { class: 'tete' }, h('h1', {}, 'Commentaires')), h('p', { class: 'aide' }, 'Un commentaire n’apparaît sur le site qu’après votre accord.'), l.length ? h('ul', { class: 'liste txt' }, l.map(commentaire)) : h('p', { class: 'vide' }, 'Aucun commentaire.')]; };
  function vueArchives() {
    const e = E.elements.filter((x) => x.statut === 'archive'), c = E.commentaires.filter((x) => x.statut === 'archive'), m = E.medias.filter((x) => x.archive);
    return [h('div', { class: 'tete' }, h('h1', {}, 'Archives')), h('p', { class: 'aide' }, 'Rien de ce qui est archivé n’apparaît sur le site, sauf un média archivé encore utilisé par un contenu en ligne.'), !e.length && !c.length && !m.length ? h('p', { class: 'vide' }, 'Aucune archive.') : null,
      e.length ? [h('h2', {}, 'Contenus'), h('ul', { class: 'liste' }, e.map((x) => carte(x, 0, null)))] : null, c.length ? [h('h2', {}, 'Commentaires'), h('ul', { class: 'liste txt' }, c.map(commentaire))] : null,
      m.length ? [h('h2', {}, 'Médias'), h('ul', { class: 'vignettes' }, m.map((x) => h('li', {}, vignette(x, 'v'), x.nom, h('div', { class: 'act' }, bouton('Restaurer', () => agir(() => api('PUT', 'medias/' + x.id, { ...x, archive: false }), 'Média restauré.'), 's'), bouton('Supprimer', () => { if (confirm(`Supprimer définitivement « ${x.nom} » ? Cette action ne peut pas être annulée.`)) agir(() => api('DELETE', 'medias/' + x.id), 'Supprimé.'); }, 's d')))))] : null];
  }
  const vueJournal = () => [h('div', { class: 'tete' }, h('h1', {}, 'Journal')), h('div', { class: 'bloc' }, E.journal.length ? h('table', {}, h('thead', {}, h('tr', {}, ['Quand', 'Qui', 'Action'].map((x) => h('th', { scope: 'col' }, x)))), h('tbody', {}, E.journal.map((j) => h('tr', {}, h('td', {}, jour(j.le)), h('td', {}, j.qui), h('td', {}, j.action + (j.detail ? ' : ' + j.detail : '')))))) : h('p', { class: 'vide' }, 'Aucune action.'))];
  const VUES = { commandes: ['Commandes', vueCommandes], stocks: ['Stocks', vueStocks], education: ['Éducation', () => vueSection('education')], electronique: ['Électronique', () => vueSection('electronique')], sante: ['Bio santé', () => vueSection('sante')], medias: ['Médiathèque', vueMedias], commentaires: ['Commentaires', vueCommentaires], entreprise: ['Entreprise', vueEntreprise], archives: ['Archives', vueArchives], journal: ['Journal', vueJournal] };
  function afficher() {
    if (!VUES[onglet]) onglet = 'education'; const n = E.commentaires.filter((c) => c.statut === 'attente').length, aTraiter = E.commandes.filter((c) => ['recue', 'payee'].includes(c.statut)).length, urgents = actifs().filter((a) => a.commander && !a.exemple).length;
    $('#qui').textContent = E.qui;
    $('#onglets').replaceChildren(...Object.entries(VUES).map(([k, [t]]) => h('button', { type: 'button', 'aria-current': k === onglet ? 'page' : null, onclick: () => { onglet = k; filtre = { q: '', type: '', statut: '' }; history.replaceState(null, '', '#' + k); afficher(); vue.focus(); } }, t, k === 'commentaires' && n ? h('b', { 'aria-label': n + ' à valider' }, String(n)) : null, k === 'commandes' && aTraiter ? h('b', { 'aria-label': aTraiter + ' à traiter' }, String(aTraiter)) : null, k === 'stocks' && urgents ? h('b', { 'aria-label': urgents + ' à commander' }, String(urgents)) : null)));
    vue.replaceChildren(...VUES[onglet][1]().flat(9).filter(Boolean));
  }
  // après « Se déconnecter », le bouton Retour ne doit pas remontrer une page gardée en mémoire
  addEventListener('pageshow', (e) => { if (e.persisted) { document.body.hidden = true; location.reload(); } });
  recharger().catch((e) => vue.replaceChildren(h('p', { class: 'vide' }, e.message), h('p', { class: 'vide' }, bouton('Réessayer', () => location.reload(), 'p'))));
})();

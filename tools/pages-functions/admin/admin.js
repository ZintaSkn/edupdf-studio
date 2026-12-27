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
  const jour = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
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
  // ---- coffre des licences : chaque clé est confirmée par l'empreinte, le visage ou le code d'un appareil enregistré
  const enB64 = (o) => btoa(String.fromCharCode(...new Uint8Array(o))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const enLigne = (k) => !!(E.coffre && E.coffre.logiciels.includes(k)), emise = (c, k) => E.coffre && E.coffre.emises.find((x) => x.ref === c.ref && x.logiciel === k);
  const appareilRefus = (e) => new Error(e && e.name === 'InvalidStateError' ? 'Cet appareil est déjà enregistré.' : e && e.name === 'NotAllowedError' ? 'Confirmation annulée ou trop longue. Recommencez.' : (e && e.message) || 'Cet appareil ne peut pas confirmer.');
  /** Bouton d'une fenêtre : bloqué pendant l'action, l'erreur s'affiche à côté. */
  const action = (t, err, f) => { const b = bouton(t, async () => { b.disabled = true; err.textContent = ''; try { await f(); } catch (e) { err.textContent = e.message; } b.disabled = false; }, 'p'); return b; };
  function ajouterAppareil(apres) {
    const f = h('form', { class: 'champs', onsubmit: (x) => x.preventDefault() }, h('p', { class: 'large' }, 'Cet appareil pourra confirmer la création des licences avec votre empreinte, votre visage ou son code de verrouillage.'),
      champ('Nom de l’appareil', 'nom', '', { max: 60, ex: 'PC du bureau' }), champ('Code du coffre', 'code', '', { max: 80, ex: 'ABCDE-FGHJK-…' }, 'celui que vous gardez hors ligne'));
    fenetre('Enregistrer cet appareil', f, (err) => action('Enregistrer cet appareil', err, async () => {
      if (!window.PublicKeyCredential) throw new Error('Ce navigateur ne le permet pas. Utilisez Chrome, Edge ou Safari à jour.');
      const v = Object.fromEntries(new FormData(f)), d = await api('POST', 'coffre/defi', {}); let r;
      try {
        r = await navigator.credentials.create({ publicKey: { challenge: deB64(d.defi), rp: { id: d.rpId, name: 'ZintaServices' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Licences ZintaServices', displayName: 'Licences ZintaServices' },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { userVerification: 'required', residentKey: 'discouraged' }, excludeCredentials: d.appareils.map((id) => ({ type: 'public-key', id: deB64(id) })), attestation: 'none', timeout: 120000 } });
      } catch (e) { throw appareilRefus(e); }
      const x = r.response; await api('POST', 'coffre/enroler', { code: v.code, nom: v.nom, defi: d.defi, reponse: { id: r.id, cle: enB64(x.getPublicKey()), alg: x.getPublicKeyAlgorithm(), client: enB64(x.clientDataJSON), auth: enB64(x.getAuthenticatorData()) } });
      modifie = false; dlg.close(); await recharger(); dire('Appareil enregistré.'); if (apres) apres();
    }));
  }
  function retirerAppareil(a) {
    const f = h('form', { onsubmit: (x) => x.preventDefault() }, h('p', {}, `« ${a.nom} » ne pourra plus confirmer de licence.`), champ('Code du coffre', 'code', '', { max: 80 }));
    fenetre('Retirer un appareil', f, (err) => action('Retirer l’appareil', err, async () => { await api('POST', 'coffre/retirer', { id: a.id, code: new FormData(f).get('code') }); modifie = false; dlg.close(); await recharger(); dire('Appareil retiré.'); }));
  }
  async function creerLicence(c, k, postes) {
    if (!E.coffre.appareils.length) return ajouterAppareil(() => creerLicence(c, k, postes));
    let p; try { p = await api('POST', 'coffre/preparer', { ref: c.ref, logiciel: k, postes }); } catch (e) { return dire(e.message); }
    fenetre(p.deja ? 'Revoir la clé' : 'Créer la licence', [h('p', {}, gras(p.nom), ' : ' + p.resume + '.'), h('p', { class: 'aide' }, `Commande ${c.ref}, ${c.nom || c.org || c.email}. ` + (p.deja ? `Déjà créée le ${jour(p.deja)} : la même clé sera affichée.` : 'Vérifiez ces informations : une licence créée ne se modifie plus.'))],
      (err) => action('Confirmer avec cet appareil', err, async () => {
        let r; if (!p) p = await api('POST', 'coffre/preparer', { ref: c.ref, logiciel: k, postes }); const defi = p.defi, liste = p.appareils, rpId = p.rpId; p = null; // un défi ne sert qu'une fois
        try { r = await navigator.credentials.get({ publicKey: { challenge: deB64(defi), rpId, allowCredentials: liste.map((id) => ({ type: 'public-key', id: deB64(id) })), userVerification: 'required', timeout: 120000 } }); } catch (e) { throw appareilRefus(e); }
        const x = r.response, o = await api('POST', 'coffre/creer', { defi, reponse: { id: r.id, client: enB64(x.clientDataJSON), auth: enB64(x.authenticatorData), sig: enB64(x.signature) } });
        await recharger(); montrerCle(c, o);
      }));
  }
  function montrerCle(c, o) {
    const zone = h('textarea', { readonly: true, rows: 12, 'aria-label': 'Message à envoyer au client', value: o.message }), court = o.message.length < 3000;
    const fichier = () => { const u = URL.createObjectURL(new Blob([o.message], { type: 'text/plain;charset=utf-8' })); h('a', { href: u, download: `licence-${o.ref}.txt` }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
    fenetre(o.cles.length > 1 ? `${o.cles.length} licences prêtes` : 'Licence prête', [h('p', {}, 'Envoyez ce message au client. Vous pourrez le revoir depuis cette commande.'), zone],
      () => [bouton('Copier le message', async () => { try { await navigator.clipboard.writeText(o.message); dire('Message copié.'); } catch { zone.select(); dire('Copie impossible : le texte est sélectionné, copiez-le à la main.'); } }, 'p'), court ? lienWa(c, o.message, 'Envoyer sur WhatsApp') : null,
        court && c.email ? h('a', { class: 'b s', href: `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent('Votre licence ' + o.nom)}&body=${encodeURIComponent(o.message)}` }, 'Envoyer par e-mail') : null, o.cles.length > 1 ? bouton('Télécharger en fichier', fichier, 's') : null].filter(Boolean));
  }
  /** Bouton de création, ou rappel de la licence déjà créée. */
  const blocLicence = (c, k, postes) => { const x = emise(c, k); return h('div', { class: 'act licence' }, x ? h('p', { class: 'aide' }, `Créée le ${jour(x.le)}.`) : null, bouton(x ? 'Revoir la clé' : 'Créer la licence', () => creerLicence(c, k, postes), x ? 's' : 's p')); };
  const vueAppareils = () => (E.coffre && E.coffre.logiciels.length ? h('details', { class: 'bloc guide', open: !E.coffre.appareils.length }, h('summary', {}, 'Appareils qui confirment les licences'),
    h('p', {}, E.coffre.appareils.length ? 'Seuls ces appareils peuvent confirmer la création d’une licence.' : 'Aucun appareil enregistré : commencez par celui que vous utilisez maintenant.'),
    E.coffre.appareils.length ? h('ul', { class: 'lignes' }, E.coffre.appareils.map((a) => h('li', {}, `${a.nom}, ajouté le ${jour(a.le)} `, bouton('Retirer', () => retirerAppareil(a), 's d', { 'aria-label': 'Retirer ' + a.nom })))) : null, h('div', { class: 'act' }, bouton('Enregistrer cet appareil', () => ajouterAppareil(), 's'))) : null);
  // ---- guide de livraison : licences créées par le coffre s'il est activé, sinon sur le PC du vendeur
  const POSTE = /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/;
  const gras = (t) => h('b', {}, t), lien = (url, t) => h('a', { href: url, target: '_blank', rel: 'noopener' }, t);
  const copiable = (cmd) => h('div', { class: 'cmd' }, h('code', {}, cmd), bouton('Copier', async () => { try { await navigator.clipboard.writeText(cmd); dire('Commande copiée. Collez-la dans PowerShell.'); } catch { dire('Copie impossible : sélectionnez le texte à la main.'); } }, 's'));
  const ouvrir = () => ['Sur votre PC, ouvrez ', gras('PowerShell'), ' (menu Démarrer, tapez « PowerShell »).'];
  const envoiCle = (c) => ['Copiez tout le texte affiché sous « Message à envoyer au client », puis collez-le dans WhatsApp ou un e-mail', c ? ', avec les boutons en bas de cette commande.' : '.', ' Ne collez jamais la clé dans cet espace admin.'];
  const LOGICIELS = {
    sknedu: { nom: 'SknEDU-studio', etapes: (c) => (enLigne('sknedu') && !(c && !c.code) ? [
      c ? ['Cliquez sur ce bouton, vérifiez le résumé, puis confirmez avec votre empreinte, votre visage ou le code de l’appareil.', blocLicence(c, 'sknedu')] : ['Dans la commande payée, cliquez sur ', gras('Créer la licence'), ', puis confirmez avec votre appareil.'],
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
      const zone = h('div'), saisie = c && h('input', { type: 'text', value: c.postes.join(' '), placeholder: '1A2B-3C4D-5E6F-7A8B', autocomplete: 'off', spellcheck: 'false', oninput: () => preparer() });
      const preparer = () => {
        const l = [...new Set(saisie.value.toUpperCase().split(/[\s,;]+/).filter(Boolean))], faux = l.filter((p) => !POSTE.test(p));
        zone.replaceChildren(!l.length ? h('p', { class: 'aide' }, enLigne('sknia') ? 'Le bouton de création apparaîtra ici.' : 'La commande à copier apparaîtra ici.') : faux.length ? h('p', { class: 'alerte' }, 'Code incomplet : il a la forme 1A2B-3C4D-5E6F-7A8B.')
          : enLigne('sknia') ? (l.length === qte ? blocLicence(c, 'sknia', l) : h('p', { class: 'alerte' }, `Il faut ${qte} code(s) de poste : ${l.length} saisi(s).`))
          : h('div', {}, l.length !== qte ? h('p', { class: 'alerte' }, `Attention : ${qte} licence(s) commandée(s), ${l.length} code(s) de poste.`) : null, copiable(`cd "$env:USERPROFILE\\dev\\SknIADetector"; node outils/licence.js emettre ${DOSSIER} --client '${sur(c.org || c.nom)}' ${l.map((p) => '--poste ' + p).join(' ')} --ref ${c.ref}`)));
      };
      if (c) preparer();
      const fin = ['Le client ouvre l’encadré ', gras('Licence'), ' en haut de la page du logiciel, clique sur ', gras('Activer une licence'), ', colle la clé, puis clique sur ', gras('Activer'), '. La licence dure un an.'];
      if (enLigne('sknia')) return [
        ['Il faut le code affiché dans l’encadré « Licence » du logiciel, sur l’ordinateur du client. S’il manque, demandez-le-lui.', c && !emise(c, 'sknia') ? h('label', {}, 'Code du poste', h('small', {}, qte > 1 ? ` — ${qte} codes, séparés par un espace` : ''), saisie) : null],
        ['Cliquez sur ', gras(c && emise(c, 'sknia') ? 'Revoir la clé' : 'Créer la licence'), ', vérifiez le résumé, puis confirmez avec votre appareil.', c ? (emise(c, 'sknia') ? blocLicence(c, 'sknia') : zone) : null],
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
      ['payee', 'livree'].includes(c.statut) ? livraison(c) : null, c.statut === 'annulee' ? null : h('details', { open: c.statut === 'recue' }, h('summary', {}, 'Paiement et note'), f),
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
    return [h('div', { class: 'tete' }, h('h1', {}, 'Commandes'), bouton('Ajouter une commande', nouvelleCommande)), h('p', { class: 'aide' }, `${nb('recue')} à vérifier, ${nb('payee')} à livrer. Une commande enregistrée ne prouve ni l’envoi du message, ni le paiement : vérifiez toujours l’argent reçu.`), vueAppareils(), aideGenerale(),
      h('div', { class: 'barre' }, h('input', { type: 'search', placeholder: 'Nom, téléphone, référence…', 'aria-label': 'Rechercher une commande', value: filtre.q, oninput: (e) => { filtre.q = e.target.value; dessiner(); } }),
        h('select', { 'aria-label': 'État des commandes', onchange: (e) => { filtre.statut = e.target.value; dessiner(); } }, h('option', { value: '' }, 'À traiter'), Object.entries(SUIVI).map(([k, v]) => h('option', { value: k, selected: filtre.statut === k }, v)))), liste];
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
  const VUES = { commandes: ['Commandes', vueCommandes], education: ['Éducation', () => vueSection('education')], electronique: ['Électronique', () => vueSection('electronique')], sante: ['Bio santé', () => vueSection('sante')], medias: ['Médiathèque', vueMedias], commentaires: ['Commentaires', vueCommentaires], archives: ['Archives', vueArchives], journal: ['Journal', vueJournal] };
  function afficher() {
    if (!VUES[onglet]) onglet = 'education'; const n = E.commentaires.filter((c) => c.statut === 'attente').length, aFaire = E.commandes.filter((c) => ['recue', 'payee'].includes(c.statut)).length;
    $('#qui').textContent = E.qui;
    $('#onglets').replaceChildren(...Object.entries(VUES).map(([k, [t]]) => h('button', { type: 'button', 'aria-current': k === onglet ? 'page' : null, onclick: () => { onglet = k; filtre = { q: '', type: '', statut: '' }; history.replaceState(null, '', '#' + k); afficher(); vue.focus(); } }, t, k === 'commentaires' && n ? h('b', { 'aria-label': n + ' à valider' }, String(n)) : null, k === 'commandes' && aFaire ? h('b', { 'aria-label': aFaire + ' à traiter' }, String(aFaire)) : null)));
    vue.replaceChildren(...VUES[onglet][1]().flat(9).filter(Boolean));
  }
  // après « Se déconnecter », le bouton Retour ne doit pas remontrer une page gardée en mémoire
  addEventListener('pageshow', (e) => { if (e.persisted) { document.body.hidden = true; location.reload(); } });
  recharger().catch((e) => vue.replaceChildren(h('p', { class: 'vide' }, e.message), h('p', { class: 'vide' }, bouton('Réessayer', () => location.reload(), 'p'))));
})();

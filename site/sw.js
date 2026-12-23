// ZintaServices — consultation hors connexion. Généré par tools/site.js : ne pas modifier à la main.
'use strict';
const CACHE = 'zinta-e48f62554c';
const BASE = ['/', '/en/', '/education/', '/logiciels/', '/en/software/', '/panier/', '/en/cart/', '/sknedu-studio/telecharger/', '/etablissements/', '/assets/site.css?v=e48f62554c', '/recherche-fr.json?v=e48f62554c', '/recherche-en.json?v=e48f62554c', '/assets/site.js?v=e48f62554c', '/img/zinta.svg', '/img/zinta-192.png', '/manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE))); });
self.addEventListener('message', (e) => { if (e.origin === self.location.origin && e.data === 'activer') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('zinta-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || /^\/(video|admin|api|medias)(\/|$)/.test(url.pathname) || url.pathname.startsWith('/logiciels/suivi-financier/demo/')) return;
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

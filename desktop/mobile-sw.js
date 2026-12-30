// Guarda la app del celular para que abra sin conexión (y escuchar lo que llevaste para el viaje).
const CACHE = 'aedovox-mobile-alpha1-views'; // al cambiar: el celular vuelve a bajar íconos y archivos
const SHELL = ['/', '/movil.css', '/movil.js', '/tdah.css', '/tdah.js', '/icono-180.png', '/icono-512.png', '/favicon.svg', '/manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("aedovox-mobile-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Primero la red (siempre la versión nueva); sin conexión, lo guardado.
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !SHELL.includes(u.pathname)) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && !r.redirected) {
      const copy = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

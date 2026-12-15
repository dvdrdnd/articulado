// Articulado funciona sin conexión: guarda la app al instalarla y actualiza el banco de preguntas cuando hay red.
const VERSION = 'articulado-v4';
const BASE = ['./', 'index.html', 'premium.js', 'app.js', 'fsrs.js', 'estilo.css', 'banco.json', 'manifest.webmanifest',
  'fuentes/public-sans-latin-400-normal.woff2', 'fuentes/public-sans-latin-700-normal.woff2', 'fuentes/public-sans-latin-800-normal.woff2',
  'iconos/icono-192.png', 'iconos/icono-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Banco y página: primero la red (preguntas al día), y si no hay conexión, la copia guardada.
  if (url.pathname.endsWith('banco.json') || e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSION).then(k => k.put(e.request, c)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});

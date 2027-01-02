// Permite abrir la app sin conexión. Cambia VERSION al publicar cambios.
const VERSION = 'v43';
const CACHE = `nereaslife-${VERSION}`;
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'fonts/playfair.woff2',
  'fonts/playfair-italic.woff2',
  'fonts/caveat.woff2',
  'fonts/inter.woff2',
  'js/app.js',
  'js/store.js',
  'js/dates.js',
  'js/cycle.js',
  'js/ui.js',
  'js/pdf.js',
  'js/menuparse.js',
  'js/plan.js',
  'js/photos.js',
  'js/ingredients.js',
  'js/water.js',
  'js/habits.js',
  'js/routine.js',
  'js/views/forme.js',
  'js/views/challenge.js',
  'js/memories.js',
  'js/views/memories.js',
  'js/views/more.js',
  'js/views/edit.js',
  'js/views/stickers.js',
  'js/stickers.js',
  'js/health.js',
  'js/ics.js',
  'js/views/shopping.js',
  'js/views/patterns.js',
  'js/views/agenda.js',
  'js/money.js',
  'js/views/money.js',
  'js/statement.js',
  'js/budget.js',
  'js/finmonth.js',
  'js/receipt.js',
  'js/views/receipt.js',
  'js/views/home.js',
  'js/views/year.js',
  'js/views/today.js',
  'js/views/cycle.js',
  'js/views/menu.js',
  'js/views/report.js',
  'js/views/settings.js',
  'vendor/jspdf.umd.min.js',
  'vendor/jspdf.plugin.autotable.min.js',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Primero la red (para recibir mejoras), y si no hay conexión, lo guardado.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))),
  );
});

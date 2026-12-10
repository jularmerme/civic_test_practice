/* Civics Coach service worker: lets the app install and run offline.
   Network first (you always get the newest version when online), cached copy when offline.
   It never touches /api/ (the local accounts file) and only caches this site's own files. */
const CACHE = 'civics-20261209p';
const ASSETS = ['./', 'index.html', 'privacy.html', 'css/styles.css', 'js/consent.js', 'js/data.js', 'js/app.js', 'js/auth.js', 'js/planner.js', 'js/datepicker.js', 'js/celebrate.js', 'js/pwa.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ASSETS.map(a => c.add(a).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('civics-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.indexOf('/api/') !== -1) return;       // network only
  const key = new Request(url.origin + url.pathname);                                              // same file, any ?v= tag
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
      return res;
    }).catch(() => caches.match(key, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});

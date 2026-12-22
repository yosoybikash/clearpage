/* Keeps a copy of the app for offline use. Always checks the network first, past the
   browser's own saved copies, so a new version shows up on the next visit. Only this site's own files are cached. */
const CACHE = 'clearpage';
const CORE = ['./', 'css/app.css', 'css/fonts.css', 'js/clean.js', 'js/meta.js', 'js/store.js', 'js/import.js', 'js/app.js', 'lib/purify.js', 'lib/readability.js', 'lib/marked.js', 'lib/pdf.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.delete(e.request, { ignoreSearch: true }).then(() => c.put(e.request, copy)))); }
    return r;
  }).catch(async () => (await caches.match(e.request)) || (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});

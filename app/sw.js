// Keeps the app working without internet after the first visit. The Hindi model
// is not kept here: the speech engine stores its own copy.
const CACHE = 'bolo-caption-1';
const SHELL = [
  './', 'styles.css', 'app.js', 'audio.js', 'strings.js', 'demo-data.js', 'mic-worklet.js',
  'manifest.webmanifest', 'icon.svg',
  'fonts/anek-devanagari-devanagari-wght-normal.woff2', 'fonts/anek-devanagari-latin-wght-normal.woff2',
  '../src/caption-session.js', '../src/export.js', '../src/store.js', '../src/script.js', '../src/loanwords.js',
  '../src/packs.js', '../src/speakers.js', '../src/audio-history.js', '../src/vosk-engine.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

// Newest version when there is a connection, the kept copy when there is not.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.url.endsWith('.tar.gz')) return;
  event.respondWith((async () => {
    try {
      const fresh = await fetch(request);
      if (fresh.ok) {
        const copy = fresh.clone();
        event.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)));
      }
      return fresh;
    } catch (err) {
      const kept = await caches.match(request, { ignoreSearch: true });
      if (kept) return kept;
      throw err;
    }
  })());
});

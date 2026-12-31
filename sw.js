// Service worker: cała gra w pamięci podręcznej, działa bez internetu.
// VERSION jest podmieniana przy publikacji (GitHub Actions wstawia skrót commita),
// dzięki czemu każda aktualizacja tworzy nową pamięć podręczną.
const VERSION = 'dev';
const CACHE = 'impostor-' + VERSION;
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/app.js',
  './js/game.js',
  './js/storage.js',
  './js/words.js',
  './js/words-v1.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  // „?v=” omija pamięć podręczną serwera (GitHub Pages trzyma pliki do 10 min),
  // więc nowa wersja nie zapisze przez pomyłkę starych plików.
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(FILES.map(async (f) => {
      const res = await fetch(`${f}?v=${VERSION}`, { cache: 'reload' });
      if (!res.ok) throw new Error(`${f}: ${res.status}`);
      await c.put(f, res);
    }));
  })());
  // Przy pierwszej instalacji nie ma na co czekać.
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('impostor-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const shell = await cache.match('./index.html');
      try { return await fetch(req); } catch { if (shell) return shell; throw new Error('offline'); }
    }
    return fetch(req);
  })());
});

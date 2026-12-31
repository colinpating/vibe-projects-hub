// The projects hub shares one origin. Only manage this directory's own cache.
const base = self.registration.scope;
const prefix = 'liftbook:' + base + ':';
const shell = prefix + '1';
const assets = new Set([
  './', './index.html', './styles.css', './poses.js', './program.js', './app.js',
  './manifest.webmanifest', './icon.svg', './apple-touch-icon.png'
].map(path => new URL(path, base).href));

self.addEventListener('install', event => {
  // addAll updates atomically. An incomplete release leaves the last cache intact.
  event.waitUntil((async () => {
    const cache = await caches.open(shell);
    const requests = [...assets].map(url =>
      new Request(url, { cache: 'reload', redirect: 'error' }));
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== shell)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !assets.has(req.url) || req.headers.has('range')) return;
  event.respondWith(loadAsset(req));
});

async function loadAsset(req) {
  // Revalidate online even on releases that don't change this worker.
  const cache = await caches.open(shell).catch(() => null);
  if (!cache) return fetch(req);
  let response;
  try {
    response = await fetch(req, { cache: 'no-cache' });
  } catch (err) {
    const previous = await cache.match(req);
    if (previous) return previous;
    throw err;
  }
  if (response.status === 200 && response.type === 'basic' && !response.redirected) {
    // A full or unavailable cache must never break a successful online load.
    await cache.put(req, response.clone()).catch(() => {});
  } else if (response.status >= 500) {
    return (await cache.match(req)) || response;
  }
  return response;
}

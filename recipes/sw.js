// Restrict both the request handler and cache cleanup to this cookbook.
const scope = self.registration.scope
const prefix = 'table-for-two:' + scope + ':'
const cacheName = prefix + '4'
const absolute = path => new URL(path, scope).href
const files = [
  './', 'manifest.webmanifest', 'cookbook.css', 'cookbook.js', 'parse.js',
  'household.js', 'sync.js', 'merge.js',
  'icons.js', 'scale.js', 'book.json', 'assets/pot.svg', 'assets/licenses.txt',
  'assets/caveat.woff2', 'assets/dm-sans.woff2', 'assets/fraunces.woff2',
  'assets/sf.webp', 'assets/honolulu.webp', 'assets/app-180.png',
  'assets/app-192.png', 'assets/app-512.png'
]

async function prepare() {
  const request = path => new Request(absolute(path), { cache: 'reload' })
  const response = await fetch(request('book.json'))
  if (!response.ok) throw Error('Could not load cookbook')
  const { recipes } = await response.json()
  const photos = recipes.filter(r => /^[a-z0-9-]+$/i.test(r.image || ''))
    .map(r => 'assets/' + r.image + '.webp')
  const cache = await caches.open(cacheName)
  await cache.addAll([...new Set([...files, ...photos])].map(request))
  await self.skipWaiting()
}
self.addEventListener('install', event => event.waitUntil(prepare()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys()
  await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
    .map(key => caches.delete(key)))
  await self.clients.claim()
})()))

// The live edition wins online. Keep one offline copy per file across version queries.
async function serve(request, key) {
  const cache = await caches.open(cacheName).catch(() => null)
  if (!cache) return fetch(request)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4500)
  let response
  try {
    response = await fetch(request, { signal: controller.signal })
  } catch (error) {
    const saved = await cache.match(key)
    if (saved) return saved
    if (controller.signal.aborted) return fetch(request)
    throw error
  } finally {
    clearTimeout(timeout)
  }
  if (response.status >= 500) return await cache.match(key) || response
  if (response.status === 200 && !response.redirected) {
    await cache.put(key, response.clone()).catch(() => {})
  }
  return response
}
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  const path = request.url.slice(scope.length).split(/[?#]/)[0]
  const file = !path || path === 'index.html' ? './' : path
  if (!files.includes(file) && !/^assets\/[a-z0-9-]+\.webp$/i.test(file)) return
  event.respondWith(serve(request, absolute(file)))
})

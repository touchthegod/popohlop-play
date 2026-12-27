// Bump the cache version whenever a deployed asset changes.
const prefix = 'popohlop:' + self.registration.scope + ':'
const version = prefix + '02.1'
const files = [
  'index.html', 'app.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png',
  'main.js', 'three.js', 'cat.js', 'content.js', 'effects.js', 'play.js', 'ui.js',
  'audio.js', 'world.js', 'bench.js', 'style.css', 'mars.bin', 'mask.webp', 'pores.png',
  'slap1.wav', 'slap2.wav', 'slap3.wav', 'rumble.wav',
  'nunito-cyrillic-wght-normal.woff2', 'nunito-latin-wght-normal.woff2',
]
const root = self.registration.scope
const assets = new Set(files.map(file => new URL(file, root).href))

// Keep the previous version available until all open games close.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' })))))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== version) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET' || req.headers.has('range')) return
  const url = new URL(req.url)
  url.search = ''
  url.hash = ''
  const key = url.href === root ? root + 'index.html' : url.href
  if (!assets.has(key)) return
  event.respondWith(caches.open(version).then(async cache => (await cache.match(key)) || fetch(req)))
})

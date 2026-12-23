// Keeps the app on the phone: it opens from here, with or without a signal. The day's data comes from the server or from
// what the app itself kept.
const FILES = [] /*files*/
const CACHE = 'acadimia-' + '' /*version*/

self.addEventListener('install', (event) => event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES))))

self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  ),
)

self.addEventListener('message', (event) => event.data === 'now' && self.skipWaiting())

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  const file = request.mode === 'navigate' && url.pathname === '/' ? '/casca.html' : url.pathname
  if (!FILES.includes(file)) return
  event.respondWith(caches.match(file).then((hit) => hit ?? fetch(request)))
})

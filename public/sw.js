// Offline-first service worker: the app shell and every asset it has loaded
// are cached, so the reader opens and works without a network connection.
const CACHE = 'reader-v3'
// Vite serves assets with `Vary: Origin`; module scripts send an Origin header,
// so cache lookups must ignore Vary or nothing matches offline.
const MATCH = { ignoreVary: true }

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html'])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

// The page sends the URLs it already loaded before the worker took control.
self.addEventListener('message', (e) => {
  if (e.data?.type === 'precache' && Array.isArray(e.data.urls)) {
    e.waitUntil(caches.open(CACHE).then((c) => Promise.all(e.data.urls.map((u) => c.add(u).catch(() => {})))))
  }
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return

  if (req.mode === 'navigate') {
    // Network first for the page, so updates arrive; cached shell when offline.
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('./index.html', copy))
          return res
        })
        .catch(() => caches.match('./index.html', MATCH).then((r) => r || caches.match('./', MATCH))),
    )
    return
  }

  // Book text and its manifest change when chapters are added: network first.
  const path = new URL(req.url).pathname
  if (path.includes('/books/') && /\.(md|json)$/.test(path)) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        })
        .catch(() => caches.match(req, { ...MATCH, ignoreSearch: true })),
    )
    return
  }

  // Hashed assets, fonts and images never change: cache first.
  e.respondWith(
    caches.match(req, MATCH).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})

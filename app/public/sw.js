/*
 * Manna's service worker (the same approach as Might): keeps the app itself on the phone so it opens
 * instantly and offline.
 *   pages    – network first, falling back to the cached app shell when offline
 *   /assets/ – cache first; Vite gives these hashed names, so a cached copy never goes stale
 *   the rest – served from cache and refreshed in the background
 * Requests to other origins (Supabase), /version.json and anything but GET go straight to the network untouched.
 * Bump VERSION to drop every old cache on the next visit.
 */
const VERSION = 'manna-v1'
const SHELL = ['/', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/apple-touch-icon.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  // the app asks this to learn whether a newer copy is out, so it must never come from the cache
  if (url.pathname === '/version.json') return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          // copy now: by the time the cache opens, the page has already read the body
          if (res.ok) {
            const copy = res.clone()
            caches.open(VERSION).then((cache) => cache.put('/', copy))
          }
          return res
        })
        .catch(() => caches.match('/')),
    )
    return
  }

  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(request)
      const fresh = fetch(request).then((res) => {
        if (res.ok) cache.put(request, res.clone())
        return res
      })
      if (url.pathname.startsWith('/assets/')) return cached ?? fresh
      fresh.catch(() => {})
      return cached ?? fresh
    }),
  )
})

// ---------------------------------------------------------------- reminders (push)
// manna-notify (MigraineTracker/supabase/functions/manna-notify) sends { title, body, url, tag }. A newer message
// with the same tag replaces the older one in the tray instead of piling up.
self.addEventListener('push', (event) => {
  let m = {}
  try {
    m = event.data ? event.data.json() : {}
  } catch {
    m = { body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(m.title || 'Manna', {
      body: m.body || '',
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      tag: m.tag || undefined,
      renotify: Boolean(m.tag),
      lang: 'en',
      data: { url: m.url || '/' },
    }),
  )
})

// Tapping a notification brings Manna forward on the page it's about (or opens it).
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const mine = open.find((c) => new URL(c.url).origin === self.location.origin)
      if (mine) {
        await mine.focus()
        if (mine.url !== url && 'navigate' in mine) await mine.navigate(url).catch(() => {})
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})

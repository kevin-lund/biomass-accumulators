// Biomass Accumulators Offline-Resilient Service Worker
// Strategy:
//  - /api/* & Firebase Auth/Firestore: ALWAYS Network-Only (never cached)
//  - Navigation / index.html: Network-First (4s timeout fallback to cached shell so deploys show immediately when online)
//  - /assets/* (Vite content-hashed bundles): Cache-First
//  - /art/* (WebP card, niche, portrait & vault art): Cache-First on demand (never floods slow links with vault upfront)
//  - Google Fonts: Stale-While-Revalidate

const SHELL_CACHE = 'ba-shell-v1';
const ASSETS_CACHE = 'ba-assets-v1';
const ART_CACHE = 'ba-art-v1';
const VALID_CACHES = new Set([SHELL_CACHE, ASSETS_CACHE, ART_CACHE]);
const NAV_TIMEOUT_MS = 4000;

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then(cache => cache.addAll(['/', '/manifest.webmanifest', '/icon.svg']))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys.filter(k => k.startsWith('ba-') && !VALID_CACHES.has(k)).map(k => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const fresh = await fetchWithTimeout(request, NAV_TIMEOUT_MS);
    if (fresh && fresh.ok && fresh.type === 'basic') {
      cache.put('/', fresh.clone()).catch(() => undefined);
    }
    return fresh;
  } catch {
    const cached = (await cache.match('/')) || (await cache.match(request));
    if (cached) return cached;
    return new Response('Offline — open Biomass Accumulators once while online to enable offline Solo play.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;

  const fresh = await fetch(request);
  if (fresh && fresh.ok) {
    cache.put(request, fresh.clone()).catch(() => undefined);
  }
  return fresh;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const networkPromise = fetch(request)
    .then(fresh => {
      if (fresh && (fresh.ok || fresh.type === 'opaque')) {
        cache.put(request, fresh.clone()).catch(() => undefined);
      }
      return fresh;
    })
    .catch(() => null);

  return hit || (await networkPromise) || new Response('', { status: 504 });
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Google Fonts: keep typography crisp offline
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(request, ASSETS_CACHE));
    return;
  }

  // Only intercept same-origin requests; never intercept Firebase/Google Auth/Firestore APIs
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request, ASSETS_CACHE));
    return;
  }

  if (url.pathname.startsWith('/art/')) {
    event.respondWith(cacheFirst(request, ART_CACHE));
    return;
  }

  if (url.pathname === '/manifest.webmanifest' || url.pathname === '/icon.svg') {
    event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
  }
});

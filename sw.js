// Track Survei service worker: lets the app be installed and open its shell without signal.
// Network first for everything (always fresh when online), cache only as a fallback.
// API calls and other hosts are never cached.
const CACHE = 'tsv-shell-v1';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/assets/altimetri-logo.png', '/assets/altimetri-mark.png', '/assets/icon-180.png', '/vendor/leaflet/leaflet.js', '/vendor/leaflet/leaflet.css'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(r).then(res => {
    if (res.ok && res.type === 'basic') { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r.mode === 'navigate' ? '/' : r, cp)); }
    return res;
  }).catch(() => caches.match(r.mode === 'navigate' ? '/' : r).then(m => m || Response.error())));
});

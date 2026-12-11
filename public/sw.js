// Public offline fallback only. Never cache authenticated API responses or order data.
const CACHE = 'laundrytrack-pwa-offline-v1';
const PUBLIC_OFFLINE = ['/offline.html', '/css/pwa.css', '/icons/laundrytrack-192.png'];
self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        await cache.addAll(PUBLIC_OFFLINE.map(url => new Request(url, {cache: 'reload'})));
        await self.skipWaiting();
    })());
});
self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names.filter(name => name.startsWith('laundrytrack-pwa-offline-') && name !== CACHE).map(name => caches.delete(name)));
        await self.clients.claim();
    })());
});
self.addEventListener('fetch', event => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin) return;
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;
    if (request.mode === 'navigate') {
        event.respondWith((async () => {
            try { return await fetch(request, {cache: 'no-store'}); }
            catch { return (await caches.match('/offline.html', {cacheName: CACHE})) || Response.error(); }
        })());
    } else if (PUBLIC_OFFLINE.includes(url.pathname) && !url.search) {
        event.respondWith((async () => {
            try { return await fetch(request); }
            catch { return (await caches.match(request, {cacheName: CACHE})) || Response.error(); }
        })());
    }
});

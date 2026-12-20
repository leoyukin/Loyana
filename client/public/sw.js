// Minimal network-first Service Worker for Loyana PWA installability.
// Intentionally never caches /api, /socket.io, /neko, /whip, or /uploads
// so real-time chat, voice, streams, and auth always stay fresh.

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    if (
        url.pathname.startsWith('/api/') ||
        url.pathname.startsWith('/socket.io/') ||
        url.pathname.startsWith('/neko/') ||
        url.pathname.startsWith('/whip/') ||
        url.pathname.startsWith('/uploads/')
    ) {
        return;
    }

    // Pass through to network; if completely offline on a page load, show a clean fallback.
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request).catch(
                () =>
                    new Response(
                        '<!doctype html><meta charset="utf-8"><title>Loyana — Offline</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0d0f18;color:#c8d0ec;font-family:monospace;text-align:center"><div><h2 style="margin:0 0 8px">loyana // offline</h2><p style="opacity:.75;margin:0">Reconnect to the internet and reload.</p></div></body>',
                        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
                    )
            )
        );
    }
});

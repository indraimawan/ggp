self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // Let cross-origin CDN & Supabase requests bypass the service worker for zero hop overhead
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;
  // Always fetch live from origin so HTML, config, and data stay fresh
  event.respondWith(fetch(event.request));
});

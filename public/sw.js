self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Always fetch live from network so Supabase data and config are never stale
  if (event.request.method !== 'GET') return;
  event.respondWith(fetch(event.request));
});

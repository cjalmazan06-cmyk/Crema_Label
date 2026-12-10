// Offline cache. Bump VERSION whenever you change a file.
const VERSION = 'crema-labels-v7';
const FILES = ['./','index.html','app.css','label.js','printer.js','barcode.js','qr.js','app.js','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('crema-labels-') && k !== VERSION).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch:true }).then(r => r || fetch(e.request)));
});

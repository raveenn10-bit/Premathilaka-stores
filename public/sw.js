// Caches build assets, icons and site photographs only. API responses, pages and receipts always come from the network,
// and nothing is queued or replayed: a sale is either confirmed by the server or it did not happen.
const CACHE = "ps-static-v2";
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/offline.html", "/icons/icon-192.png"])).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (e.request.mode === "navigate") return e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
  if (!/^\/(_next\/static|icons|images|fonts)\//.test(u.pathname)) return;
  e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })));
});

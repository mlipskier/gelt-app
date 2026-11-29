// Keeps the app's own files on the phone so it opens instantly, even with no signal.
// Purchases never go through here: they go straight to the Google script.
const CACHE = 'yiddishe-gelt-v4';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Show the saved copy right away, fetch a fresh copy, and if the app itself changed, tell the page so it can reload.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const nav = req.mode === 'navigate';
  const key = nav ? './index.html' : req;
  let done;
  e.waitUntil(new Promise(res => { done = res; }));   // keep the helper awake until the fresh copy is checked
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(key);
    const hitCopy = hit && hit.clone();   // its own copy to compare, since the screen uses the original
    const fresh = fetch(nav ? new Request('./index.html', { cache: 'no-cache' }) : req).then(async r => {
      if (r && r.ok) {
        if (nav && hit) {
          const [a, b] = await Promise.all([hitCopy.text(), r.clone().text()]);
          if (a !== b) {
            await c.put(key, r.clone());
            await c.put('./__updated', new Response(String(Date.now())));   // the page checks this when it opens
            const all = await self.clients.matchAll({ type: 'window' });
            all.forEach(cl => cl.postMessage({ type: 'updated' }));
            return r;
          }
        }
        c.put(key, r.clone());
      }
      return r;
    }).catch(() => hit).finally(() => done());
    return hit || fresh;
  }));
});

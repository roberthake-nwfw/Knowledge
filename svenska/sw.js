/* Svenska på Resa: alles für offline vorhalten.
   Bei Änderungen an Seite oder Code: VERSION hochzählen.
   AUDIO nur hochzählen, wenn sich Aufnahmen geändert haben (sonst lädt jedes Gerät 50 MB neu). */
const VERSION = 'svenska-v1';
const AUDIO = 'svenska-audio-1';
const FONTS = 'svenska-fonts';
const KEEP = [VERSION, AUDIO, FONTS];

const listP = () => fetch('./sw-files.json', { cache: 'no-cache' }).then((r) => r.json());
const isAudio = (u) => u.includes('/audio/') && u.endsWith('.mp3');

self.addEventListener('install', (e) => {
  e.waitUntil(listP()
    .then((all) => caches.open(VERSION).then((c) => c.addAll(all.filter((u) => !isAudio(u)))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('svenska-') && !KEEP.includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
    .then(() => fill()));
});

/* Aufnahmen nach und nach in den Speicher legen, vier gleichzeitig. Was schon da ist, wird übersprungen. */
let filling = null;
function fill() {
  if (filling) return filling;
  filling = (async () => {
    const c = await caches.open(AUDIO);
    const have = new Set((await c.keys()).map((r) => new URL(r.url).pathname));
    const todo = (await listP()).filter(isAudio).map((u) => new URL(u, self.registration.scope).href)
      .filter((u) => !have.has(new URL(u).pathname));
    const worker = async () => {
      while (todo.length) {
        const u = todo.shift();
        try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch (err) {}
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  })().finally(() => { filling = null; });
  return filling;
}
self.addEventListener('message', (e) => { if (e.data === 'fill') e.waitUntil(fill()); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    /* Seite: erst Netz, damit Updates ankommen, ohne Netz aus dem Speicher */
    if (req.mode === 'navigate') {
      e.respondWith(fetch(req)
        .then((r) => { const cp = r.clone(); caches.open(VERSION).then((c) => c.put('./index.html', cp)); return r; })
        .catch(() => caches.match('./index.html')));
      return;
    }
    /* Alles andere: erst Speicher, sonst Netz. Aufnahmen landen dabei gleich im Speicher. */
    e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((r) => {
      if (r.ok && isAudio(url.pathname)) { const cp = r.clone(); caches.open(AUDIO).then((c) => c.put(req.url, cp)); }
      return r;
    })));
    return;
  }

  /* Schrift Nunito: aus dem Speicher, im Hintergrund auffrischen */
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then((c) => c.match(req).then((hit) => {
      const net = fetch(req).then((r) => { c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    })));
  }
});

/* Nidan Lernhub: alles für offline vorhalten. Bei Inhaltsänderung VERSION hochzählen. */
const VERSION = 'nidan-v1';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-32.png',
  "./audio/a1-grundlagen.mp3",
  "./audio/p7-listen.mp3",
  "./audio/s02.mp3",
  "./audio/s03.mp3",
  "./audio/s04b.mp3",
  "./audio/s05.mp3",
  "./audio/s06.mp3",
  "./audio/s07.mp3",
  "./audio/s08.mp3",
  "./audio/s09.mp3",
  "./audio/s10.mp3",
  "./audio/s11.mp3",
  "./audio/s12.mp3",
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nidan-') && k !== VERSION && k !== VERSION + "-fonts").map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* Audio: iPhone fragt Teilstücke (Range) an, die beantworten wir aus dem Cache */
async function ranged(req) {
  const c = await caches.open(VERSION);
  let res = await c.match(req.url, {ignoreSearch: true});
  if (!res) { res = await fetch(req.url); if (res.ok) c.put(req.url, res.clone()); }
  const range = req.headers.get('range');
  if (!range || !res.ok) return res;
  const buf = await res.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  let start = m[1] ? parseInt(m[1], 10) : 0;
  let end = m[2] ? parseInt(m[2], 10) : buf.byteLength - 1;
  if (!m[1] && m[2]) { start = buf.byteLength - parseInt(m[2], 10); end = buf.byteLength - 1; }
  end = Math.min(end, buf.byteLength - 1);
  return new Response(buf.slice(start, end + 1), {status: 206, headers: {
    'Content-Type': 'audio/mpeg', 'Content-Length': String(end - start + 1),
    'Content-Range': 'bytes ' + start + '-' + end + '/' + buf.byteLength, 'Accept-Ranges': 'bytes'}});
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin && url.pathname.endsWith('.mp3')) { e.respondWith(ranged(req)); return; }
  if (url.origin === location.origin) {
    /* Seite: erst Netz (damit Updates ankommen), sonst Cache */
    if (req.mode === 'navigate') {
      e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put('./index.html', cp)); return r; })
        .catch(() => caches.match('./index.html')));
      return;
    }
    e.respondWith(caches.match(req, {ignoreSearch: true}).then(r => r || fetch(req)));
    return;
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(VERSION + '-fonts').then(c => c.match(req).then(hit => {
      const net = fetch(req).then(r => { c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    })));
  }
});

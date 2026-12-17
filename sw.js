const CACHE = 'aistudio-v21';
const SHELL = ['./','./index.html','./fase4.js','./fase5.js','./fase6.js','./fase7.js','./tema.js','./mewah.js','./fase9.js','./manifest.webmanifest','./icon-192.png','./icon-512.png','./studio3d.js','./studiocerita.js','./fotopro.js','./studiojualan.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('aistudio-') && n!==CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if(r.method!=='GET' || !u.protocol.startsWith('http') || u.hostname==='generativelanguage.googleapis.com') return;
  const save = res => { if(res.ok){ const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; };
  e.respondWith(u.origin===location.origin
    ? fetch(r).then(save).catch(() => caches.match(r, {ignoreSearch:true}))
    : caches.match(r).then(hit => hit || fetch(r).then(save)));
});

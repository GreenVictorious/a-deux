/* Garde l'application hors ligne. Les données du carnet n'y passent jamais : elles restent dans la base locale de l'app. */
const VERSION = 'a-deux-/*VERSION*/';
const FICHIERS = /*FICHIERS*/[];
const ici = new URL('./', self.location).href;
const remplir = () => caches.open(VERSION).then((c) => c.addAll(FICHIERS.map((f) => new Request(ici + f, { cache: 'reload' }))));
self.addEventListener('install', (e) => e.waitUntil(remplir()));
self.addEventListener('message', (e) => { if (e.data === 'prendre-la-suite') self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('a-deux-') && k !== VERSION) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(ici)) return;
  // Un partage reçu d'une autre application reste sur l'appareil : la page gardée s'ouvre, rien ne part vers l'hébergeur.
  if (e.request.mode === 'navigate' && u.search.includes('partage_')) { e.respondWith(caches.match(ici, { ignoreVary: true }).then((r) => r ?? fetch(ici))); return; }
  // L'adresse peut être partagée avec d'autres sites : si l'un d'eux a vidé nos fichiers, on les remet à la prochaine ouverture.
  if (e.request.mode === 'navigate') { e.waitUntil(caches.has(VERSION).then((la) => la || remplir()).catch(() => undefined)); e.respondWith(fetch(e.request).catch(() => caches.match(ici, { ignoreVary: true }))); return; }
  e.respondWith(caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((r) => r ?? fetch(e.request)));
});

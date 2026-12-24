// Service worker de Lunea. scripts/build-pwa.mjs remplit VERSION et FILES après l'export.
// Seuls les fichiers de cette liste entrent en cache. Aucune réponse n'y est ajoutée pendant l'usage :
// ni /api/, ni erreur, ni redirection, ni donnée du journal.
importScripts('/sw-reminders.js?v=__REMINDERS__');

(() => {
  const VERSION = '__VERSION__';
  const FILES = [/* __FILES__ */]; // [adresse, empreinte sha256]
  const PREFIX = 'lunea-app-', CACHE = PREFIX + VERSION, PAGE = '/app/';
  const listed = new Set(FILES.map(([url]) => url));

  async function download(url, integrity) {
    const get = cache => fetch(new Request(url, { cache, integrity, credentials: 'same-origin', redirect: 'error' }));
    const accept = response => {
      if (!response.ok || response.redirected) throw new Error(`Fichier refusé : ${url} (${response.status})`);
      return response;
    };
    // Un fichier haché déjà reçu par la page peut resservir. L'empreinte écarte une copie abîmée ou d'une autre version.
    if (url !== PAGE) try { return accept(await get('default')); } catch { /* Second essai sans le cache du navigateur. */ }
    return accept(await get('reload'));
  }

  // Tout ou rien : un seul échec annule l'installation et la version en place continue de servir.
  // Les fichiers déjà vérifiés restent dans le cache de cette version, l'essai suivant reprend donc là où il s'est arrêté.
  self.addEventListener('install', event => event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const results = await Promise.allSettled(FILES.map(async ([url, integrity]) => {
      if (!await cache.match(url)) await cache.put(url, await download(url, integrity));
    }));
    const failure = results.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
  })()));

  self.addEventListener('activate', event => event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    // Au premier passage, la page ouverte profite aussitôt du hors ligne. Cela ne recharge rien.
    await self.clients.claim();
  })()));

  // Jamais de skipWaiting sans ce message, envoyé quand la personne touche « Mettre à jour ».
  self.addEventListener('message', event => {
    if (event.data?.type === 'appliquer') event.waitUntil(self.skipWaiting());
  });

  const stored = async (url, request) => (await (await caches.open(CACHE)).match(url, { ignoreVary: true })) ?? fetch(request);

  self.addEventListener('fetch', event => {
    const { request } = event, url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
    if (request.mode === 'navigate') {
      if (url.pathname === '/app' || url.pathname.startsWith(PAGE)) event.respondWith(stored(PAGE, request));
      // La présentation n'est pas conservée : hors connexion, son adresse mène à l'app.
      else if (url.pathname === '/') event.respondWith(fetch(request).catch(() => Response.redirect(PAGE)));
    } else if (listed.has(url.pathname)) event.respondWith(stored(url.pathname, request));
  });
})();

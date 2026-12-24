// Rappels approximatifs de Lunea, chargé par sw.js. N'a d'effet que si le navigateur propose periodicsync.
// Il ne lit que la base « lunea-rappels » (dates et textes neutres), jamais le journal.
// Noms et format communs avec src/features/reminders/notifications.ts.
(() => {
  const TAG = 'lunea-rappels', DATABASE = 'lunea-rappels', PLANNED = 'echeances', NOTIFIED = 'notifiees';
  const PAGE = '/app/', MAX_AGE = 24 * 3600 * 1000, MAX_SHOWN = 3;

  // Rend null si la page n'a rien préparé : la base n'est jamais créée ici.
  const open = () => new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    let missing = false;
    request.onupgradeneeded = () => { missing = true; request.transaction.abort(); };
    request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
    request.onerror = event => { event.preventDefault(); if (missing) resolve(null); else reject(request.error); };
  });
  const transact = (database, run) => new Promise((resolve, reject) => {
    const transaction = database.transaction([PLANNED, NOTIFIED], 'readwrite');
    const result = run(transaction.objectStore(PLANNED), transaction.objectStore(NOTIFIED));
    transaction.oncomplete = () => resolve(result.result);
    transaction.onabort = () => reject(transaction.error);
  });

  async function remind() {
    if (self.Notification?.permission !== 'granted') return;
    // Une fenêtre visible affiche elle-même ses rappels.
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.some(client => client.visibilityState === 'visible')) return;
    const database = await open();
    if (!database) return;
    try {
      const now = Date.now();
      // Retirer et marquer avant d'afficher : ni une seconde synchronisation ni la page ne les répètent.
      const recent = due => due.filter(({ at }) => at > now - MAX_AGE).slice(-MAX_SHOWN);
      const due = await transact(database, (planned, notified) => {
        const range = IDBKeyRange.upperBound(now), request = planned.getAll(range);
        request.onsuccess = () => {
          for (const { at } of recent(request.result)) notified.put({ at });
          planned.delete(range);
        };
        return request;
      });
      for (const { at, text } of recent(due)) {
        try { await self.registration.showNotification(text, { tag: `${TAG}-${at}`, timestamp: at, lang: 'fr' }); }
        // Non affiché : la page le montrera à la prochaine ouverture.
        catch { await transact(database, (planned, notified) => notified.delete(at)); }
      }
    } finally { database.close(); }
  }

  self.addEventListener('periodicsync', event => { if (event.tag === TAG) event.waitUntil(remind()); });
  self.addEventListener('notificationclick', event => {
    if (!event.notification.tag.startsWith(TAG)) return;
    event.notification.close();
    event.waitUntil((async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const page = windows.find(client => new URL(client.url).pathname.startsWith(PAGE));
      await (page ? page.focus() : self.clients.openWindow(PAGE));
    })());
  });
})();

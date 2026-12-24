import type { Scheduled } from './due';

/**
 * Best-effort notifications while Lunea is closed, where the browser offers Periodic Background Sync.
 * Only features are tested. Everywhere else, iPhone included, nothing is asked, written or registered.
 * public/sw-reminders.js reads what is written here: keep the names in step.
 */
const TAG = 'lunea-rappels', DATABASE = 'lunea-rappels', PLANNED = 'echeances', NOTIFIED = 'notifiees';
const MIN_INTERVAL = 12 * 3_600_000;

interface PeriodicSync {
  register(tag: string, options: { minInterval: number }): Promise<void>;
  unregister(tag: string): Promise<void>;
  getTags(): Promise<string[]>;
}
type Registration = ServiceWorkerRegistration & { periodicSync: PeriodicSync };
export type NotificationState = 'unsupported' | 'off' | 'denied' | 'on';

async function supported(): Promise<Registration | null> {
  try {
    if (!('serviceWorker' in navigator) || typeof Notification === 'undefined') return null;
    const registration = await navigator.serviceWorker.getRegistration();
    return registration && 'periodicSync' in registration ? registration as Registration : null;
  } catch { return null; }
}
export async function notificationState(): Promise<NotificationState> {
  const registration = await supported();
  if (!registration) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try { return Notification.permission === 'granted' && (await registration.periodicSync.getTags()).includes(TAG) ? 'on' : 'off'; }
  catch { return 'unsupported'; }
}

/** Call only from a gesture. 'refused' also covers a browser that keeps this for installed applications. */
export async function registerNotifications(): Promise<'on' | 'denied' | 'refused'> {
  const registration = await supported();
  if (!registration) return 'refused';
  if (await Notification.requestPermission() !== 'granted') return 'denied';
  try { await registration.periodicSync.register(TAG, { minInterval: MIN_INTERVAL }); return 'on'; }
  catch { return 'refused'; }
}
export async function unregisterNotifications(): Promise<void> {
  const registration = await supported();
  if (!registration) return;
  // Each step matters on its own: a refusal must not keep the schedule on the device.
  const steps = await Promise.allSettled([
    registration.periodicSync.unregister(TAG),
    registration.getNotifications().then(shown => shown.forEach(notification => notification.close())),
    new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(DATABASE);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    }),
  ]);
  const failure = steps.find(step => step.status === 'rejected');
  if (failure) throw failure.reason;
}

/** Replaces the whole schedule and returns the moments already notified, in one transaction shared with the service worker. */
export async function exchangeSchedule(planned: Scheduled[]): Promise<Set<number>> {
  if (await notificationState() !== 'on') return new Set();
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => { for (const name of [PLANNED, NOTIFIED]) request.result.createObjectStore(name, { keyPath: 'at' }); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  database.onversionchange = () => database.close();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction([PLANNED, NOTIFIED], 'readwrite');
      const store = transaction.objectStore(PLANNED), notified = transaction.objectStore(NOTIFIED), known = notified.getAllKeys();
      known.onsuccess = () => { notified.clear(); };
      store.clear();
      for (const { at, text } of planned) store.put({ at, text });
      transaction.oncomplete = () => resolve(new Set(known.result as number[]));
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { database.close(); }
}

import { useSyncExternalStore } from 'react';

/**
 * available: a new version is downloaded and waits for the person.
 * applying: the person accepted, the page is about to reload.
 * reload: another window applied the update, this one still runs the previous version.
 */
export type UpdateState = 'current' | 'available' | 'applying' | 'reload';

const checkInterval = 60 * 60 * 1000;
const listeners = new Set<() => void>();
let state: UpdateState = 'current', registration: ServiceWorkerRegistration | undefined, lastCheck = 0, controlled = false, blocked = false;

function set(next: UpdateState) {
  if (next === state) return;
  state = next;
  listeners.forEach(listener => listener());
}
function refresh() {
  if (state === 'applying' || state === 'reload') return;
  // Without an active version, the waiting one is the first installation, not an update.
  set(registration?.waiting && registration.active ? 'available' : 'current');
}
function follow(worker: ServiceWorker | null) {
  worker?.addEventListener('statechange', refresh);
}
async function check() {
  if (Date.now() - lastCheck < checkInterval && registration?.active) return;
  lastCheck = Date.now();
  try {
    // Registering again also retries a first installation that was interrupted.
    const current = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    if (current !== registration) {
      registration = current;
      current.addEventListener('updatefound', () => follow(current.installing));
      follow(current.installing);
    } else if (current.active) await current.update();
    refresh();
  } catch { lastCheck = 0; /* Offline or refused: the next return to the app retries. */ }
}

/** Starts the offline copy and the search for updates. Never reloads the page by itself. */
export function startUpdates() {
  if (!('serviceWorker' in navigator)) return;
  controlled = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Something typed since the tap: wait for it to be saved.
    if (state === 'applying' && !blocked) location.reload();
    else if (state === 'applying') set('reload');
    else if (controlled) set('reload');
    controlled = true;
  });
  addEventListener('online', () => void check());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void check(); });
  void check();
}

export function blockReload(value: boolean) { blocked = value; }
export const updateState = () => state;
export function onUpdateState(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
/** Call only from a gesture, once the draft is saved: the page reloads. */
export function appliquer() {
  if (state === 'reload') { location.reload(); return; }
  const waiting = registration?.waiting;
  if (state !== 'available' || !waiting) return;
  set('applying');
  waiting.postMessage({ type: 'appliquer' });
}
export const useUpdateState = () => useSyncExternalStore(onUpdateState, updateState);

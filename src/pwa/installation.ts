import { useSyncExternalStore } from 'react';

interface InstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
const listeners = new Set<() => void>();
let pending: InstallPromptEvent | null = null;
const set = (event: InstallPromptEvent | null) => { pending = event; listeners.forEach(listener => listener()); };

/** Must run before the browser offers the installation, hence at startup. */
export function watchInstallation() {
  addEventListener('beforeinstallprompt', event => { event.preventDefault(); set(event as InstallPromptEvent); });
  addEventListener('appinstalled', () => set(null));
}
/** Opens the browser's own dialog. A prompt can be used only once. */
export async function promptInstallation(): Promise<boolean> {
  const event = pending;
  if (!event) return false;
  set(null);
  await event.prompt();
  return (await event.userChoice).outcome === 'accepted';
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useCanPromptInstallation = () => useSyncExternalStore(subscribe, () => !!pending);

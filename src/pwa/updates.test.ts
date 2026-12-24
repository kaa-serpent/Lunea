import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());
async function start() {
  vi.resetModules();
  const listeners: Record<string, () => void> = {}, reload = vi.fn();
  const registration = { active: {}, waiting: { postMessage: vi.fn() }, addEventListener: () => undefined, update: async () => undefined };
  vi.stubGlobal('navigator', { serviceWorker: { controller: {}, register: async () => registration, addEventListener: (name: string, run: () => void) => { listeners[name] = run; } } });
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => undefined });
  vi.stubGlobal('addEventListener', () => undefined);
  vi.stubGlobal('location', { reload });
  const updates = await import('./updates');
  updates.startUpdates();
  await vi.waitFor(() => expect(updates.updateState()).toBe('available'));
  return { updates, reload, activated: () => listeners.controllerchange() };
}

it('recharge après l’accord de la personne', async () => {
  const { updates, reload, activated } = await start();
  updates.appliquer(); activated();
  expect(reload).toHaveBeenCalledOnce();
});
it('ne recharge pas sur une saisie commencée entre-temps', async () => {
  const { updates, reload, activated } = await start();
  updates.appliquer(); updates.blockReload(true); activated();
  expect(reload).not.toHaveBeenCalled();
  expect(updates.updateState()).toBe('reload');
});

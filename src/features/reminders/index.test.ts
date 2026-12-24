import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../contracts';

const SEEN = 'lunea.rappels.vus';
const daily = { ...DEFAULT_SETTINGS, reminderEnabled: true, reminderHour: 8, reminderMinute: 0 };
let stored: Map<string, string>;
beforeEach(() => {
  stored = new Map();
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => { stored.set(key, value); }, removeItem: (key: string) => { stored.delete(key); } });
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => undefined });
  vi.resetModules();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
/** A new module is a new opening of the application. */
const open = async (time: string) => { vi.setSystemTime(new Date(time)); vi.resetModules(); return import('./index'); };

it('montre les rappels échus une fois, d’une ouverture à l’autre', async () => {
  const first = await open('2026-03-04T09:00:00');
  expect(await first.syncReminders(daily, [])).toBe(true);
  expect(first.currentMessages()).toEqual({});
  const second = await open('2026-03-05T09:00:00');
  await second.syncReminders(daily, []);
  expect(second.currentMessages().personal).toBe('Rappel personnel prévu aujourd’hui à 08:00.');
  const third = await open('2026-03-05T09:01:00');
  await third.syncReminders(daily, []);
  expect(third.currentMessages()).toEqual({});
});

it('ne traite pas comme en retard un rappel activé après son heure', async () => {
  const app = await open('2026-03-05T07:00:00');
  await app.syncReminders(DEFAULT_SETTINGS, []);
  expect(stored.size).toBe(0);
  vi.setSystemTime(new Date('2026-03-05T09:00:00'));
  await app.syncReminders(daily, []);
  expect(app.currentMessages()).toEqual({});
  await vi.advanceTimersByTimeAsync(24 * 3_600_000);
  expect(app.currentMessages().personal).toContain('à 08:00');
});

it('devient général dès que le journal est protégé, même pour un message déjà affiché', async () => {
  stored.set(SEEN, String(+new Date('2026-03-04T09:00:00')));
  const app = await open('2026-03-05T09:00:00');
  await app.syncReminders(daily, []);
  await app.syncReminders(daily, [], { locked: true });
  expect(app.currentMessages()).toEqual({ personal: 'Vous avez un rappel.' });
});

it('ignore une date abîmée ou future, et oublie tout à l’effacement', async () => {
  for (const damaged of ['abc', String(+new Date('2030-01-01'))]) {
    stored.set(SEEN, damaged);
    const app = await open('2026-03-05T09:00:00');
    await app.syncReminders(daily, []);
    expect(app.currentMessages()).toEqual({});
  }
  stored.set(SEEN, String(+new Date('2026-03-04T09:00:00')));
  const app = await open('2026-03-05T09:00:00');
  const running = app.syncReminders(daily, []);
  await app.clearReminders();
  await running;
  expect(app.currentMessages()).toEqual({});
  expect(stored.size).toBe(0);
  await app.syncReminders(DEFAULT_SETTINGS, []);
  expect(stored.size).toBe(0);
  await vi.advanceTimersByTimeAsync(48 * 3_600_000);
  expect(app.currentMessages()).toEqual({});
});

it('ne perd aucun rappel pendant le verrouillage', async () => {
  const app = await open('2026-03-04T07:00:00');
  await app.syncReminders(daily, [], { locked: true });
  app.suspendReminders();
  await vi.advanceTimersByTimeAsync(2 * 3_600_000);
  expect(app.currentMessages()).toEqual({});
  await app.syncReminders(daily, [], { locked: true });
  expect(app.currentMessages().personal).toBe('Vous avez un rappel.');
  app.suspendReminders();
  expect(app.currentMessages().personal).toBe('Vous avez un rappel.');
});

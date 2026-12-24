import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StorageError } from '../../storage/errors';
import { forgetDevicePreferences, relockDelay, relockDue, rememberTheme, rememberedTheme, setRelockDelay } from './device';
import { messageOf } from './messages';

const values = new Map<string, string>();
beforeEach(() => vi.stubGlobal('localStorage', {
  getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); },
}));
afterEach(() => { values.clear(); vi.unstubAllGlobals(); });

it('verrouille tout de suite par défaut, sinon après le délai, et si l’horloge recule', () => {
  expect(relockDue(1000, 1000, 0)).toBe(true);
  expect(relockDue(1000, 60_999, 1)).toBe(false);
  expect(relockDue(1000, 61_000, 1)).toBe(true);
  expect(relockDue(1000, 999, 5)).toBe(true);
});
it('retient les préférences utiles avant l’ouverture, puis les oublie', () => {
  expect([relockDelay(), rememberedTheme()]).toEqual([0, 'light']);
  setRelockDelay(5); rememberTheme('dark');
  expect([relockDelay(), rememberedTheme()]).toEqual([5, 'dark']);
  forgetDevicePreferences();
  expect(values.size).toBe(0);
  values.set('lunea.verrou.delai', '999');
  expect(relockDelay()).toBe(0);
});
it('reste sûr si le navigateur bloque ce stockage', () => {
  vi.stubGlobal('localStorage', undefined);
  setRelockDelay(5);
  expect([relockDelay(), rememberedTheme()]).toEqual([0, 'light']);
});
it('ne montre pas les messages techniques du navigateur', () => {
  expect(messageOf(new StorageError('quota'))).toContain('espace de stockage');
  expect(messageOf(new TypeError('x is undefined'))).toBe(new StorageError('failed').message);
  expect(messageOf('texte')).toBe(new StorageError('failed').message);
});

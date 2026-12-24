import type { PortableSettings } from '../../contracts';

// Needed before the journal can be read, hence outside it. Nothing about the cycle goes here.
const DELAY = 'lunea.verrou.delai', THEME = 'lunea.apparence';
type ThemeName = NonNullable<PortableSettings['theme']>;
/** Minutes in the background before the phrase is asked again. */
export const relockDelays = [0, 1, 5] as const;
export type RelockDelay = typeof relockDelays[number];

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string | null) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* The default applies next time. */ }
};

export const relockDelay = (): RelockDelay => relockDelays.find(delay => String(delay) === read(DELAY)) ?? 0;
export const setRelockDelay = (delay: RelockDelay) => write(DELAY, delay ? String(delay) : null);
/** A clock set back counts as elapsed: when in doubt, lock. */
export const relockDue = (hiddenAt: number, now: number, delay: RelockDelay) => now < hiddenAt || now - hiddenAt >= delay * 60_000;

/** Lets the lock screen keep the chosen appearance. */
export const rememberedTheme = (): ThemeName => (['plum', 'dark', 'system'] as const).find(theme => theme === read(THEME)) ?? 'light';
export const rememberTheme = (theme: ThemeName) => write(THEME, theme === 'light' ? null : theme);
export const forgetDevicePreferences = () => { write(DELAY, null); write(THEME, null); };

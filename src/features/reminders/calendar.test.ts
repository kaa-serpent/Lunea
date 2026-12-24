import { afterEach, beforeEach, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type PortableSettings } from '../../contracts';
import { escapeText, fold, remindersCalendar } from './calendar';

const zone = process.env.TZ;
beforeEach(() => { process.env.TZ = 'Europe/Paris'; });
afterEach(() => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; });
const settings = (changes: Partial<PortableSettings>) => ({ ...DEFAULT_SETTINGS, ...changes });
const now = new Date('2026-03-05T08:00:00Z');
const unfold = (text: string) => text.replace(/\r\n /g, '').split('\r\n');
const values = (text: string | null, name: string) => unfold(text!).filter(line => line.startsWith(name)).map(line => line.slice(line.indexOf(':') + 1));
const full = settings({ reminderEnabled: true, encouragementsEnabled: true, alerts: { monthly: '09:45', pill: '08:15', appointment: '2026-03-31T10:00' },
  routines: [{ kind: 'medicine', time: '07:30', weekdays: [3, 7] }, { kind: 'pill', time: '20:00', weekdays: [1, 2, 3, 4, 5, 6, 7] }] });

it('décrit chaque récurrence à l’heure locale', () => {
  process.env.TZ = 'Europe/Paris';
  const text = remindersCalendar(full, [], now, 'Europe/Paris');
  expect(unfold(text!).filter(line => line.startsWith('DTSTART;'))).toEqual(['20260305T200000', '20260306T081500', '20260401T094500', '20260331T100000', '20260307T073000', '20260305T200000']
    .map(value => 'DTSTART;TZID=Europe/Paris:' + value));
  expect(values(text, 'RRULE')).toEqual(['FREQ=DAILY', 'FREQ=DAILY', 'FREQ=MONTHLY;BYMONTHDAY=1', 'FREQ=WEEKLY;BYDAY=TU,SA', 'FREQ=DAILY']);
  expect(values(text, 'TRIGGER')).toHaveLength(6);
});

it('ne révèle ni le sujet ni l’application', () => {
  const text = remindersCalendar(full, [], now, 'Europe/Paris')!;
  expect(new Set(values(text, 'SUMMARY'))).toEqual(new Set(['Rappel']));
  expect(text).not.toMatch(/lunea|pil|contracep|medic|médic|trait|r[eè]gle|cycle|sympt|period|rendez|sant/i);
});

it('garde les mêmes identifiants, avec une séquence croissante', () => {
  const first = remindersCalendar(full, [], now, 'Europe/Paris'), later = new Date(+now + 3 * 86_400_000);
  const moved = remindersCalendar({ ...full, alerts: { ...full.alerts, pill: '09:00' } }, [], later, 'Europe/Paris');
  expect(values(moved, 'UID')).toEqual(values(first, 'UID'));
  expect(new Set(values(first, 'UID')).size).toBe(6);
  expect(Number(values(moved, 'SEQUENCE')[0])).toBeGreaterThan(Number(values(first, 'SEQUENCE')[0]));
  // Removing another schedule must not change the identifier of the one that stays.
  expect(values(remindersCalendar({ ...full, routines: full.routines!.slice(1) }, [], now, 'Europe/Paris'), 'UID')).toContain('rappel-2000-tous@rappels.invalid');
});

it('décrit les changements d’heure du fuseau', () => {
  const daily = settings({ reminderEnabled: true });
  const paris = unfold(remindersCalendar(daily, [], now, 'Europe/Paris')!).join('\n');
  expect(paris).toMatch(/BEGIN:DAYLIGHT\nDTSTART:20250330T020000\nTZOFFSETFROM:\+0100\nTZOFFSETTO:\+0200\nRDATE:20260329T020000,20270328T020000/);
  expect(paris).toMatch(/BEGIN:STANDARD\nDTSTART:20251026T030000\nTZOFFSETFROM:\+0200\nTZOFFSETTO:\+0100\nRDATE:20261025T030000/);
  const sydney = unfold(remindersCalendar(daily, [], now, 'Australia/Sydney')!).join('\n');
  expect(sydney).toMatch(/BEGIN:STANDARD\nDTSTART:20250406T030000\nTZOFFSETFROM:\+1100\nTZOFFSETTO:\+1000/);
  const reunion = remindersCalendar(daily, [], now, 'Indian/Reunion')!;
  expect(reunion).toContain('TZOFFSETTO:+0400');
  expect(reunion).not.toContain('DAYLIGHT');
  expect(remindersCalendar(daily, [], now, 'America/St_Johns')).toContain('TZOFFSETTO:-0330');
});

it('échappe et plie selon la RFC 5545', () => {
  expect(escapeText('a\\b;c,d\r\ne\nf')).toBe('a\\\\b\\;c\\,d\\ne\\nf');
  const long = 'SUMMARY:' + 'é🌙'.repeat(40), folded = fold(long);
  expect(folded.split('\r\n').every(line => new TextEncoder().encode(line).length <= 75)).toBe(true);
  expect(folded.replace(/\r\n /g, '')).toBe(long);
  const text = remindersCalendar(full, [], now, 'Europe/Paris')!;
  expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
  expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  expect(text.split('\r\n').every(line => line.length <= 75)).toBe(true);
});

it('ne crée pas de fichier sans rappel à venir', () => {
  expect(remindersCalendar(settings({ encouragementsEnabled: true }), [], now, 'Europe/Paris')).toBeNull();
  expect(remindersCalendar(settings({ alerts: { appointment: '2026-03-01T10:00' } }), [], now, 'Europe/Paris')).toBeNull();
});

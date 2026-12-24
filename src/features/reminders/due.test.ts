import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type PortableSettings } from '../../contracts';
import { demoSnapshot } from '../insights/demo';
import { dueSince, GENERAL_TEXT, occurrences, schedule } from './due';
import { comfort, everyday } from './messages';

const zone = process.env.TZ;
beforeEach(() => { process.env.TZ = 'Europe/Paris'; });
afterEach(() => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; });
const at = (text: string) => new Date(text);
const settings = (changes: Partial<PortableSettings>) => ({ ...DEFAULT_SETTINGS, ...changes });
const daily = settings({ reminderEnabled: true, reminderHour: 8, reminderMinute: 15 });

describe('récurrences', () => {
  it('garde l’heure locale quand l’heure change', () => {
    const spring = occurrences({ key: 'daily', hour: 8, minute: 0 }, at('2026-03-27T12:00:00'), at('2026-03-30T12:00:00'));
    expect(spring.map(d => d.toISOString())).toEqual(['2026-03-28T07:00:00.000Z', '2026-03-29T06:00:00.000Z', '2026-03-30T06:00:00.000Z']);
    const autumn = occurrences({ key: 'daily', hour: 2, minute: 30 }, at('2026-10-24T12:00:00'), at('2026-10-26T12:00:00'));
    expect(autumn).toHaveLength(2);
    expect(occurrences({ key: 'daily', hour: 2, minute: 30 }, at('2026-03-28T12:00:00'), at('2026-03-29T12:00:00'))).toHaveLength(1);
  });
  it('respecte les jours choisis, le premier du mois et les bornes', () => {
    const days = (moments: Date[]) => moments.map(d => d.getDate());
    expect(days(occurrences({ key: 'pill', hour: 9, minute: 0, weekday: 1 }, at('2026-03-01T00:00:00'), at('2026-03-15T09:00:00')))).toEqual([1, 8, 15]);
    expect(days(occurrences({ key: 'monthly', hour: 9, minute: 0 }, at('2026-03-01T09:00:00'), at('2026-05-02T00:00:00')))).toEqual([1, 1]);
  });
});

describe('rappels échus', () => {
  it('les montre une fois, avec l’heure prévue et sans sujet', () => {
    const since = at('2026-03-04T20:00:00'), now = at('2026-03-05T09:00:00');
    expect(dueSince(daily, [], since, now)).toEqual([{ at: +at('2026-03-05T08:15:00'), kind: 'personal', text: 'Rappel personnel prévu aujourd’hui à 08:15.' }]);
    expect(dueSince(daily, [], now, now)).toEqual([]);
    expect(dueSince(daily, [], now, at('2026-03-05T18:00:00'))).toEqual([]);
  });
  it('regroupe les répétitions et les rappels distincts', () => {
    const now = at('2026-03-05T07:00:00');
    expect(dueSince(daily, [], at('2026-03-01T00:00:00'), now)[0].text).toBe('Rappel personnel prévu hier à 08:15.');
    const several = settings({ alerts: { pill: '20:00', appointment: '2026-03-03T10:00' }, routines: [{ kind: 'medicine', time: '07:30', weekdays: [2, 3] }] });
    const [due] = dueSince(several, [], at('2026-03-01T00:00:00'), now);
    expect(due.text).toBe('3 rappels personnels sont passés. Le dernier était prévu hier à 20:00.');
    expect(due.text).not.toMatch(/pilule|contracep|trait|médic/i);
  });
  it('abandonne les rappels de plus de sept jours', () => {
    const old = settings({ alerts: { appointment: '2026-03-03T10:00' } });
    expect(dueSince(old, [], at('2026-03-01T00:00:00'), at('2026-03-10T09:00:00'))).toHaveLength(1);
    expect(dueSince(old, [], at('2026-03-01T00:00:00'), at('2026-03-10T11:00:00'))).toEqual([]);
  });
  it('emploie une phrase générale en mode discret ou verrouillé', () => {
    for (const privacy of [{ discreet: true }, { lockEnabled: true }])
      expect(dueSince({ ...daily, ...privacy }, [], at('2026-03-04T20:00:00'), at('2026-03-05T09:00:00'))[0].text).toBe(GENERAL_TEXT);
  });
  it('montre le dernier petit mot, selon le ressenti seulement hors mode discret', () => {
    const { entries } = demoSnapshot('2026-03-04');
    entries[entries.length - 1].symptoms.mood = 2;
    const gentle = settings({ encouragementsEnabled: true }), since = at('2026-03-04T13:00:00'), now = at('2026-03-04T15:00:00');
    const [word] = dueSince(gentle, entries, since, now);
    expect(word.kind).toBe('kindness');
    expect(comfort).toContain(word.text);
    expect(everyday).toContain(dueSince({ ...gentle, discreet: true }, entries, since, now)[0].text);
    expect(dueSince(gentle, entries, now, at('2026-03-05T12:00:00'))).toEqual([]);
  });
  it('ne répète pas ce que le service worker a déjà notifié', () => {
    const notified = new Set([+at('2026-03-05T08:15:00')]);
    expect(dueSince(daily, [], at('2026-03-04T20:00:00'), at('2026-03-05T09:00:00'), notified)).toEqual([]);
  });
});

it('prépare un échéancier futur, sans texte tiré du journal', () => {
  const { entries } = demoSnapshot('2026-03-04'), now = at('2026-03-04T13:00:00');
  entries[entries.length - 1].symptoms.mood = 2;
  const planned = schedule({ ...daily, encouragementsEnabled: true, alerts: { pill: '08:15' } }, entries, now);
  expect(planned.every((item, i) => item.at > +now && (!i || item.at > planned[i - 1].at))).toBe(true);
  expect(planned.filter(item => item.text.startsWith('Rappel personnel prévu le '))).toHaveLength(30);
  expect(planned.filter(item => !item.text.startsWith('Rappel')).every(item => everyday.includes(item.text))).toBe(true);
  expect(Object.keys(planned[0]).sort()).toEqual(['at', 'text']);
  expect(new Set(schedule({ ...daily, discreet: true }, entries, now).map(item => item.text))).toEqual(new Set([GENERAL_TEXT]));
  expect(schedule(DEFAULT_SETTINGS, entries, now)).toEqual([]);
});

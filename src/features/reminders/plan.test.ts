import { expect, it } from 'vitest';
import { addDays, DEFAULT_SETTINGS, type Routine } from '../../contracts';
import { demoSnapshot } from '../insights/demo';
import { mergeImport } from '../../storage/merge';
import { validateSnapshot } from '../../storage/validation';
import { byPhase, comfort, everyday, enjoy } from './messages';
import { planReminders } from './plan';

const day = '2026-03-05';
const now = new Date(day + 'T09:00:00');
const settings = { ...DEFAULT_SETTINGS, alerts: {
  period: '08:00', symptoms: '12:00', medicine: '18:30', pill: '08:15', appointment: day + 'T10:00',
} };
const data = { ...demoSnapshot(day), entries: [], settings };

it('excludes expired appointments and predictions without sufficient observations', () => {
  expect(planReminders(settings, [], now).map(item => item.key)).toEqual(['pill', 'medicine', 'appointment']);
  expect(planReminders(settings, [], new Date(day + 'T10:00:00'))).toHaveLength(2);
});

it('does not schedule health alerts from the initial rough estimate', () => {
  const first = demoSnapshot(day).entries[0];
  expect(planReminders(settings, [{ ...first, date: day }], now).map(item => item.key))
    .toEqual(['pill', 'medicine', 'appointment']);
});

it('suspends predictive notifications only when paused or tracking without periods', () => {
  const { entries } = demoSnapshot(day);
  entries.forEach(entry => { entry.symptoms.fatigue = 2; });
  expect(planReminders(settings, entries, now).map(item => item.key)).toEqual(['period', 'symptoms', 'pill', 'medicine', 'appointment']);
  for (const extra of [{ predictionsPaused: true }, { periodFree: true }])
    expect(planReminders({ ...settings, ...extra }, entries, now).map(item => item.key)).toEqual(['pill', 'medicine', 'appointment']);
});

it('validates optional fields and never opts into alerts by importing a file', () => {
  expect(validateSnapshot(data).settings.alerts).toEqual(settings.alerts);
  for (const invalid of [{ alerts: { pill: '25:02' } }, { alerts: { appointment: '2026-02-29T15:00' } },
    { alerts: { other: '10:00' } }, { theme: 'bad' }, { discreet: 1 }, { periodFree: 'false' }])
    expect(() => validateSnapshot({ ...data, settings: { ...settings, ...invalid } })).toThrow();
  expect(mergeImport({ ...data, settings: DEFAULT_SETTINGS }, data).merged.settings.alerts).toBeUndefined();
});

it('programme les jours choisis et regroupe une semaine complète en rappel quotidien', () => {
  const result = planReminders({ ...DEFAULT_SETTINGS, alerts: { monthly: '09:45' }, routines: [
    { kind: 'medicine', time: '07:30', weekdays: [2, 6] },
    { kind: 'pill', time: '20:00', weekdays: [1, 2, 3, 4, 5, 6, 7] },
  ] }, [], now);
  expect(result).toEqual([
    { key: 'monthly', hour: 9, minute: 45 },
    { key: 'medicine', hour: 7, minute: 30, weekday: 2, slot: 0 },
    { key: 'medicine', hour: 7, minute: 30, weekday: 6, slot: 0 },
    { key: 'pill', hour: 20, minute: 0, slot: 1 },
  ]);
});

it('refuse les dates incohérentes et les horaires non valides en restauration', () => {
  const routine = { kind: 'medicine', time: '09:00', weekdays: [1] };
  for (const invalid of [
    { encouragementsEnabled: 1 }, { widgetEnabled: 1 }, { events: [{ name: 'Test', from: '2026-03-10', to: '2026-03-09' }] },
    { events: [{ name: '   ', from: day, to: day }] }, { routines: Array(8).fill(routine) },
    ...[[], [3, 3], [0], [8], ['1']].map(weekdays => ({ routines: [{ ...routine, weekdays }] })),
  ]) expect(() => validateSnapshot({ ...data, settings: { ...settings, ...invalid } })).toThrow();
});

it('conserve les événements sans doublon et les autorisations du téléphone', () => {
  const event = { from: day, to: day, name: 'Journée' };
  const incoming = { ...data, settings: { ...DEFAULT_SETTINGS, widgetEnabled: true, encouragementsEnabled: true, events: [event],
    routines: [{ kind: 'medicine' as Routine['kind'], time: '12:00', weekdays: [5] }] } };
  const first = mergeImport({ ...data, settings: DEFAULT_SETTINGS }, incoming).merged;
  const second = mergeImport({ ...first, revision: 1 }, incoming).merged;
  expect(second.settings.events).toEqual([event]);
  expect(second.settings.encouragementsEnabled).toBeUndefined();
  expect(second.settings.widgetEnabled).toBeUndefined();
  expect(second.settings.routines).toBeUndefined();
});

const gentle = { ...DEFAULT_SETTINGS, encouragementsEnabled: true };
const wednesday = new Date('2026-03-04T13:59:00');

it('limite les petits mots aux mercredis et dimanches à 14 h, sans rattrapage', () => {
  expect(planReminders(DEFAULT_SETTINGS, [], wednesday)).toEqual([]);
  const plan = planReminders(gentle, [], wednesday);
  expect(plan.map(item => item.date?.getDate())).toEqual([4, 8, 11, 15]);
  expect(plan.every(item => item.date?.getHours() === 14 && item.message)).toBe(true);
  expect(new Set(plan.map(item => item.message)).size).toBe(4);
  expect(planReminders(gentle, [], new Date('2026-03-04T14:00:00'))).toEqual(plan.slice(1));
});

it('privilégie le ressenti du jour et ne le projette pas sur les jours suivants', () => {
  const { entries } = demoSnapshot('2026-03-04');
  const current = entries[entries.length - 1];
  current.symptoms = {};
  const phases = planReminders(gentle, entries, wednesday);
  const generic = planReminders(gentle, [], wednesday);
  expect(phases[0].message).not.toBe(generic[0].message);
  expect(planReminders({ ...gentle, predictionsPaused: true }, entries, wednesday)).toEqual(generic);
  current.symptoms.mood = 2;
  const support = planReminders(gentle, entries, wednesday);
  expect(support[0].message).not.toBe(phases[0].message);
  expect(support.slice(1)).toEqual(phases.slice(1));
  for (const privacy of [{ lockEnabled: true }, { discreet: true }])
    expect(planReminders({ ...gentle, ...privacy }, entries, wednesday)).toEqual(generic);
  current.symptoms.mood = 0;
  expect(planReminders(gentle, entries, wednesday)[0].message).not.toBe(support[0].message);
});

it('propose onze variantes distinctes par contexte, même pour un seul jour de la semaine', () => {
  const groups = [comfort, enjoy, everyday, ...byPhase];
  expect(groups).toHaveLength(7);
  expect(groups.every(group => group.length === 11)).toBe(true);
  expect(new Set(groups.flat()).size).toBe(77);
  const messages = everyday.map((_, week) => {
    const date = addDays('2026-03-04', week * 7);
    return planReminders(gentle, [], new Date(date + 'T09:00:00'))[0].message;
  });
  expect(new Set(messages)).toEqual(new Set(everyday));
});

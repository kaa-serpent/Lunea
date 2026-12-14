import { expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../contracts';
import { demoSnapshot } from '../insights/demo';
import { mergeImport } from '../../storage/merge';
import { validateSnapshot } from '../../storage/validation';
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

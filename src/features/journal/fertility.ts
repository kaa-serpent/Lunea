import { addDays, daysBetween, type RepositorySnapshot } from '../../contracts';
import { matchesMeasure, measureId, measures } from './health';

export const windowDays = 14;
export type FertilityDay = { date: string; temperature?: number; lh?: string; mucus?: string };

// Keep sparse pages anchored to today. A long pause in observations should
// never require stepping through hundreds of blank fortnights.
export function fertilityPages(snapshot: RepositorySnapshot, today: string) {
  const known = new Set(snapshot.customFields.filter(matchesMeasure).map(field => field.id));
  const pages = new Map<number, FertilityDay[]>();
  for (const { date, customValues } of snapshot.entries) {
    if (date > today) continue;
    const reading: FertilityDay = { date };
    const temperature = customValues[measureId('temperature')];
    if (known.has(measureId('temperature')) && typeof temperature === 'number' &&
      temperature >= measures.temperature.min && temperature <= measures.temperature.max) {
      reading.temperature = temperature;
    }
    for (const key of ['lh', 'mucus'] as const) {
      const value = customValues[measureId(key)];
      if (known.has(measureId(key)) && typeof value === 'string' && measures[key].options.includes(value)) {
        reading[key] = value;
      }
    }
    if (reading.temperature === undefined && !reading.lh && !reading.mucus) continue;
    const age = daysBetween(date, today);
    const page = Math.floor(age / windowDays);
    if (!pages.has(page)) {
      const first = Math.max(0, Math.min((page + 1) * windowDays - 1, daysBetween('0001-01-01', today)));
      pages.set(page, Array.from({ length: first - page * windowDays + 1 }, (_, i) => ({ date: addDays(today, i - first) })));
    }
    const days = pages.get(page)!;
    days[days.length - 1 - age % windowDays] = reading;
  }
  return [...pages.entries()].sort(([a], [b]) => a - b).map(([, days]) => days);
}

export function temperatureScale(days: FertilityDay[]) {
  const values = days.flatMap(day => day.temperature === undefined ? [] : [day.temperature]);
  if (!values.length) return null;
  const min = (Math.floor(Math.min(...values) * 10) - 1) / 10;
  const max = (Math.ceil(Math.max(...values) * 10) + 1) / 10;
  return { min, max };
}

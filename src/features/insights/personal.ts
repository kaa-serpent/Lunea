import { addDays, daysBetween, type JournalEntry, type Symptom } from '../../contracts';
import { completedPeriods, type CycleAnalysis } from './analysis';
import { measureId } from '../journal/health';

const symptoms: Symptom[] = ['pain', 'headache', 'fatigue', 'bloating', 'mood'];

/** One vote per cycle, requiring all three days to be explicitly documented. */
export function premenstrualPatterns(entries: JournalEntry[], analysis: CycleAnalysis, today: string) {
  const { prediction } = analysis;
  const byDay = new Map(entries.map(entry => [entry.date, entry]));
  const windows = completedPeriods(entries, analysis.cycles.slice(-6))
    .filter(period => period.nextStart <= today && daysBetween(period.start, period.nextStart) >= period.length + 3)
    .map(period => [3, 2, 1].map(offset => byDay.get(addDays(period.nextStart, -offset))));
  const estimated = prediction && prediction.estimated > today && analysis.predictionReason === null
    ? addDays(prediction.estimated, -3) : null;
  return symptoms.flatMap(symptom => {
    const documented = windows.filter(days => days.every(day => day?.symptoms[symptom] !== undefined));
    const recorded = documented.length;
    const present = documented.filter(days => days.some(day => (day?.symptoms[symptom] ?? 0) > 0)).length;
    return recorded >= 3 && present * 3 >= recorded * 2 ? [{ symptom, present, recorded, estimated }] : [];
  });
}

// Descriptive groups, not clinical thresholds. Both observations must be from the same day.
const factors = [
  { field: measureId('sleep'), split: 7, max: 24, labels: ['Sommeil < 7 h', 'Sommeil ≥ 7 h'] },
  { field: measureId('stress'), split: 2, max: 3, labels: ['Stress 0–1', 'Stress 2–3'] },
  { field: measureId('energy'), split: 2, max: 3, labels: ['Énergie 0–1', 'Énergie 2–3'] },
  { field: measureId('sport'), split: 1, max: 1440, labels: ['Sport < 1 min', 'Sport ≥ 1 min'] },
];

export function dailyAssociations(entries: JournalEntry[], symptom: Symptom) {
  return factors.flatMap(({ field, split, max, labels }) => {
    const groups = labels.map(label => ({ label, recorded: 0, present: 0 }));
    for (const entry of entries) {
      const factor = entry.customValues[field];
      const value = entry.symptoms[symptom];
      if (value === undefined || typeof factor !== 'number' || !Number.isFinite(factor) || factor < 0 || factor > max) continue;
      const group = groups[factor < split ? 0 : 1];
      group.recorded++;
      if (value > 0) group.present++;
    }
    return groups.every(group => group.recorded >= 3) ? [{ field, groups }] : [];
  });
}

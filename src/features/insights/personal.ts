import { addDays, daysBetween, type CustomField, type JournalEntry, type Symptom } from '../../contracts';
import { completedPeriods, type CycleAnalysis } from './analysis';
import { matchesMeasure, measureId } from '../journal/health';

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
  { field: measureId('sleep'), split: 7, max: 24, labels: ['Sommeil < 7 h', 'Sommeil ≥ 7 h'],
    title: 'Sommeil', unit: ' h', direction: -1, change: 1, tip: 'Si vous le pouvez, réservez un moment calme avant le coucher.' },
  { field: measureId('stress'), split: 2, max: 3, labels: ['Stress 0–1', 'Stress 2–3'],
    title: 'Stress', unit: '/3', direction: 1, change: 1, tip: 'Essayez une courte pause et notez ce qui vous aide à relâcher la tension.' },
  { field: measureId('energy'), split: 2, max: 3, labels: ['Énergie 0–1', 'Énergie 2–3'],
    title: 'Énergie', unit: '/3', direction: -1, change: 1, tip: 'Gardez une marge de repos entre vos activités si vous en ressentez le besoin.' },
  { field: measureId('sport'), split: 1, max: 1440, labels: ['Sport < 1 min', 'Sport ≥ 1 min'],
    title: 'Activité', unit: ' min', direction: 1, change: 30, tip: 'Demain, notez votre énergie et les éventuelles courbatures après cette activité.' },
];

function validReading(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max &&
    (max !== 3 || Number.isInteger(value));
}

/** Comparisons use a personal baseline, excluding the day under review. */
export function habitTip(entries: JournalEntry[], fields: CustomField[], today: string) {
  const start = addDays(today, -28);
  const previous = entries.filter(entry => entry.date >= start && entry.date < today);
  const current = entries.find(entry => entry.date === today);
  const format = (number: number) => number.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  let prompt: string | undefined;
  for (const { field, max, title, unit, direction, change, tip } of factors) {
    if (!fields.some(item => item.id === field && matchesMeasure(item))) continue;
    const readings = previous.map(item => item.customValues[field]).filter((value): value is number => validReading(value, max));
    if (readings.length < 7) continue;
    readings.sort((a, b) => a - b);
    const middle = Math.floor(readings.length / 2);
    const median = readings.length % 2 ? readings[middle] : (readings[middle - 1] + readings[middle]) / 2;
    const value = current?.customValues[field];
    const baseline = 'médiane de ' + format(median) + unit + ' sur ' + readings.length + ' jours renseignés ces quatre dernières semaines';
    if (value === undefined) prompt ??= title + ' · ' + baseline + '. Où en êtes-vous aujourd’hui ?';
    if (validReading(value, max) && (value - median) * direction >= change) {
      return title + ' · ' + format(value) + unit + ' aujourd’hui, ' + baseline + '. ' + tip;
    }
  }
  return prompt;
}

export function symptomTrend(entries: JournalEntry[], symptom: Symptom, today: string) {
  const blocks = [0, 28].map(offset => {
    const end = addDays(today, -offset);
    const start = addDays(end, -27);
    const levels = entries.flatMap(entry => {
      const value = entry.symptoms[symptom];
      return entry.date >= start && entry.date <= end && value !== undefined ? [value] : [];
    });
    const present = levels.filter(level => level > 0).length;
    const moderate = levels.filter(level => level >= 2).length;
    return { start, end, recorded: levels.length, present, moderate };
  });
  return blocks.every(block => block.recorded >= 7) ? blocks : null;
}

export function dailyAssociations(entries: JournalEntry[], symptom: Symptom) {
  return factors.flatMap(({ field, split, max, labels }) => {
    const groups = labels.map(label => ({ label, recorded: 0, present: 0 }));
    for (const entry of entries) {
      const factor = entry.customValues[field];
      const value = entry.symptoms[symptom];
      if (value === undefined || !validReading(factor, max)) continue;
      const group = groups[factor < split ? 0 : 1];
      group.recorded++;
      if (value > 0) group.present++;
    }
    return groups.every(group => group.recorded >= 3) ? [{ field, groups }] : [];
  });
}

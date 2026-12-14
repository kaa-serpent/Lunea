import { addDays, type JournalEntry, type Symptom } from '../../contracts';
import { analyzeCycles } from '../insights/analysis';

const symptomNames: Record<Symptom, string> = {
  pain: 'Douleur', headache: 'Mal de tête', fatigue: 'Fatigue', mood: 'Inconfort émotionnel', bloating: 'Ballonnements',
};

export function previousMonth(date: string) {
  return addDays(date.slice(0, 7) + '-01', -1).slice(0, 7);
}

export function monthlyReview(entries: JournalEntry[], month: string, includeSymptoms: boolean, periodFree: boolean) {
  const months = [month, previousMonth(month)];
  const cycles = periodFree ? [] : analyzeCycles(entries).cycles;
  const columns = months.map(key => {
    const days = entries.filter(entry => entry.date.startsWith(key + '-'));
    const count = (values: (boolean | undefined)[]) => {
      const recorded = values.filter(item => item !== undefined).length;
      return recorded ? values.filter(Boolean).length + '/' + recorded : '—';
    };
    const rows = new Map<string, string>([['Jours saisis', String(days.length)]]);
    if (!periodFree) {
      const lengths = cycles.filter(cycle => !cycle.missingFlowDays && cycle.nextStart.startsWith(key + '-')).map(cycle => cycle.length);
      rows.set('Cycles terminés', lengths.length ? lengths.join(', ') + ' j' : '—');
      rows.set('Flux présent', count(days.map(day => day.flow && day.flow !== 'none')));
      rows.set('Flux abondant', count(days.map(day => day.flow && day.flow === 'heavy')));
    }
    rows.set('Spotting', count(days.map(day => day.spotting)));
    if (includeSymptoms) {
      for (const symptom of Object.keys(symptomNames) as Symptom[]) {
        rows.set(symptomNames[symptom], count(days.map(day => {
          const value = day.symptoms[symptom];
          return value === undefined ? undefined : value > 0;
        })));
      }
      rows.set('Douleur forte', count(days.map(day => day.symptoms.pain === undefined ? undefined : day.symptoms.pain === 3)));
    }
    return rows;
  });
  return {
    headings: months.map(key => key.split('-').reverse().join('/')),
    rows: Array.from(columns[0], ([label, value]) => [label, value, columns[1].get(label)!]),
  };
}

export const monthlyLegend = 'Les fractions indiquent les jours concernés sur les jours renseignés. Un tiret indique un manque de données.';

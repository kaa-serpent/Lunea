import { describe, expect, it } from 'vitest';
import { addDays, type JournalEntry } from '../../contracts';
import { analyzeCycles } from './analysis';
import { dailyAssociations, premenstrualPatterns } from './personal';

const sample = () => Array.from({ length: 85 }, (_, i): JournalEntry => ({
  id: String(i), date: addDays('2025-01-01', i), flow: i % 28 < 4 ? 'medium' : 'none',
  symptoms: { fatigue: [26, 54].includes(i) ? 2 : 0 }, customValues: {}, notes: '', createdAt: '', updatedAt: '',
}));

describe('observations personnelles', () => {
  it('donne un vote par cycle, distingue la pause et exclut une série incomplète', () => {
    const entries = sample();
    entries[27].symptoms.fatigue = 1;
    const today = entries[84].date;
    const pattern = { symptom: 'fatigue', recorded: 3, present: 2, estimated: addDays(today, 25) };
    expect(premenstrualPatterns(entries, analyzeCycles(entries), today)).toEqual([pattern]);
    expect(premenstrualPatterns(entries, analyzeCycles(entries, true), today)).toEqual([{ ...pattern, estimated: null }]);
    delete entries[81].symptoms.fatigue;
    expect(premenstrualPatterns(entries, analyzeCycles(entries), today)).toEqual([]);
  });

  it('compare uniquement les paires renseignées, y compris les zéros', () => {
    const entries = sample().slice(0, 6);
    entries.forEach((entry, i) => { entry.customValues['lunea.sport'] = i < 3 ? 0 : 30; });
    entries[0].symptoms.pain = 1;
    entries[2].symptoms.fatigue = 1;
    expect(dailyAssociations(entries, 'fatigue')[0].groups.map(group => group.present)).toEqual([1, 0]);
    expect(dailyAssociations(entries, 'pain')).toHaveLength(0);
    delete entries[5].customValues['lunea.sport'];
    expect(dailyAssociations(entries, 'fatigue')).toHaveLength(0);
  });
});

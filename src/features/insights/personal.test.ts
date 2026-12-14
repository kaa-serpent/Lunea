import { describe, expect, it } from 'vitest';
import { addDays, type JournalEntry } from '../../contracts';
import { analyzeCycles } from './analysis';
import { dailyAssociations, habitTip, premenstrualPatterns, symptomTrend } from './personal';
import { measures, measureId } from '../journal/health';

const sample = () => Array.from({ length: 85 }, (_, i): JournalEntry => ({
  id: String(i), date: addDays('2025-01-01', i), flow: i % 28 < 4 ? 'medium' : 'none',
  symptoms: { fatigue: [26, 54].includes(i) ? 2 : 0 }, customValues: {}, notes: '', createdAt: '', updatedAt: '',
}));

describe('observations personnelles', () => {
  it('compare au sommeil personnel sans inclure le jour courant, le futur ou les mesures archivées', () => {
    const entries = sample();
    const field = { id: measureId('sleep'), type: 'number' as const, label: measures.sleep.label, archived: false, createdAt: '', updatedAt: '' };
    for (const entry of entries) entry.customValues[field.id] = 8;
    entries[55].customValues[field.id] = 6;
    const today = entries[55].date;
    expect(habitTip(entries, [field], today)).toContain('6 h aujourd’hui, médiane de 8 h sur 28 jours');
    expect(habitTip(entries, [{ ...field, archived: true }], today)).toBeUndefined();
    expect(habitTip(entries.slice(49), [field], today)).toBeUndefined();
    delete entries[55].customValues[field.id];
    expect(habitTip(entries, [field], today)).toContain('Où en êtes-vous');
  });

  it('compare deux fenêtres civiles disjointes et exige au moins sept observations dans chacune', () => {
    const entries = sample();
    const today = entries[55].date;
    const result = symptomTrend(entries, 'fatigue', today);
    expect(result?.map(block => [block.recorded, block.present, block.moderate])).toEqual([[28, 1, 1], [28, 1, 1]]);
    expect(result?.[0].start).toBe(entries[28].date);
    expect(result?.[1].end).toBe(entries[27].date);
    expect(symptomTrend(entries.slice(22), 'fatigue', today)).toBeNull();
  });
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

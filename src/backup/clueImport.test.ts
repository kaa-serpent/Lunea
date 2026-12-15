import { describe, expect, it } from 'vitest';
import { CsvImportError } from './csvImport';
import { importClue } from './clueImport';

const opts = { now: new Date('2026-12-15T10:00:00Z') };
const sample = JSON.stringify([
  { date: '2026-03-01', type: 'period', value: { option: 'very_heavy' } },
  { date: '2026-03-01', type: 'pain', value: [{ option: 'period_cramps' }, { option: 'headache' }, { option: 'breast_tenderness' }] },
  { date: '2026-03-01', type: 'feelings', value: [{ option: 'sad' }, { option: 'calm_custom' }] },
  { date: '2026-03-01', type: 'energy', value: [{ option: 'tired' }] },
  { date: '2026-03-01', type: 'bbt', value: { celsius: 36.45, excluded: false } },
  { date: '2026-03-01', type: 'discharge', value: [{ option: 'egg_white' }] },
  { date: '2026-03-01', type: 'sex_life', value: [{ option: 'masturbation' }] },
  { date: '2026-03-02', type: 'spotting', value: {} },
  { date: '2026-03-03', type: 'pain', value: [{ option: 'pain_free' }] },
  { date: '2026-03-04', type: 'bbt', value: { celsius: 36.5, excluded: true } },
  { date: '2027-01-01', type: 'period', value: { option: 'light' } },
  { date: 'pas une date', type: 'period', value: { option: 'light' } },
]);

describe('import Clue', () => {
  it('convertit flux, douleurs, énergie, température, glaire et notes', () => {
    const { snapshot, report } = importClue(sample, opts);
    expect(report).toMatchObject({ format: 'clue', imported: 3, skipped: { empty: 1, future: 1, invalidDate: 1 } });
    expect(report.ignoredColumns).toEqual(['sex_life']);
    expect(snapshot.entries[0]).toMatchObject({ date: '2026-03-01', flow: 'heavy', symptoms: { pain: 1, headache: 1, fatigue: 1 }, customValues: { 'lunea.temperature': 36.45, 'lunea.mucus': 'Filante' } });
    expect(snapshot.entries[0].notes).toBe('Douleurs : crampes, seins sensibles\nHumeur : triste, calm custom');
    expect(snapshot.entries[1]).toMatchObject({ date: '2026-03-02', spotting: true });
    expect(snapshot.entries[2].symptoms).toEqual({ pain: 0 });
  });
  it('rejette un fichier qui n’est pas measurement.json', () => {
    expect(() => importClue('{"a":1}', opts)).toThrow(CsvImportError);
    expect(() => importClue('pas du json', opts)).toThrow(CsvImportError);
    expect(() => importClue('[{"foo":1}]', opts)).toThrow(CsvImportError);
    expect(() => importClue('[{"date":"2027-02-01","type":"period","value":{"option":"light"}}]', opts)).toThrow(CsvImportError);
  });
});

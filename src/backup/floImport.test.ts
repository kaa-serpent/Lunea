import { describe, expect, it } from 'vitest';
import { CsvImportError } from './csvImport';
import { importFlo } from './floImport';

const opts = { now: new Date('2026-12-15T10:00:00Z') };
describe('import Flo', () => {
  it('convertit chaque cycle en jours de règles, dates texte ou époque', () => {
    const json = JSON.stringify({ operationalData: { cycles: [
      { period_start_date: '2026-03-01', period_end_date: '2026-03-03' },
      { period_start_date: '2026-03-03T08:00:00Z', period_end_date: '2026-03-04' },
      { period_start_date: Date.UTC(2026, 3, 1, 12), period_end_date: Date.UTC(2026, 3, 1, 12) / 1000 },
      { period_start_date: '2026-05-10', period_end_date: '2026-04-01' },
      { period_start_date: '2026-06-01', period_end_date: '2026-09-01' },
      { period_start_date: '2027-01-01', period_end_date: '2027-01-02' },
    ] } });
    const { snapshot, report } = importFlo(json, opts);
    expect(snapshot.entries.map(e => e.date)).toEqual(['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-04-01']);
    expect(snapshot.entries.every(e => e.flow === 'medium')).toBe(true);
    expect(report).toMatchObject({ format: 'flo', imported: 5, skipped: { invalidDate: 2, future: 2, duplicate: 1 } });
  });
  it('rejette un fichier qui n’est pas un export Flo', () => {
    expect(() => importFlo('{"a":1}', opts)).toThrow(CsvImportError);
    expect(() => importFlo('{"operationalData":{"cycles":[]}}', opts)).toThrow(CsvImportError);
    expect(() => importFlo('pas du json', opts)).toThrow(CsvImportError);
  });
});

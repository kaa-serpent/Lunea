import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type CustomValue, type RepositorySnapshot } from '../../contracts';
import { fertilityPages, temperatureScale } from './fertility';
import { prepareObservations } from './health';

const today = '2026-01-03';
const now = '2026-01-03T10:00:00.000Z';

function snapshot(days: Record<string, Record<string, CustomValue>>): RepositorySnapshot {
  const { newFields } = prepareObservations({
    'lunea.temperature': 36.3, 'lunea.mucus': 'Filante', 'lunea.lh': 'Négatif',
  }, [], now);
  const entries = Object.entries(days).map(([date, customValues]) => ({
    date, id: date, customValues, symptoms: {}, notes: '', createdAt: now, updatedAt: now,
  }));
  return { entries, revision: 1, schemaVersion: 1, settings: { ...DEFAULT_SETTINGS, periodFree: true }, customFields: newFields };
}

describe('Relevés de fertilité', () => {
  it('aligne les trois observations sur la date civile, même en mode sans règles', () => {
    const data = snapshot({
      [today]: { 'lunea.temperature': 36.9 },
      '2026-01-01': { 'lunea.temperature': 36.7, 'lunea.lh': 'Positif', 'lunea.mucus': 'Filante' },
      '2025-12-21': { 'lunea.lh': 'Non réalisé' },
    });
    const [page] = fertilityPages(data, today);
    expect(page).toHaveLength(14);
    expect(page[0]).toEqual({ date: '2025-12-21', lh: 'Non réalisé' });
    expect(page.slice(-3)).toEqual([
      { date: '2026-01-01', temperature: 36.7, lh: 'Positif', mucus: 'Filante' },
      { date: '2026-01-02' }, { date: today, temperature: 36.9 },
    ]);
  });

  it('ne retient ni les jours futurs, ni les valeurs importées hors catalogue', () => {
    const data = snapshot({
      '2026-01-04': { 'lunea.temperature': 36.7 },
      [today]: { 'lunea.temperature': 90, 'lunea.lh': 'Autre', 'lunea.mucus': 'Inconnue' },
      '2026-01-02': { 'lunea.temperature': 36.3 },
    });
    data.customFields[0].label = 'Autre champ';
    expect(fertilityPages(data, today)).toEqual([]);
  });

  it('saute les périodes vides sans confondre absence de glaire et absence de saisie', () => {
    const pages = fertilityPages(snapshot({
      '2024-02-29': { 'lunea.mucus': 'Absente' },
      '2025-12-20': { 'lunea.lh': 'Invalide' },
      [today]: { 'lunea.temperature': 36.5 },
    }), today);
    expect(pages).toHaveLength(3);
    expect(pages[1].at(-1)?.lh).toBe('Invalide');
    expect(pages[2].find(day => day.date === '2024-02-29')?.mucus).toBe('Absente');
    expect(temperatureScale(pages[2])).toBeNull();
    expect(temperatureScale(pages[0])).toEqual({ min: 36.4, max: 36.6 });
  });

  it('garde la première date civile représentable dans la bonne colonne', () => {
    const pages = fertilityPages(snapshot({ '0001-01-01': { 'lunea.lh': 'Négatif' } }), today);
    expect(pages[0][0]).toEqual({ date: '0001-01-01', lh: 'Négatif' });
  });
});

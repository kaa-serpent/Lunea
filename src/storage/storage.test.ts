import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, DataSnapshot, RepositorySnapshot } from '../contracts';
import { mergeImport } from './merge';
import { validateSnapshot } from './validation';
const field = { id: 'f', label: 'Champ', type: 'text' as const, archived: false, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
const entry = { id: 'a', date: '2026-02-01', symptoms: { pain: 0 }, notes: '', customValues: {}, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
const snapshot = (): DataSnapshot => ({ schemaVersion: 1, entries: [entry], customFields: [field], settings: { ...DEFAULT_SETTINGS } });
const local = (): RepositorySnapshot => ({ ...snapshot(), revision: 3 });
describe('validation et fusion des sauvegardes', () => {
  it('refuse les dates invalides et les doublons', () => {
    expect(() => validateSnapshot({ ...snapshot(), entries: [{ ...entry, date: '2026-02-30' }] })).toThrow();
    expect(() => validateSnapshot({ ...snapshot(), entries: [entry, { ...entry, id: 'b' }] })).toThrow();
  });
  it('garde les réglages locaux quand l’import n’apporte que les réglages par défaut', () => {
    const empty = { ...local(), entries: [], settings: { ...DEFAULT_SETTINGS, discreet: true, periodFree: true, theme: 'dark' as const } };
    const { merged } = mergeImport(empty, snapshot());
    expect(merged.settings).toMatchObject({ discreet: true, periodFree: true, theme: 'dark' });
  });
  it('reconnaît les doublons malgré l’ordre des propriétés', () => {
    const result = mergeImport(local(), snapshot());
    expect(result.preview.duplicates).toBe(1);
    expect(result.preview.conflicts).toEqual([]);
    expect(result.preview.fieldConflicts).toEqual([]);
  });
  it('conserve les conflits locaux de date et de champ et ajoute les nouvelles entrées', () => {
    const input = snapshot();
    input.entries = [{ ...entry, id: 'other', notes: 'importée' }, { ...entry, id: 'new', date: '2026-02-02' }];
    input.customFields = [{ ...field, label: 'Autre' }];
    const { preview, merged } = mergeImport(local(), input);
    expect(preview.added).toBe(1);
    expect(preview.conflicts).toHaveLength(1);
    expect(preview.fieldConflicts).toHaveLength(1);
    expect(merged.entries[0].notes).toBe('');
    expect(merged.customFields[0].label).toBe('Champ');
  });
  it('restaure les réglages sur un journal vide sans importer le verrouillage', () => {
    const input = snapshot(); input.settings.predictionsPaused = true; input.settings.lockEnabled = true;
    const current: RepositorySnapshot = { schemaVersion: 1, entries: [], customFields: [], settings: { ...DEFAULT_SETTINGS }, revision: 0 };
    const { merged } = mergeImport(current, input);
    expect(merged.settings.predictionsPaused).toBe(true);
    expect(merged.settings.lockEnabled).toBe(false);
  });
  it('refuse les valeurs sans définition ou de type incorrect', () => {
    expect(() => validateSnapshot({ ...snapshot(), entries: [{ ...entry, customValues: { absent: 'x' } }] })).toThrow();
    expect(() => validateSnapshot({ ...snapshot(), entries: [{ ...entry, customValues: { f: 3 } }] })).toThrow();
  });
  it('écarte les entrées utilisant un champ importé de type incompatible', () => {
    const input = snapshot();
    input.customFields = [{ ...field, type: 'number' }];
    input.entries = [{ ...entry, id: 'b', date: '2026-02-02', customValues: { f: 3 } }];
    const { preview, merged } = mergeImport(local(), input);
    expect(preview.added).toBe(0);
    expect(preview.conflicts).toHaveLength(1);
    expect(preview.fieldConflicts).toHaveLength(1);
    expect(merged.entries).toHaveLength(1);
    expect(merged.customFields[0].type).toBe('text');
  });
  it('retire les métadonnées de dépôt du snapshot portable', () => {
    expect(validateSnapshot(local())).not.toHaveProperty('revision');
  });
});

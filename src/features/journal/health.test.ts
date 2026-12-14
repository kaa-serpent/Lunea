import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../contracts';
import { validateSnapshot } from '../../storage/validation';
import { matchesMeasure, measureKeys, prepareObservations, profiles, toggleZone } from './health';

const now = '2026-01-02T09:00:00.000Z';

describe('Santé et habitudes', () => {
  it('associe chaque mesure à un thème et réutilise les mêmes mesures', () => {
    expect(new Set(profiles.flatMap(profile => profile.keys))).toEqual(new Set(measureKeys));
  });

  it('respecte le format des sauvegardes et garde les zéros explicites', () => {
    const raw = { 'lunea.sleep': '7,5', 'lunea.temperature': '36.72', 'lunea.lh': 'Négatif', 'lunea.stress': 0 };
    const { customValues, newFields } = prepareObservations(raw, [], now);
    expect(raw['lunea.sleep']).toBe('7,5');
    expect(customValues).toEqual({ ...raw, 'lunea.sleep': 7.5, 'lunea.temperature': 36.72 });
    expect(newFields.every(matchesMeasure)).toBe(true);
    expect(prepareObservations(raw, newFields, now).newFields).toEqual([]);
    const restored = validateSnapshot({
      schemaVersion: 1, settings: DEFAULT_SETTINGS, customFields: newFields,
      entries: [{ id: 'a', date: '2026-01-02', symptoms: {}, notes: '', customValues, createdAt: now, updatedAt: now }],
    });
    expect(restored.entries[0].customValues).toEqual(customValues);
  });

  it.each([['sleep', '25'], ['sleep', '-1'], ['temperature', '5'], ['temperature', '36,'], ['sport', '1e3'], ['sport', '1441']])(
    'refuse %s = %s', (key, value) => {
      expect(() => prepareObservations({ ['lunea.' + key]: value }, [], now)).toThrow('Saisissez un nombre');
    },
  );

  it('préserve les champs personnels et les champs importés incompatibles', () => {
    const fields = [{ id: 'lunea.sleep', type: 'text' as const, label: 'Autre', archived: false, createdAt: now, updatedAt: now }];
    const values = { 'lunea.sleep': 'Variable', test: true };
    expect(matchesMeasure(fields[0])).toBe(false);
    expect(prepareObservations(values, fields, now)).toEqual({ customValues: values, newFields: [] });
  });

  it('ajoute plusieurs zones puis retire uniquement la zone demandée', () => {
    const zones = toggleZone(toggleZone(undefined, 'Ventre'), 'Bas du dos');
    expect(zones).toBe('Ventre · Bas du dos');
    expect(toggleZone(zones, 'Ventre')).toBe('Bas du dos');
    expect(toggleZone('Ventre', 'Ventre')).toBe('');
  });
});

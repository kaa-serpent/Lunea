import type { CustomField, CustomValue, JournalEntry } from '../../contracts';

type Measure = { label: string } & (
  | { kind: 'number'; min: number; max: number }
  | { kind: 'scale' | 'choice' | 'zones'; options: string[] }
  | { kind: 'text' }
);

const severity = ['Aucun', 'Léger', 'Modéré', 'Fort'];
export const measures = {
  sleep: { label: 'Sommeil (heures)', kind: 'number', min: 0, max: 24 },
  stress: { label: 'Stress', kind: 'scale', options: severity },
  sport: { label: 'Activité physique (minutes)', kind: 'number', min: 0, max: 1440 },
  energy: { label: 'Énergie', kind: 'scale', options: ['Épuisée', 'Faible', 'Moyenne', 'Élevée'] },
  zones: { label: 'Zones douloureuses', kind: 'zones', options: [
    'Tête', 'Poitrine', 'Ventre', 'Bassin gauche', 'Centre du bassin', 'Bassin droit', 'Bas du dos', 'Jambes', 'Autre',
  ] },
  impact: { label: 'Impact sur les activités', kind: 'scale', options: severity },
  treatment: { label: 'Traitement pris et effet ressenti', kind: 'text' },
  digestive: { label: 'Inconfort digestif', kind: 'scale', options: severity },
  urinary: { label: 'Inconfort urinaire', kind: 'scale', options: severity },
  acne: { label: 'Acné', kind: 'scale', options: ['Absente', 'Légère', 'Modérée', 'Forte'] },
  hair: { label: 'Évolution de la pilosité ou des cheveux', kind: 'text' },
  flushes: { label: 'Bouffées de chaleur', kind: 'scale', options: ['Aucune', 'Légères', 'Modérées', 'Fortes'] },
  sweats: { label: 'Sueurs nocturnes', kind: 'scale', options: ['Aucune', 'Légères', 'Modérées', 'Fortes'] },
  temperature: { label: 'Température basale (°C)', kind: 'number', min: 30, max: 45 },
  mucus: { label: 'Glaire cervicale', kind: 'choice', options: ['Absente', 'Collante', 'Crémeuse', 'Aqueuse', 'Filante', 'Autre'] },
  lh: { label: 'Test LH', kind: 'choice', options: ['Négatif', 'Positif', 'Invalide', 'Non réalisé'] },
} satisfies Record<string, Measure>;

export type MeasureKey = keyof typeof measures;
export const profiles: { title: string; keys: MeasureKey[] }[] = [
  { title: 'Quotidien', keys: ['sleep', 'energy', 'stress', 'sport'] },
  { title: 'Douleurs et traitements', keys: ['zones', 'impact', 'treatment'] },
  { title: 'Endométriose', keys: ['zones', 'digestive', 'urinary', 'impact', 'treatment'] },
  { title: 'SOPK', keys: ['acne', 'hair', 'energy', 'impact', 'treatment'] },
  { title: 'Périménopause', keys: ['flushes', 'sweats', 'sleep', 'impact', 'treatment'] },
  { title: 'Fertilité', keys: ['temperature', 'mucus', 'lh'] },
];

export const measureKeys = Object.keys(measures) as MeasureKey[];
export const measureId = (key: MeasureKey) => 'lunea.' + key;
const fieldType = (measure: Measure) => measure.kind === 'number' || measure.kind === 'scale' ? 'number' : 'text';

// An incompatible imported definition stays editable as a generic custom field.
export function matchesMeasure(field: CustomField) {
  return measureKeys.some(key => field.id === measureId(key) && field.type === fieldType(measures[key])
    && field.label === measures[key].label && !field.archived);
}

export function toggleZone(current: CustomValue | undefined, zone: string) {
  const zones = typeof current === 'string' && current ? current.split(' · ') : [];
  return (zones.includes(zone) ? zones.filter(item => item !== zone) : [...zones, zone]).join(' · ');
}

// Keep raw text while editing so entering "36,5" never loses the comma.
export function prepareObservations(values: JournalEntry['customValues'], fields: CustomField[], now: string) {
  const customValues = { ...values };
  const newFields: CustomField[] = [];
  for (const key of measureKeys) {
    const id = measureId(key);
    const value = values[id];
    if (value === undefined) continue;
    const field = fields.find(f => f.id === id);
    if (field && !matchesMeasure(field)) continue;
    const measure = measures[key];
    if (measure.kind === 'number' && typeof value === 'string') {
      const number = Number(value.replace(',', '.'));
      if (!/^\d+(?:[.,]\d+)?$/.test(value) || number < measure.min || number > measure.max) {
        throw new Error(`${measure.label} · Saisissez un nombre entre ${measure.min} et ${measure.max}.`);
      }
      customValues[id] = number;
    }
    if (!field) newFields.push({
      id, label: measure.label, type: fieldType(measure), archived: false, createdAt: now, updatedAt: now,
    });
  }
  return { customValues, newFields };
}

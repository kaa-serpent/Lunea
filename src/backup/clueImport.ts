import { DEFAULT_SETTINGS, localToday } from '../contracts';
import type { CustomValue, DataSnapshot, Flow, JournalEntry, Symptom } from '../contracts';
import { validateSnapshot } from '../storage/validation';
import { CsvImportError, MAX_CSV_LENGTH, MAX_CSV_ROWS, mucusField, parseDate, temperatureField, type CsvImportOptions, type CsvImportReport } from './csvImport';

/**
 * Import du fichier `measurement.json` d'un export Clue (archive reçue par e-mail, à décompresser d'abord).
 * Structure relevée dans le code d'un convertisseur tiers (tableau d'objets `date`, `type`, `value`) :
 * elle n'a pas été vérifiée sur un export réel de Clue.
 */
const flows: Record<string, Flow> = { light: 'light', medium: 'medium', heavy: 'heavy', very_heavy: 'heavy' };
const mucus: Record<string, string> = { egg_white: 'Filante', creamy: 'Crémeuse', sticky: 'Collante', none: 'Absente' };
const painNotes: Record<string, string> = { breast_tenderness: 'seins sensibles', period_cramps: 'crampes', lower_back: 'mal de dos', ovulation: 'douleur d’ovulation', headache: 'maux de tête', migraine: 'migraine', migraine_with_aura: 'migraine avec aura' };
const feelings: Record<string, string> = { sad: 'triste', happy: 'joyeuse', angry: 'en colère', anxious: 'anxieuse', indifferent: 'indifférente' };
const text = (v: unknown): v is string => typeof v === 'string';
const options = (v: unknown): string[] => (Array.isArray(v) ? v : []).map(i => (i && typeof i === 'object' ? (i as { option?: unknown }).option : undefined)).filter(text);
const label = (o: string) => o.replace(/_/g, ' ');

export function importClue(source: string, opts: CsvImportOptions = {}): { snapshot: DataSnapshot; report: CsvImportReport } {
  if (source.length > MAX_CSV_LENGTH) throw new CsvImportError('Fichier trop volumineux.');
  let data: unknown;
  try { data = JSON.parse(source.replace(/^﻿/, '')); } catch { throw new CsvImportError('Fichier JSON illisible.'); }
  if (!Array.isArray(data)) throw new CsvImportError('Ce fichier ne ressemble pas à measurement.json de Clue (tableau attendu). Décompressez l’archive Clue et choisissez measurement.json.');
  if (data.length > MAX_CSV_ROWS * 20) throw new CsvImportError('Fichier trop volumineux.');
  const now = opts.now ?? new Date();
  const stamp = now.toISOString().replace(/\.\d{3}Z$/, '.000Z');
  const today = localToday(now);
  let counter = 0;
  const makeId = opts.makeId ?? (() => `clue-${stamp}-${counter++}`);
  const days = new Map<string, { type: string; value: unknown }[]>();
  const report: CsvImportReport = { format: 'clue', rows: 0, imported: 0, skipped: { empty: 0, invalidDate: 0, future: 0, duplicate: 0 }, ignoredColumns: [], warnings: [] };
  let valid = 0;
  for (const item of data) {
    if (!item || typeof item !== 'object' || !text((item as { type?: unknown }).type)) continue;
    valid++;
    const { date: raw, type, value } = item as { date?: unknown; type: string; value?: unknown };
    const date = text(raw) ? parseDate(raw, 'dmy') : null;
    if (!date) { report.skipped.invalidDate++; continue; }
    days.set(date, [...(days.get(date) ?? []), { type, value }]);
  }
  if (!valid) throw new CsvImportError('Ce fichier ne ressemble pas à measurement.json de Clue (entrées date, type, value attendues).');
  report.rows = days.size;
  const ignored = new Set<string>(), fields = new Map<string, ReturnType<typeof temperatureField>>();
  let unreadable = 0;
  const entries: JournalEntry[] = [];
  for (const [date, records] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
    if (date > today) { report.skipped.future++; continue; }
    const symptoms: Partial<Record<Symptom, number>> = {}, customValues: Record<string, CustomValue> = {};
    const lines: Record<string, string[]> = {};
    const add = (k: string, v: string) => (lines[k] ??= []).push(v);
    let flow: Flow | undefined, spotting: boolean | undefined, painFree = false;
    for (const { type, value } of records) {
      const opts = options(value);
      if (type === 'period') {
        const o = (value as { option?: unknown } | null)?.option;
        if (text(o) && flows[o]) flow = flows[o]; else unreadable++;
      } else if (type === 'spotting') spotting = true;
      else if (type === 'bbt') {
        const v = value as { celsius?: unknown; excluded?: unknown } | null;
        if (v?.excluded !== true && typeof v?.celsius === 'number' && v.celsius >= 30 && v.celsius <= 45) { customValues['lunea.temperature'] = v.celsius; fields.set('lunea.temperature', temperatureField(stamp)); }
        else if (v?.excluded !== true) unreadable++;
      } else if (type === 'discharge') {
        const m = opts.map(o => mucus[o]).find(Boolean);
        if (m) { customValues['lunea.mucus'] = m; fields.set('lunea.mucus', mucusField(stamp)); } else if (opts.length) unreadable++;
      } else if (type === 'pain') {
        for (const o of opts) {
          if (o === 'pain_free') painFree = true;
          else if (['headache', 'migraine', 'migraine_with_aura'].includes(o)) symptoms.headache = 1;
          else if (['period_cramps', 'lower_back', 'ovulation'].includes(o)) symptoms.pain = 1;
          else if (o !== 'breast_tenderness') symptoms.pain = 1;
          if (o !== 'pain_free' && !['headache'].includes(o)) add('Douleurs', painNotes[o] ?? label(o));
        }
      } else if (type === 'energy') { if (opts.some(o => o === 'exhausted' || o === 'tired')) symptoms.fatigue = 1; }
      else if (type === 'feelings') for (const o of opts) add('Humeur', feelings[o] ?? label(o));
      else if (type === 'pms') add('Autres', 'SPM');
      else if (type === 'digestion') for (const o of opts) add('Digestion', o === 'nauseous' ? 'nausées' : label(o));
      else if (type === 'tags') for (const o of opts) add('Étiquettes', o);
      else ignored.add(type);
    }
    if (painFree && symptoms.pain === undefined) symptoms.pain = 0;
    const notes = Object.entries(lines).map(([k, v]) => `${k} : ${[...new Set(v)].join(', ')}`).join('\n');
    if (flow === undefined && spotting === undefined && !Object.keys(symptoms).length && !Object.keys(customValues).length && !notes) { report.skipped.empty++; continue; }
    entries.push({ id: makeId(), date, ...(flow ? { flow } : {}), ...(spotting && !flow ? { spotting } : {}), symptoms, notes: notes.slice(0, 2000), customValues, createdAt: stamp, updatedAt: stamp });
  }
  report.ignoredColumns = [...ignored].sort();
  report.warnings.push('Format Clue lu d’après la structure connue du fichier measurement.json, sans garantie : vérifiez l’aperçu. Clue n’enregistre pas d’intensité pour la douleur et la fatigue, importées comme « léger ». Les cycles exclus, la contraception et la vie sexuelle ne sont pas importés.');
  if (unreadable) report.warnings.push(`${unreadable} valeur${unreadable > 1 ? 's' : ''} non reconnue${unreadable > 1 ? 's' : ''} ignorée${unreadable > 1 ? 's' : ''}.`);
  if (!entries.length) throw new CsvImportError('Aucune journée importable dans ce fichier.');
  report.imported = entries.length;
  return { snapshot: validateSnapshot({ schemaVersion: 1, entries, customFields: [...fields.values()], settings: { ...DEFAULT_SETTINGS } }), report };
}

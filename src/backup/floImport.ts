import { DEFAULT_SETTINGS, addDays, daysBetween, localToday } from '../contracts';
import type { DataSnapshot, JournalEntry } from '../contracts';
import { validateSnapshot } from '../storage/validation';
import { CsvImportError, MAX_CSV_LENGTH, parseDate, type CsvImportOptions, type CsvImportReport } from './csvImport';

/**
 * Import du fichier JSON d'un export Flo (demande au support Flo).
 * Seule la structure `operationalData.cycles[]` avec `period_start_date` et `period_end_date` est attestée,
 * par le code d'un convertisseur tiers. Ni l'intensité du flux, ni les symptômes ne sont lus,
 * et le format exact des dates n'est pas vérifié sur un export réel.
 */
const MAX_PERIOD_DAYS = 21;
function toDate(v: unknown): string | null {
  if (typeof v === 'string') return parseDate(v, 'dmy');
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
    const ms = v > 1e11 ? v : v * 1000; // millisecondes ou secondes
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
  }
  return null;
}

export function importFlo(source: string, opts: CsvImportOptions = {}): { snapshot: DataSnapshot; report: CsvImportReport } {
  if (source.length > MAX_CSV_LENGTH) throw new CsvImportError('Fichier trop volumineux.');
  let data: unknown;
  try { data = JSON.parse(source.replace(/^﻿/, '')); } catch { throw new CsvImportError('Fichier JSON illisible.'); }
  const cycles = (data as { operationalData?: { cycles?: unknown } } | null)?.operationalData?.cycles;
  if (!Array.isArray(cycles)) throw new CsvImportError('Ce fichier ne ressemble pas à un export Flo (operationalData.cycles attendu).');
  const now = opts.now ?? new Date();
  const stamp = now.toISOString().replace(/\.\d{3}Z$/, '.000Z');
  const today = localToday(now);
  let counter = 0;
  const makeId = opts.makeId ?? (() => `flo-${stamp}-${counter++}`);
  const report: CsvImportReport = { format: 'flo', rows: cycles.length, imported: 0, skipped: { empty: 0, invalidDate: 0, future: 0, duplicate: 0 }, ignoredColumns: [], warnings: [] };
  const days = new Set<string>();
  for (const cycle of cycles) {
    const c = (cycle && typeof cycle === 'object' ? cycle : {}) as { period_start_date?: unknown; period_end_date?: unknown };
    const start = toDate(c.period_start_date), end = toDate(c.period_end_date ?? c.period_start_date);
    if (!start || !end || end < start || daysBetween(start, end) + 1 > MAX_PERIOD_DAYS) { report.skipped.invalidDate++; continue; }
    for (let d = start; d <= end; d = addDays(d, 1)) {
      if (d > today) { report.skipped.future++; continue; }
      if (days.has(d)) { report.skipped.duplicate++; continue; }
      days.add(d);
    }
  }
  const entries: JournalEntry[] = [...days].sort().map(date => ({ id: makeId(), date, flow: 'medium' as const, symptoms: {}, notes: '', customValues: {}, createdAt: stamp, updatedAt: stamp }));
  if (!entries.length) throw new CsvImportError('Aucun jour de règles importable dans ce fichier.');
  report.imported = entries.length;
  report.warnings.push('Format Flo lu d’après la seule structure connue (operationalData.cycles), sans garantie : seuls les jours de règles sont importés, avec un flux « moyen » car l’intensité n’est pas lue. Les symptômes, l’humeur et les notes de Flo ne sont pas importés. Vérifiez l’aperçu.');
  if (report.skipped.invalidDate) report.warnings.push(`${report.skipped.invalidDate} cycle${report.skipped.invalidDate > 1 ? 's' : ''} ignoré${report.skipped.invalidDate > 1 ? 's' : ''} : dates illisibles ou règles de plus de ${MAX_PERIOD_DAYS} jours.`);
  return { snapshot: validateSnapshot({ schemaVersion: 1, entries, customFields: [], settings: { ...DEFAULT_SETTINGS } }), report };
}

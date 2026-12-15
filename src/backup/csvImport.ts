import { DEFAULT_SETTINGS, isCivilDate, localToday } from '../contracts';
import type { CustomField, CustomValue, DataSnapshot, Flow, JournalEntry, Symptom } from '../contracts';
import { validateSnapshot } from '../storage/validation';

/** Import d'un export CSV d'une autre application (profil Drip, ou colonnes courantes). Module pur, sans API native. */
export const MAX_CSV_LENGTH = 5 * 1024 * 1024;
export const MAX_CSV_ROWS = 20000;

export interface CsvImportReport {
  format: 'drip' | 'generic' | 'clue' | 'naturalcycles' | 'flo';
  rows: number;
  imported: number;
  skipped: { empty: number; invalidDate: number; future: number; duplicate: number };
  ignoredColumns: string[];
  warnings: string[];
}
export class CsvImportError extends Error {}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** RFC 4180 : guillemets doublés, retours à la ligne dans les champs, séparateur `,`, `;` ou tabulation. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, '');
  const head = text.slice(0, text.search(/\r?\n/) < 0 ? undefined : text.search(/\r?\n/));
  const count = (c: string) => head.split(c).length - 1;
  const delimiter = ([';', '\t', ','] as const).reduce((best, c) => count(c) > count(best) ? c : best, ',');
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false, started = false;
  const endRow = () => { row.push(field); field = ''; if (row.some(v => v.trim() !== '')) rows.push(row); row = []; started = false; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += c;
    } else if (c === '"' && !started) { quoted = true; started = true; }
    else if (c === delimiter) { row.push(field); field = ''; started = false; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; endRow(); }
    else { field += c; started = true; }
  }
  if (quoted) throw new CsvImportError('Fichier CSV invalide : guillemet non fermé.');
  if (field !== '' || row.length) endRow();
  if (rows.length > MAX_CSV_ROWS + 1) throw new CsvImportError('Fichier CSV trop volumineux.');
  return rows;
}

type Order = 'dmy' | 'mdy';
export function parseDate(raw: string, order: Order): string | null {
  const v = raw.trim().replace(/T.*$/, '').replace(/\s.*$/, '');
  let y: string, m: string, d: string, match: RegExpMatchArray | null;
  if ((match = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) [, y, m, d] = match;
  else if ((match = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) { y = match[3]; [m, d] = order === 'dmy' ? [match[2], match[1]] : [match[1], match[2]]; }
  else return null;
  const date = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return isCivilDate(date) ? date : null;
}
// Si un jour dépasse 12 en deuxième position, le fichier est au format mois/jour. Sinon jour/mois (usage français).
function detectOrder(values: string[]): { order: Order; ambiguous: boolean } {
  let dmy = false, mdy = false, slashed = false;
  for (const v of values) {
    const m = v.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{4}/);
    if (!m) continue;
    slashed = true;
    if (Number(m[1]) > 12) dmy = true;
    if (Number(m[2]) > 12) mdy = true;
  }
  return { order: mdy && !dmy ? 'mdy' : 'dmy', ambiguous: slashed && !dmy && !mdy };
}

const truthy = (v: string) => ['true', 'vrai', 'oui', 'yes', 'y', 'x', '1'].includes(fold(v));
const falsy = (v: string) => ['false', 'faux', 'non', 'no', 'n', '0'].includes(fold(v));
const toNumber = (v: string) => { const n = Number(v.trim().replace(',', '.')); return v.trim() !== '' && Number.isFinite(n) ? n : null; };

function genericFlow(v: string): Flow | 'spotting' | null {
  const k = fold(v);
  if (['none', 'aucun', 'aucune', 'non', 'no', 'pas de flux', 'nothing'].includes(k)) return 'none';
  if (['spotting', 'pertes', 'petites pertes', 'saignotements'].includes(k)) return 'spotting';
  if (['light', 'leger', 'legere', 'faible', 'low'].includes(k)) return 'light';
  if (['medium', 'moyen', 'moyenne', 'normal', 'modere'].includes(k)) return 'medium';
  if (['heavy', 'abondant', 'abondante', 'fort', 'forte', 'important', 'high'].includes(k)) return 'heavy';
  return null;
}
function genericLevel(v: string): number | null {
  if (truthy(v) && fold(v) !== '1') return 1;
  if (falsy(v) && fold(v) !== '0') return 0;
  const n = toNumber(v);
  if (n !== null && Number.isInteger(n) && n >= 0 && n <= 3) return n;
  const k = fold(v);
  const words: Record<string, number> = { aucun: 0, aucune: 0, none: 0, leger: 1, legere: 1, mild: 1, light: 1, modere: 2, moderee: 2, moderate: 2, fort: 3, forte: 3, severe: 3, intense: 3 };
  return k in words ? words[k] : null;
}

// Alias de colonnes (comparés sans accents ni casse).
const aliases: Record<string, string[]> = {
  date: ['date', 'jour', 'day'],
  flow: ['flow', 'flux', 'bleeding', 'regles', 'saignement', 'period', 'menstrual flow'],
  spotting: ['spotting', 'petites pertes', 'pertes'],
  pain: ['pain', 'douleur', 'douleurs', 'cramps', 'crampes'],
  headache: ['headache', 'mal de tete', 'maux de tete', 'migraine'],
  fatigue: ['fatigue', 'tiredness'],
  bloating: ['bloating', 'ballonnements', 'ballonnement'],
  mood: ['mood', 'humeur'],
  notes: ['notes', 'note', 'comment', 'comments', 'commentaire', 'commentaires'],
  temperature: ['temperature', 'bbt', 'basal temperature', 'temperature basale', 'temp'],
};
const dripColumns: Record<string, true> = {};
for (const c of ['temperature.value','temperature.exclude','temperature.time','temperature.note','bleeding.value','bleeding.exclude','mucus.feeling','mucus.texture','mucus.value','mucus.exclude','cervix.opening','cervix.firmness','cervix.position','cervix.exclude','note.value','desire.value','sex.solo','sex.partner','sex.condom','sex.pill','sex.iud','sex.patch','sex.ring','sex.implant','sex.diaphragm','sex.none','sex.other','sex.note','pain.cramps','pain.ovulationPain','pain.headache','pain.backache','pain.nausea','pain.tenderBreasts','pain.migraine','pain.other','pain.note','mood.happy','mood.sad','mood.stressed','mood.balanced','mood.fine','mood.anxious','mood.energetic','mood.fatigue','mood.angry','mood.other','mood.note']) dripColumns[c] = true;

const dripMoods: Record<string, string> = { happy: 'joyeuse', sad: 'triste', stressed: 'stressée', balanced: 'équilibrée', fine: 'ça va', anxious: 'anxieuse', energetic: 'pleine d’énergie', angry: 'en colère', other: 'autre humeur' };
const dripPains: Record<string, string> = { cramps: 'crampes', ovulationPain: 'douleur d’ovulation', headache: 'maux de tête', backache: 'mal de dos', nausea: 'nausées', tenderBreasts: 'seins sensibles', migraine: 'migraine', other: 'autre douleur' };

export const temperatureField = (now: string): CustomField => ({ id: 'lunea.temperature', label: 'Température basale (°C)', type: 'number', archived: false, createdAt: now, updatedAt: now });
export const mucusField = (now: string): CustomField => ({ id: 'lunea.mucus', label: 'Glaire cervicale', type: 'text', archived: false, createdAt: now, updatedAt: now });

export interface CsvImportOptions { now?: Date; makeId?: () => string }

/** Convertit le texte CSV en instantané portable. Toute erreur laisse le journal intact : rien n'est écrit ici. */
export function importCsv(text: string, options: CsvImportOptions = {}): { snapshot: DataSnapshot; report: CsvImportReport } {
  if (text.length > MAX_CSV_LENGTH) throw new CsvImportError('Fichier CSV trop volumineux.');
  const now = options.now ?? new Date();
  const stamp = now.toISOString().replace(/\.\d{3}Z$/, '.000Z');
  const today = localToday(now);
  let counter = 0;
  const makeId = options.makeId ?? (() => `csv-${stamp}-${counter++}`);
  const table = parseCsv(text);
  if (table.length < 2) throw new CsvImportError('Fichier CSV vide ou sans en-tête.');
  const header = table[0].map(h => h.trim());
  const drip = header.includes('date') && header.some(h => h === 'bleeding.value' || h === 'temperature.value' || h === 'note.value');
  const nc = !drip && header.includes('Date') && header.includes('Menstruation') && header.includes('Menstruation Quantity');
  const ncColumns = ['Date', 'Temperature', 'Menstruation', 'Menstruation Quantity', 'Data Flag'];
  const index = new Map<string, number>();
  const ignored: string[] = [];
  if (nc) header.forEach((h, i) => { if (ncColumns.includes(h)) index.set(h, i); else if (h) ignored.push(h); });
  else if (drip) header.forEach((h, i) => { if (dripColumns[h]) index.set(h, i); else if (h !== 'date' && h !== 'isCycleStart') ignored.push(h); });
  else {
    header.forEach((h, i) => {
      const key = Object.keys(aliases).find(k => aliases[k].includes(fold(h)));
      if (key && !index.has(key)) index.set(key, i); else if (h) ignored.push(h);
    });
  }
  const dateColumn = nc ? header.indexOf('Date') : drip ? header.indexOf('date') : (index.get('date') ?? -1);
  if (dateColumn < 0) throw new CsvImportError('Colonne de date introuvable. Le fichier doit contenir une colonne « date ».');
  if (!drip && !nc && [...index.keys()].every(k => k === 'date')) throw new CsvImportError('Aucune colonne reconnue : flux, douleur, fatigue, notes, température…');

  let assumedMedium = 0;
  const body = table.slice(1);
  const { order, ambiguous } = detectOrder(body.map(r => r[dateColumn] ?? ''));
  const report: CsvImportReport = { format: nc ? 'naturalcycles' : drip ? 'drip' : 'generic', rows: body.length, imported: 0, skipped: { empty: 0, invalidDate: 0, future: 0, duplicate: 0 }, ignoredColumns: ignored, warnings: [] };
  if (ambiguous) report.warnings.push('Les dates sont lues au format jour/mois/année. Vérifiez l’aperçu.');
  if (nc) report.warnings.push('Format Natural Cycles lu d’après le fichier « Daily Entries.csv » tel que décrit par un convertisseur tiers, sans garantie : seuls la température, les règles, le spotting, les crampes, le mal de dos, les maux de tête et les nausées sont importés. Les durées de cycle et les débuts de cycle ne figurent pas dans l’export, Lunea les déduit du flux. Natural Cycles n’enregistre pas d’intensité de douleur : importée comme « léger ».');
  if (drip) report.warnings.push('Drip n’enregistre pas l’intensité des douleurs : les douleurs et maux de tête importés sont notés « léger ». Les notes de Drip sont en minuscules.');

  const entries: JournalEntry[] = [], fields = new Map<string, CustomField>(), seen = new Set<string>();
  let unreadable = 0, assumedFlow = 0;
  const cell = (row: string[], key: string) => { const i = index.get(key); return i === undefined ? '' : (row[i] ?? '').trim(); };

  for (const row of body) {
    const date = parseDate(row[dateColumn] ?? '', order);
    if (!date) { report.skipped.invalidDate++; continue; }
    if (date > today) { report.skipped.future++; continue; }
    if (seen.has(date)) { report.skipped.duplicate++; continue; }
    const symptoms: Partial<Record<Symptom, number>> = {};
    const customValues: Record<string, CustomValue> = {};
    const extras: string[] = [];
    let flow: Flow | undefined, spotting: boolean | undefined, notes = '';

    if (nc) {
      const menstruation = cell(row, 'Menstruation'), quantity = fold(cell(row, 'Menstruation Quantity')), flag = cell(row, 'Data Flag').toUpperCase();
      if (fold(menstruation) === 'spotting') spotting = true;
      else if (quantity === 'heavy' || quantity === 'medium' || quantity === 'light') flow = quantity;
      else if (menstruation) { flow = 'medium'; assumedMedium++; }
      const raw = toNumber(cell(row, 'Temperature'));
      if (raw !== null && !flag.includes('DEVIATION')) {
        // Au-dessus de 40, la valeur est supposée en °F (règle du convertisseur de référence).
        const temp = raw > 40 ? Math.round(((raw - 32) * 5 / 9) * 100) / 100 : raw;
        if (temp >= 30 && temp <= 45) { customValues['lunea.temperature'] = temp; fields.set('lunea.temperature', temperatureField(stamp)); } else unreadable++;
      }
      if (flag.includes('PAIN_CRAMPS') || flag.includes('PAIN_BACKACHE')) symptoms.pain = 1;
      if (flag.includes('PAIN_HEADACHE')) symptoms.headache = 1;
      if (flag.includes('PAIN_NAUSEOUS')) extras.push('Douleurs : nausées');
    } else if (drip) {
      const bleeding = toNumber(cell(row, 'bleeding.value'));
      if (bleeding !== null && !truthy(cell(row, 'bleeding.exclude'))) {
        if (bleeding === 0) spotting = true; else if (bleeding >= 1 && bleeding <= 3) flow = (['light', 'medium', 'heavy'] as const)[bleeding - 1]; else unreadable++;
      }
      const temp = toNumber(cell(row, 'temperature.value'));
      if (temp !== null && !truthy(cell(row, 'temperature.exclude'))) {
        if (temp >= 30 && temp <= 45) { customValues['lunea.temperature'] = temp; fields.set('lunea.temperature', temperatureField(stamp)); } else unreadable++;
      }
      const feeling = toNumber(cell(row, 'mucus.feeling')), texture = toNumber(cell(row, 'mucus.texture'));
      if (!truthy(cell(row, 'mucus.exclude')) && (feeling !== null || texture !== null)) {
        const label = texture === 2 ? 'Filante' : texture === 1 ? 'Crémeuse' : feeling !== null && feeling >= 2 ? 'Aqueuse' : feeling === 0 ? 'Absente' : null;
        if (label) { customValues['lunea.mucus'] = label; fields.set('lunea.mucus', mucusField(stamp)); }
      }
      if (['cramps', 'ovulationPain', 'backache', 'other'].some(k => truthy(cell(row, `pain.${k}`)))) symptoms.pain = 1;
      if (truthy(cell(row, 'pain.headache')) || truthy(cell(row, 'pain.migraine'))) symptoms.headache = 1;
      if (truthy(cell(row, 'mood.fatigue'))) symptoms.fatigue = 1;
      const pains = Object.keys(dripPains).filter(k => truthy(cell(row, `pain.${k}`))).map(k => dripPains[k]);
      if (pains.length) extras.push(`Douleurs : ${pains.join(', ')}`);
      const moods = Object.keys(dripMoods).filter(k => truthy(cell(row, `mood.${k}`))).map(k => dripMoods[k]);
      if (moods.length) extras.push(`Humeur : ${moods.join(', ')}`);
      notes = cell(row, 'note.value');
    } else {
      const f = cell(row, 'flow');
      if (f) { const parsed = genericFlow(f); if (parsed === 'spotting') spotting = true; else if (parsed) flow = parsed; else if (truthy(f)) { flow = 'medium'; assumedFlow++; } else unreadable++; }
      const s = cell(row, 'spotting');
      if (s) { if (truthy(s)) spotting = true; else if (falsy(s)) spotting ??= false; else unreadable++; }
      for (const key of ['pain', 'headache', 'fatigue', 'bloating', 'mood'] as const) {
        const v = cell(row, key);
        if (!v) continue;
        const level = genericLevel(v);
        if (level === null) unreadable++; else symptoms[key] = level;
      }
      const t = cell(row, 'temperature');
      if (t) { const n = toNumber(t); if (n !== null && n >= 30 && n <= 45) { customValues['lunea.temperature'] = n; fields.set('lunea.temperature', temperatureField(stamp)); } else unreadable++; }
      notes = cell(row, 'notes');
    }
    if (extras.length) notes = [notes, ...extras].filter(Boolean).join('\n');
    if (flow === undefined && spotting === undefined && !Object.keys(symptoms).length && !Object.keys(customValues).length && !notes) { report.skipped.empty++; continue; }
    seen.add(date);
    entries.push({ id: makeId(), date, ...(flow ? { flow } : {}), ...(spotting !== undefined ? { spotting } : {}), symptoms, notes: notes.slice(0, 2000), customValues, createdAt: stamp, updatedAt: stamp });
  }
  if (assumedMedium) report.warnings.push(`${assumedMedium} jour${assumedMedium > 1 ? 's' : ''} de règles sans quantité importé${assumedMedium > 1 ? 's' : ''} avec un flux moyen.`);
  if (assumedFlow) report.warnings.push(`${assumedFlow} jour${assumedFlow > 1 ? 's' : ''} de règles indiqué${assumedFlow > 1 ? 's' : ''} par oui/vrai sans intensité : flux « moyen » supposé.`);
  if (unreadable) report.warnings.push(`${unreadable} valeur${unreadable > 1 ? 's' : ''} non reconnue${unreadable > 1 ? 's' : ''} ignorée${unreadable > 1 ? 's' : ''}.`);
  if (!entries.length) throw new CsvImportError('Aucune journée importable dans ce fichier.');
  entries.sort((a, b) => a.date.localeCompare(b.date));
  report.imported = entries.length;
  // Seuls les champs santé standards de Lunea sont créés ; les réglages ne sont jamais modifiés par l'import.
  const snapshot = validateSnapshot({ schemaVersion: 1, entries, customFields: [...fields.values()], settings: { ...DEFAULT_SETTINGS } });
  return { snapshot, report };
}

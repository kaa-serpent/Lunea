import { isCivilDate } from '../contracts';
import type { DataSnapshot, JournalEntry, CustomField, PortableSettings } from '../contracts';

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string';
const timestamp = (v: unknown) => text(v) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(v) && Number.isFinite(Date.parse(v));
const symptoms = new Set(['pain', 'headache', 'fatigue', 'bloating', 'mood']);
const flows = new Set(['none', 'light', 'medium', 'heavy']);
export function validEntry(v: unknown): v is JournalEntry {
  if (!record(v) || !text(v.id) || !v.id || !isCivilDate(v.date) || !text(v.notes) || !timestamp(v.createdAt) || !timestamp(v.updatedAt) || !record(v.symptoms) || !record(v.customValues)) return false;
  if (v.flow !== undefined && (!text(v.flow) || !flows.has(v.flow))) return false;
  if (v.spotting !== undefined && typeof v.spotting !== 'boolean') return false;
  return Object.entries(v.symptoms).every(([k, x]) => symptoms.has(k) && typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 10)
    && Object.values(v.customValues).every(x => typeof x === 'string' || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x)));
}
function validField(v: unknown): v is CustomField {
  return record(v) && text(v.id) && !!v.id && text(v.label) && !!v.label.trim() && (v.type === 'text' || v.type === 'number' || v.type === 'boolean') && typeof v.archived === 'boolean' && timestamp(v.createdAt) && timestamp(v.updatedAt);
}
function validSettings(v: unknown): v is PortableSettings {
  if (!record(v)) return false;
  if (v.theme !== undefined && !['light', 'dark', 'plum', 'system'].includes(v.theme as string)) return false;
  if ([v.periodFree, v.discreet, v.widgetEnabled, v.encouragementsEnabled].some(x => x !== undefined && typeof x !== 'boolean')) return false;
  if (v.events !== undefined && (!Array.isArray(v.events) || !v.events.every(e =>
    record(e) && text(e.name) && !!e.name.trim() && e.name.length <= 80 &&
    isCivilDate(e.from) && isCivilDate(e.to) && e.from <= e.to
  ))) return false;
  // Seven weekly triggers per slot at most, below iOS's 64 scheduled notifications.
  if (v.routines !== undefined && (!Array.isArray(v.routines) || v.routines.length > 7 || !v.routines.every(r =>
    record(r) && (r.kind === 'medicine' || r.kind === 'pill') && text(r.time) &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.time) && Array.isArray(r.weekdays) &&
    r.weekdays.length > 0 && new Set(r.weekdays).size === r.weekdays.length &&
    r.weekdays.every((day: unknown) => typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 7)
  ))) return false;
  if (v.alerts !== undefined && (!record(v.alerts) || !Object.entries(v.alerts).every(([key, time]) =>
    ['period', 'symptoms', 'pill', 'medicine', 'appointment', 'monthly'].includes(key) && text(time) &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time.slice(-5)) &&
    (key === 'appointment' ? time.length === 16 && time[10] === 'T' && isCivilDate(time.slice(0, 10)) : time.length === 5)
  ))) return false;
  return record(v) && v.locale === 'fr' && typeof v.predictionsPaused === 'boolean' && typeof v.reminderEnabled === 'boolean' && Number.isInteger(v.reminderHour) && (v.reminderHour as number) >= 0 && (v.reminderHour as number) <= 23 && Number.isInteger(v.reminderMinute) && (v.reminderMinute as number) >= 0 && (v.reminderMinute as number) <= 59 && typeof v.lockEnabled === 'boolean';
}
/** Validate untrusted backup contents before any merge or persistence. */
export function validateSnapshot(value: unknown): DataSnapshot {
  if (!record(value) || value.schemaVersion !== 1 || !Array.isArray(value.entries) || !Array.isArray(value.customFields) || !validSettings(value.settings) || !value.entries.every(validEntry) || !value.customFields.every(validField)) throw new Error('Données de sauvegarde invalides');
  const entries = value.entries as JournalEntry[], fields = value.customFields as CustomField[];
  if (new Set(entries.map(e => e.id)).size !== entries.length || new Set(entries.map(e => e.date)).size !== entries.length || new Set(fields.map(f => f.id)).size !== fields.length) throw new Error('Identifiants ou dates en double dans la sauvegarde');
  const types = new Map(fields.map(field => [field.id, field.type]));
  for (const entry of entries) {
    for (const [id, customValue] of Object.entries(entry.customValues)) {
      const fieldType = types.get(id);
      if (!fieldType || typeof customValue !== (fieldType === 'text' ? 'string' : fieldType)) throw new Error('Valeur personnalisée sans champ compatible');
    }
  }
  // Copy only the portable root properties, excluding repository metadata.
  return JSON.parse(JSON.stringify({ schemaVersion: 1, entries, customFields: fields, settings: value.settings })) as DataSnapshot;
}

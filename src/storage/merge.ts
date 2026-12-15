import { DEFAULT_SETTINGS } from '../contracts';
import type { CustomField, DataSnapshot, ImportPreview, JournalEntry, RepositorySnapshot } from '../contracts';
import { validateSnapshot } from './validation';

// Stable canonical representation makes duplicate detection independent of object key order.
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value as Record<string, unknown>).filter(([,v]) => v !== undefined).sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
export function mergeImport(local: RepositorySnapshot, input: DataSnapshot): { preview: ImportPreview; merged: DataSnapshot } {
  const incoming = validateSnapshot(input);
  const entries = local.entries.map(e => JSON.parse(JSON.stringify(e)) as JournalEntry);
  const fields = local.customFields.map(f => ({ ...f }));
  const conflicts: JournalEntry[] = [], fieldConflicts: CustomField[] = [];
  let added = 0, duplicates = 0;
  const incompatibleFields = new Set<string>();
  for (const field of incoming.customFields) {
    const existing = fields.find(f => f.id === field.id);
    if (!existing) fields.push(field);
    else if (canonical(existing) !== canonical(field)) {
      fieldConflicts.push(field);
      if (existing.type !== field.type) incompatibleFields.add(field.id);
    }
  }
  for (const entry of incoming.entries) {
    if (Object.keys(entry.customValues).some(id => incompatibleFields.has(id))) {
      conflicts.push(entry);
      continue;
    }
    const existing = entries.find(e => e.id === entry.id || e.date === entry.date);
    if (!existing) { entries.push(entry); added++; }
    else if (canonical(existing) === canonical(entry)) duplicates++;
    else conflicts.push(entry);
  }
  const dates = incoming.entries.map(e => e.date).sort();
  const preview = { revision: local.revision, snapshot: incoming, added, duplicates, conflicts, fieldConflicts, period: dates.length ? { start: dates[0], end: dates[dates.length - 1] } : null };
  // Restoring a file must never subscribe this device to additional notifications.
  const events = [...(local.settings.events ?? [])];
  for (const event of incoming.settings.events ?? []) {
    if (!events.some(item => item.name === event.name && item.from === event.from && item.to === event.to)) events.push(event);
  }
  // Only a backup that carries its own preferences may replace them; CSV/Clue/Flo imports use the defaults and must keep local ones.
  const incomingHasPreferences = canonical({ ...incoming.settings, events: undefined }) !== canonical({ ...DEFAULT_SETTINGS, events: undefined });
  const settings = local.entries.length === 0 && incomingHasPreferences ? { ...incoming.settings, lockEnabled: local.settings.lockEnabled,
    encouragementsEnabled: local.settings.encouragementsEnabled,
    widgetEnabled: local.settings.widgetEnabled, routines: local.settings.routines,
    alerts: local.settings.alerts, reminderEnabled: local.settings.reminderEnabled,
    discreet: local.settings.discreet, periodFree: local.settings.periodFree } : { ...local.settings };
  if (events.length) settings.events = events;
  return { preview, merged: { schemaVersion: 1, entries, customFields: fields, settings } };
}



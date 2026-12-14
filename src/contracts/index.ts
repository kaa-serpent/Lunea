export type CivilDate = string;
export type Flow = 'none' | 'light' | 'medium' | 'heavy';
export type Symptom = 'pain' | 'headache' | 'fatigue' | 'bloating' | 'mood';
export type CustomValue = string | number | boolean;
export interface JournalEntry {
  id: string;
  date: CivilDate;
  flow?: Flow;
  spotting?: boolean;
  /** Missing means unreported; zero explicitly means absent. */
  symptoms: Partial<Record<Symptom, number>>;
  notes: string;
  customValues: Record<string, CustomValue>;
  createdAt: string;
  updatedAt: string;
}
export interface CustomField {
  id: string;
  label: string;
  type: 'text' | 'number' | 'boolean';
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface CalendarEvent { name: string; from: CivilDate; to: CivilDate }
export interface Routine { kind: 'medicine' | 'pill'; time: string; weekdays: number[] }

export interface PortableSettings {
  encouragementsEnabled?: boolean;
  widgetEnabled?: boolean;
  events?: CalendarEvent[];
  routines?: Routine[];
  periodFree?: boolean;
  theme?: 'light' | 'dark' | 'plum' | 'system';
  discreet?: boolean;
  alerts?: Partial<Record<'period' | 'symptoms' | 'pill' | 'medicine' | 'appointment' | 'monthly', string>>;
  locale: 'fr';
  predictionsPaused: boolean;
  reminderEnabled: boolean;
  reminderHour: number;
  reminderMinute: number;
  lockEnabled: boolean;
}
export const DEFAULT_SETTINGS: PortableSettings = {
  locale: 'fr', predictionsPaused: false, reminderEnabled: false,
  reminderHour: 20, reminderMinute: 0, lockEnabled: false,
};
export interface DataSnapshot {
  schemaVersion: 1;
  entries: JournalEntry[];
  customFields: CustomField[];
  settings: PortableSettings;
}
export interface RepositorySnapshot extends DataSnapshot { revision: number }
export interface ImportPreview {
  revision: number;
  snapshot: DataSnapshot;
  added: number;
  duplicates: number;
  conflicts: JournalEntry[];
  fieldConflicts: CustomField[];
  period: { start: CivilDate; end: CivilDate } | null;
}
export interface ImportResult { added: number; duplicates: number; conflicts: JournalEntry[]; fieldConflicts: CustomField[] }
export interface JournalRepository {
  snapshot(): Promise<RepositorySnapshot>;
  saveEntry(entry: JournalEntry, newFields?: CustomField[]): Promise<void>;
  deleteEntry(id: string): Promise<void>;
  updateSettings(settings: Partial<PortableSettings>): Promise<void>;
  upsertField(field: CustomField): Promise<void>;
  previewImport(snapshot: DataSnapshot): Promise<ImportPreview>;
  /** Reject stale previews; merge atomically, retaining local conflicting values. */
  applyImport(preview: ImportPreview): Promise<ImportResult>;
  erase(): Promise<void>;
}
export function isCivilDate(value: unknown): value is CivilDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}
export function addDays(date: CivilDate, days: number): CivilDate {
  if (!isCivilDate(date) || !Number.isInteger(days)) throw new Error('Date civile invalide');
  const parsed = new Date(`${date}T12:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}
export function daysBetween(start: CivilDate, end: CivilDate): number {
  if (!isCivilDate(start) || !isCivilDate(end)) throw new Error('Date civile invalide');
  return Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86400000);
}
export function localToday(now = new Date()): CivilDate {
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
}



import { localToday, type CivilDate, type DataSnapshot } from '../contracts';
import { files } from '../platform/files';
import { exportSnapshot } from './client';
import { MAX_BACKUP_TEXT_LENGTH } from './codec';
import { importClue } from './clueImport';
import { importFlo } from './floImport';
import { importCsv, MAX_CSV_LENGTH, type CsvImportReport } from './csvImport';

export { decryptBackup, deriveKey, exportSnapshot } from './client';
export { BackupError, createBackupCodec } from './codec';
export { CsvImportError, type CsvImportReport } from './csvImport';
export { backupReminderDue, forgetBackupDates, lastBackupDate, recordBackup, snoozeBackupReminder } from './history';

export interface PreparedBackup { name: string; text: string; date: CivilDate }

/** Slow step. Saving is a second gesture: a share needs a recent tap, which the derivation would outlast. */
export async function prepareBackup(snapshot: DataSnapshot, passphrase: string): Promise<PreparedBackup> {
  const date = localToday();
  return { name: `Lunea-${date}.lunea`, text: await exportSnapshot(snapshot, passphrase), date };
}
/** Call directly from a tap. No result proves that the file was kept. */
export const saveBackup = (backup: PreparedBackup) => files.save(backup.name, 'application/octet-stream', backup.text);

/** No type filter: iOS greys out files whose extension it does not know. */
export const pickBackupFile = () => files.pick('', MAX_BACKUP_TEXT_LENGTH);

/** Lit un export CSV (Drip, colonnes courantes) ou JSON (Clue measurement.json, Flo) d'une autre application. */
export async function pickCsv(): Promise<{ snapshot: DataSnapshot; report: CsvImportReport } | null> {
  const file = await files.pick('.csv,.txt,.json,text/csv,text/plain,application/json', MAX_CSV_LENGTH);
  if (!file) return null;
  const { text } = file, options = { makeId: () => crypto.randomUUID() };
  if (!/^\s*[\[{]/.test(text.replace(/^\uFEFF/, ''))) return importCsv(text, options);
  return text.includes('"operationalData"') ? importFlo(text, options) : importClue(text, options);
}

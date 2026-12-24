import sodium from 'libsodium-wrappers-sumo';
import type { DataSnapshot } from '../contracts';
import { files } from '../platform/files';
import { createBackupCodec, MAX_BACKUP_TEXT_LENGTH, type Sodium } from './codec';
import { importClue } from './clueImport';
import { importFlo } from './floImport';
import { importCsv, MAX_CSV_LENGTH, type CsvImportReport } from './csvImport';

const codec = createBackupCodec(sodium as unknown as Sodium);
export const exportSnapshot = codec.exportSnapshot;
export const decryptBackup = codec.decryptBackup;
export { BackupError, createBackupCodec } from './codec';
export { CsvImportError, type CsvImportReport } from './csvImport';

export async function exportToFile(snapshot: DataSnapshot, passphrase: string) {
  return files.save(`Lunea-${Date.now()}.lunea`, 'application/octet-stream', await exportSnapshot(snapshot, passphrase));
}
export async function shareBackup(snapshot: DataSnapshot, passphrase: string): Promise<void> {
  await exportToFile(snapshot, passphrase);
}

export async function pickBackup(passphrase: string): Promise<DataSnapshot | null> {
  const file = await files.pick('*/*', MAX_BACKUP_TEXT_LENGTH);
  return file && decryptBackup(file.text, passphrase);
}

/** Lit un export CSV (Drip, colonnes courantes) ou JSON (Clue measurement.json, Flo) d'une autre application. */
export async function pickCsv(): Promise<{ snapshot: DataSnapshot; report: CsvImportReport } | null> {
  const file = await files.pick('.csv,.txt,.json,text/csv,text/plain,application/json', MAX_CSV_LENGTH);
  if (!file) return null;
  const { text } = file, options = { makeId: () => crypto.randomUUID() };
  if (!/^\s*[\[{]/.test(text.replace(/^\uFEFF/, ''))) return importCsv(text, options);
  return text.includes('"operationalData"') ? importFlo(text, options) : importClue(text, options);
}

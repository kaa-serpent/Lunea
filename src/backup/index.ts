import * as sodium from 'react-native-libsodium';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import type { DataSnapshot } from '../contracts';
import { createBackupCodec, MAX_BACKUP_TEXT_LENGTH, BackupError, type Sodium } from './codec';
import { importClue } from './clueImport';
import { importFlo } from './floImport';
import { importCsv, MAX_CSV_LENGTH, CsvImportError, type CsvImportReport } from './csvImport';

const codec = createBackupCodec(sodium as unknown as Sodium);
export const exportSnapshot = codec.exportSnapshot;
export const decryptBackup = codec.decryptBackup;
export { BackupError, createBackupCodec } from './codec';
export { CsvImportError, type CsvImportReport } from './csvImport';

export async function exportToFile(snapshot: DataSnapshot, passphrase: string): Promise<void> {
  const encrypted = await exportSnapshot(snapshot, passphrase);
  if (Platform.OS === 'android') {
    const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!permission.granted) return;
    const uri = await FileSystem.StorageAccessFramework.createFileAsync(permission.directoryUri, `Lunea-${Date.now()}.lunea`, 'application/octet-stream');
    try { await FileSystem.StorageAccessFramework.writeAsStringAsync(uri, encrypted); }
    catch (error) { await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined); throw error; }
  } else if (Platform.OS === 'ios') {
    await shareEncrypted(encrypted);
  } else throw new Error('Plateforme non prise en charge.');
}

async function shareEncrypted(encrypted: string): Promise<void> {
  if (!FileSystem.cacheDirectory || !(await Sharing.isAvailableAsync())) throw new Error('Le partage de fichiers est indisponible.');
  const uri = `${FileSystem.cacheDirectory}Lunea-${Date.now()}.lunea`;
  try { await FileSystem.writeAsStringAsync(uri, encrypted); await Sharing.shareAsync(uri, { mimeType: 'application/octet-stream', UTI: 'public.data' }); }
  finally { await FileSystem.deleteAsync(uri, { idempotent: true }); }
}

/** Ouvre la feuille de partage du système (AirDrop, Nearby Share, câble, messagerie…) avec le fichier chiffré.
 * Le fichier temporaire du cache est supprimé dès que la feuille se ferme. Aucun réseau n’est utilisé par Lunea. */
export async function shareBackup(snapshot: DataSnapshot, passphrase: string): Promise<void> {
  await shareEncrypted(await exportSnapshot(snapshot, passphrase));
}

export async function pickBackup(passphrase: string): Promise<DataSnapshot | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  try {
    if (asset.size !== undefined && asset.size > MAX_BACKUP_TEXT_LENGTH) throw new BackupError('size', 'Sauvegarde trop volumineuse.');
    // The legacy Expo FileSystem API always includes `size` in file metadata;
    // its InfoOptions only supports the optional MD5 flag in Expo 55.
    const info = await FileSystem.getInfoAsync(asset.uri);
    if (!info.exists || typeof info.size !== 'number' || info.size > MAX_BACKUP_TEXT_LENGTH) throw new BackupError('size', 'Sauvegarde inaccessible ou trop volumineuse.');
    return await decryptBackup(await FileSystem.readAsStringAsync(asset.uri), passphrase);
  } finally { await FileSystem.deleteAsync(asset.uri, { idempotent: true }); }
}

/** Lit un export CSV (Drip, colonnes courantes) ou JSON (Clue measurement.json, Flo) d'une autre application. Le fichier copié dans le cache est toujours supprimé. */
export async function pickCsv(): Promise<{ snapshot: DataSnapshot; report: CsvImportReport } | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/csv', 'application/vnd.ms-excel', 'application/json'], copyToCacheDirectory: true, multiple: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  try {
    const info = await FileSystem.getInfoAsync(asset.uri);
    if (!info.exists || typeof info.size !== 'number' || info.size > MAX_CSV_LENGTH) throw new CsvImportError('Fichier CSV inaccessible ou trop volumineux.');
    const text = await FileSystem.readAsStringAsync(asset.uri), options = { makeId: () => Crypto.randomUUID() };
    if (!/^\s*[\[{]/.test(text.replace(/^\uFEFF/, ''))) return importCsv(text, options);
    return text.includes('"operationalData"') ? importFlo(text, options) : importClue(text, options);
  } finally { await FileSystem.deleteAsync(asset.uri, { idempotent: true }); }
}

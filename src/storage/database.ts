import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import { DEFAULT_SETTINGS } from '../contracts';
import type { RepositorySnapshot } from '../contracts';
import { canonical } from './merge';
import { validateSnapshot } from './validation';

const DATABASE = 'lunea.encrypted.db';
const LEGACY_DATABASE = 'lunea.db';
const KEY_NAME = 'lunea.database.key.v1';
const KEY_OPTIONS = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const SQLITE_HEADER = 'U1FMaXRlIGZvcm1hdCAzAA==';
const empty = (): RepositorySnapshot => ({ schemaVersion: 1, revision: 0, entries: [], customFields: [], settings: { ...DEFAULT_SETTINGS } });
const path = (name: string) => {
  const directory = SQLite.defaultDatabaseDirectory;
  return `${directory.startsWith('file://') ? directory : `file://${directory}`}/${name}`;
};

async function databaseFilesExist(name: string): Promise<boolean> {
  const files = await Promise.all(['', '-wal', '-shm', '-journal'].map(suffix => FileSystem.getInfoAsync(path(name) + suffix)));
  return files.some(file => file.exists);
}

async function databaseKey(): Promise<string> {
  const key = await SecureStore.getItemAsync(KEY_NAME, KEY_OPTIONS);
  if (key !== null) {
    if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('Clé locale invalide ; journal conservé.');
    return key;
  }
  // An interrupted initialization or migration must never replace a missing key.
  if ((await Promise.all([DATABASE, LEGACY_DATABASE].map(databaseFilesExist))).some(Boolean)) {
    throw new Error('Clé locale indisponible ; journal conservé.');
  }
  const generated = Array.from(await Crypto.getRandomBytesAsync(32), byte => byte.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY_NAME, generated, KEY_OPTIONS);
  return generated;
}

async function keyedDatabase(key: string): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DATABASE, { useNewConnection: true });
  try {
    await db.execAsync(`PRAGMA key = "x'${key}'";`);
    const cipher = await db.getFirstAsync<Record<string, string>>('PRAGMA cipher_version');
    if (!cipher || !Object.values(cipher).some(value => typeof value === 'string' && value.length > 0)) {
      throw new Error('SQLCipher indisponible ; journal conservé.');
    }
    await db.getFirstAsync('SELECT count(*) AS count FROM sqlite_master');
    return db;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}

async function readState(db: SQLite.SQLiteDatabase): Promise<RepositorySnapshot> {
  const rows = await db.getAllAsync<{ id: number; revision: number; payload: string }>('SELECT id, revision, payload FROM journal_state');
  const row = rows[0];
  if (rows.length !== 1 || row.id !== 1 || !Number.isSafeInteger(row.revision) || row.revision < 0) throw new Error('Journal illisible ; données conservées.');
  return { ...validateSnapshot(JSON.parse(row.payload)), revision: row.revision };
}

async function readLegacy(key: string): Promise<RepositorySnapshot | null> {
  if (!(await FileSystem.getInfoAsync(path(LEGACY_DATABASE))).exists) {
    if (await databaseFilesExist(LEGACY_DATABASE)) throw new Error('Journal incomplet ; fichiers conservés.');
    return null;
  }
  // Only an exact plaintext SQLite header authorizes an unkeyed read. A wrong key
  // or damaged encrypted database must never trigger a plaintext fallback/reset.
  const header = await FileSystem.readAsStringAsync(path(LEGACY_DATABASE), { encoding: 'base64', position: 0, length: 16 });
  const db = await SQLite.openDatabaseAsync(LEGACY_DATABASE, { useNewConnection: true });
  try {
    if (header !== SQLITE_HEADER) await db.execAsync(`PRAGMA key = "x'${key}'";`);
    await db.execAsync('PRAGMA query_only = ON');
    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if (version?.user_version === 0) {
      const tables = await db.getFirstAsync<{ count: number }>("SELECT count(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
      if (tables?.count === 0) return empty();
    }
    if (version?.user_version !== 1) throw new Error('Version du journal non prise en charge ; données conservées.');
    const tables = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
    if (tables.length !== 1 || tables[0].name !== 'journal_state') throw new Error('Structure du journal non reconnue ; données conservées.');
    return await readState(db);
  } finally {
    await db.closeAsync();
  }
}

async function digest(state: RepositorySnapshot): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, canonical(state));
}

async function finishMigration(db: SQLite.SQLiteDatabase, key: string, requireCleanup = false): Promise<void> {
  const receipt = await db.getFirstAsync<{ source_digest: string; verified: number }>('SELECT source_digest, verified FROM migration_receipt WHERE id = 1');
  if (!receipt) return;
  if (receipt.verified === 0) {
    if (await digest(await readState(db)) !== receipt.source_digest) throw new Error('Vérification du journal impossible ; copie précédente conservée.');
    // Persist verification before allowing user edits. Cleanup may be retried
    // later, when the encrypted journal legitimately has a newer revision.
    await db.runAsync('UPDATE migration_receipt SET verified = 1 WHERE id = 1');
  } else if (receipt.verified !== 1) {
    throw new Error('État de migration invalide ; copies conservées.');
  }
  const source = (await FileSystem.getInfoAsync(path(LEGACY_DATABASE))).exists ? await readLegacy(key) : null;
  if (source !== null) {
    if (await digest(source) !== receipt.source_digest) throw new Error('Le journal précédent a changé ; les deux copies sont conservées.');
    // The verified encrypted copy is already durable. A crash here leaves either
    // the source or its receipt, and the next startup completes cleanup safely.
  }
  try {
    // Expo's deleteDatabaseAsync removes only the main file. The receipt also
    // authorizes cleanup after an interruption between main and sidecar deletion.
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      await FileSystem.deleteAsync(path(LEGACY_DATABASE) + suffix, { idempotent: true });
    }
    await db.runAsync('DELETE FROM migration_receipt WHERE id = 1');
  } catch (error) {
    if (requireCleanup) throw error;
    // The verified encrypted journal is usable. Keep the receipt and retry
    // cleanup on the next launch instead of blocking the user on file cleanup.
  }
}

/** Complete old-file cleanup before an explicit erase may clear its verified copy. */
export async function cleanupMigrationSource(db: SQLite.SQLiteDatabase): Promise<void> {
  await finishMigration(db, await databaseKey(), true);
  // An unrelated legacy file without a receipt cannot be silently deleted, nor
  // can an erase claim success while that possible copy of the journal remains.
  if (await databaseFilesExist(LEGACY_DATABASE)) {
    throw new Error('Le journal précédent ne peut pas être effacé ; données conservées.');
  }
}

/** Initialize or recover local storage without user setup and without resetting data. */
export async function openJournalDatabase(): Promise<SQLite.SQLiteDatabase> {
  const key = await databaseKey();
  let db = await keyedDatabase(key);
  let closed = false;
  try {
    let verifyState: RepositorySnapshot | undefined;
    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if (version?.user_version === 0) {
      const tables = await db.getFirstAsync<{ count: number }>("SELECT count(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
      if (tables?.count !== 0) throw new Error('Journal non reconnu ; données conservées.');
      const source = await readLegacy(key);
      const state = source ?? empty();
      const sourceDigest = source === null ? null : await digest(source);
      // Expo's exclusive API opens an unkeyed connection. This private connection
      // remains keyed, and no repository operation can run before startup returns.
      await db.withTransactionAsync(async () => {
        await db.execAsync('CREATE TABLE journal_state (id INTEGER PRIMARY KEY CHECK(id = 1), revision INTEGER NOT NULL, payload TEXT NOT NULL); CREATE TABLE migration_receipt (id INTEGER PRIMARY KEY CHECK(id = 1), source_digest TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0, 1)));');
        const { revision, ...snapshot } = state;
        await db.runAsync('INSERT INTO journal_state (id, revision, payload) VALUES (1, ?, ?)', revision, JSON.stringify(snapshot));
        if (sourceDigest !== null) await db.runAsync('INSERT INTO migration_receipt (id, source_digest) VALUES (1, ?)', sourceDigest);
        await db.execAsync('PRAGMA user_version = 1');
      });
      verifyState = state;
    } else if (version?.user_version === 1) {
      const state = await readState(db);
      const receipt = await db.getFirstAsync('SELECT source_digest FROM migration_receipt WHERE id = 1');
      if (!receipt && await databaseFilesExist(LEGACY_DATABASE)) {
        // Recover an untouched destination created by an earlier startup that
        // missed a legacy file. Never replace observations or modified settings.
        const source = await readLegacy(key);
        if (source === null) throw new Error('Journal précédent introuvable ; copies conservées.');
        const sourceDigest = await digest(source);
        if (canonical(source) === canonical(empty())) {
          // A pristine old journal contains nothing to import. The current
          // keyed connection has already authenticated and validated its copy.
          await db.runAsync('INSERT INTO migration_receipt (id, source_digest, verified) VALUES (1, ?, 1)', sourceDigest);
        } else {
          if (canonical(state) !== canonical(empty())) throw new Error('Deux journaux distincts existent ; les deux copies sont conservées.');
          await db.withTransactionAsync(async () => {
            const { revision, ...snapshot } = source;
            await db.runAsync('UPDATE journal_state SET revision = ?, payload = ? WHERE id = 1', revision, JSON.stringify(snapshot));
            await db.runAsync('INSERT INTO migration_receipt (id, source_digest) VALUES (1, ?)', sourceDigest);
          });
          verifyState = source;
        }
      }
    } else {
      throw new Error('Version du journal non prise en charge ; données conservées.');
    }
    if (verifyState) {
      // Reopen with the key before deleting any old files, proving the new copy
      // is encrypted and survives closing its original connection.
      await db.closeAsync();
      closed = true;
      db = await keyedDatabase(key);
      closed = false;
      if (canonical(await readState(db)) !== canonical(verifyState)) throw new Error('Vérification du journal impossible ; copie précédente conservée.');
    }
    await readState(db);
    await finishMigration(db, key);
    return db;
  } catch (error) {
    if (!closed) await db.closeAsync();
    throw error;
  }
}

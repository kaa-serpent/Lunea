import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { DEFAULT_SETTINGS } from '../contracts';

const native = vi.hoisted(() => ({
  files: new Map<string, { sql: import('node:sqlite').DatabaseSync; key: string | null }>(),
  sidecars: new Set<string>(), key: 'a'.repeat(64) as string | null,
  failInsert: false, failReopen: false, failCleanup: false, opened: new Map<string, number>(),
  savedKeys: 0,
  directory: 'file:///SQLite',
}));
const encrypted = 'lunea.encrypted.db';
const legacy = 'lunea.db';
const snapshot = () => ({ schemaVersion: 1, entries: [], customFields: [], settings: { ...DEFAULT_SETTINGS } });
const filename = (uri: string) => uri.split('/').pop()!;

vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device',
  getItemAsync: async () => native.key,
  setItemAsync: async (_name: string, key: string) => { native.key = key; native.savedKeys++; },
}));
vi.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  getRandomBytesAsync: async () => new Uint8Array(32).fill(42),
  digestStringAsync: async (_algorithm: string, text: string) => createHash('sha256').update(text).digest('hex'),
}));
vi.mock('expo-file-system/legacy', () => ({
  getInfoAsync: async (uri: string) => ({ exists: uri.startsWith('file://') && (native.files.has(filename(uri)) || native.sidecars.has(filename(uri))) }),
  readAsStringAsync: async (uri: string) => native.files.get(filename(uri))?.key === null ? 'U1FMaXRlIGZvcm1hdCAzAA==' : 'encrypted-header',
  deleteAsync: async (uri: string) => {
    if (native.failCleanup) throw new Error('device storage busy');
    native.files.delete(filename(uri)); native.sidecars.delete(filename(uri));
  },
}));
vi.mock('expo-sqlite', () => ({
  get defaultDatabaseDirectory() { return native.directory; },
  openDatabaseAsync: async (name: string) => {
    let file = native.files.get(name);
    if (!file) { file = { sql: new DatabaseSync(':memory:'), key: null }; native.files.set(name, file); }
    const stored = file;
    const opens = (native.opened.get(name) ?? 0) + 1;
    native.opened.set(name, opens);
    let key: string | null = null;
    const authenticate = () => {
      if (stored.key !== key) throw new Error('file is not a database');
    };
    return {
      execAsync: async (sql: string) => {
        if (sql.startsWith('PRAGMA key')) { key = sql.match(/x'([0-9a-f]+)'/)![1]; return; }
        if (sql.startsWith('CREATE TABLE') && stored.key === null) stored.key = key;
        stored.sql.exec(sql);
      },
      getFirstAsync: async (sql: string) => {
        if (sql === 'PRAGMA cipher_version') return { cipher_version: '4.14' };
        // Empty files may be keyed before their first write.
        const tables = stored.sql.prepare("SELECT count(*) AS count FROM sqlite_master WHERE type='table'").get()!;
        if (tables.count !== 0) authenticate();
        if (native.failReopen && name === encrypted && opens > 1) throw new Error('reopen failed');
        return stored.sql.prepare(sql).get() ?? null;
      },
      getAllAsync: async (sql: string) => { authenticate(); return stored.sql.prepare(sql).all(); },
      runAsync: async (sql: string, ...args: (string | number)[]) => {
        authenticate();
        if (native.failInsert && sql.startsWith('INSERT INTO journal_state')) throw new Error('disk full');
        return stored.sql.prepare(sql).run(...args);
      },
      withTransactionAsync: async (task: () => Promise<void>) => {
        stored.sql.exec('BEGIN');
        try { await task(); stored.sql.exec('COMMIT'); }
        catch (error) { stored.sql.exec('ROLLBACK'); throw error; }
      },
      closeAsync: async () => {},
    };
  },
}));

import { cleanupMigrationSource, openJournalDatabase } from './database';

function seed(name = legacy, key: string | null = null, revision = 7) {
  const sql = new DatabaseSync(':memory:');
  sql.exec('CREATE TABLE journal_state (id INTEGER, revision INTEGER, payload TEXT); PRAGMA user_version=1');
  sql.prepare('INSERT INTO journal_state VALUES (1, ?, ?)').run(revision, JSON.stringify(snapshot()));
  native.files.set(name, { sql, key });
  return sql;
}

beforeEach(() => {
  native.files.clear(); native.sidecars.clear(); native.opened.clear();
  native.key = 'a'.repeat(64); native.failInsert = false; native.failReopen = false; native.failCleanup = false; native.savedKeys = 0;
  native.directory = 'file:///SQLite';
});

describe('automatic encrypted database startup', () => {
  it('serializes repository writes on the keyed connection and rolls back a rejected write', async () => {
    const { openRepository } = await import('./index');
    const repository = await openRepository();
    const entry = {
      id: 'first', date: '2000-01-01', symptoms: {}, notes: 'Essai', customValues: {},
      createdAt: '2000-01-01T12:00:00.000Z', updatedAt: '2000-01-01T12:00:00.000Z',
    };
    const field = { id: 'lunea.sleep', label: 'Sommeil (heures)', type: 'number' as const,
      archived: false, createdAt: entry.createdAt, updatedAt: entry.updatedAt };
    await Promise.all([
      repository.saveEntry({ ...entry, customValues: { [field.id]: 7.5 } }, [field]),
      repository.saveEntry({ ...entry, id: 'second', date: '2000-01-02' }),
    ]);
    await expect(repository.saveEntry({ ...entry, id: 'duplicate' })).rejects.toThrow('Une entrée existe déjà');
    await expect(repository.saveEntry(entry, [{ ...field, type: 'text' }])).rejects.toThrow('champ');
    await expect(repository.saveEntry({ ...entry, customValues: { other: 'invalid' } }, [{ ...field, id: 'other' }])).rejects.toThrow();
    const saved = await repository.snapshot();
    expect(saved.customFields).toEqual([field]);
    expect(saved.entries[0].customValues).toEqual({ [field.id]: 7.5 });
    expect(saved.entries).toHaveLength(2);
    expect(saved.revision).toBe(2);
    const reopened = await openJournalDatabase();
    const row = await reopened.getFirstAsync<{ revision: number; payload: string }>('SELECT revision, payload FROM journal_state');
    expect(row?.revision).toBe(2);
    expect(JSON.parse(row!.payload).entries).toEqual(saved.entries);
  });

  it('creates its key and encrypted journal on a fresh install and reopens it', async () => {
    native.key = null;
    await openJournalDatabase();
    expect(native.savedKeys).toBe(1);
    expect(native.files.get(encrypted)?.key).toBe(native.key);
    await openJournalDatabase();
    expect(native.savedKeys).toBe(1);
  });

  it.each([null, 'a'.repeat(64)])('migrates a valid legacy journal (key %s), preserving revision and settings', async key => {
    const sql = seed(legacy, key);
    const data = snapshot(); data.settings.predictionsPaused = true;
    sql.prepare('UPDATE journal_state SET payload=?').run(JSON.stringify(data));
    native.sidecars.add(`${legacy}-wal`); native.sidecars.add(`${legacy}-shm`);
    const db = await openJournalDatabase();
    const row = await db.getFirstAsync<{ revision: number; payload: string }>('SELECT revision, payload FROM journal_state');
    expect(row?.revision).toBe(7);
    expect(JSON.parse(row!.payload)).toEqual(data);
    expect(native.files.has(legacy)).toBe(false);
    expect(native.sidecars.size).toBe(0);
    expect(native.opened.get(encrypted)).toBe(2);
  });

  it('rolls back interrupted initialization and retries from the intact source', async () => {
    seed(); native.failInsert = true;
    await expect(openJournalDatabase()).rejects.toThrow('disk full');
    expect(native.files.has(legacy)).toBe(true);
    expect(native.files.get(encrypted)!.sql.prepare('PRAGMA user_version').get()!.user_version).toBe(0);
    native.failInsert = false;
    await openJournalDatabase();
    expect(native.files.has(legacy)).toBe(false);
  });

  it('preserves the source when fresh keyed verification fails', async () => {
    seed(); native.failReopen = true;
    await expect(openJournalDatabase()).rejects.toThrow('reopen failed');
    expect(native.files.has(legacy)).toBe(true);
    native.failReopen = false;
    await openJournalDatabase();
    expect(native.files.has(legacy)).toBe(false);
  });

  it('keeps the app usable when cleanup fails and retries on next launch', async () => {
    seed(); native.failCleanup = true;
    await openJournalDatabase();
    expect(native.files.has(legacy)).toBe(true);
    native.files.get(encrypted)!.sql.exec('UPDATE journal_state SET revision=8');
    native.failCleanup = false;
    await openJournalDatabase();
    expect(native.files.has(legacy)).toBe(false);
    expect(native.files.get(encrypted)!.sql.prepare('SELECT revision FROM journal_state').get()!.revision).toBe(8);
  });

  it('requires successful old-file cleanup before an explicit erase can proceed', async () => {
    seed(); native.failCleanup = true;
    const db = await openJournalDatabase();
    await expect(cleanupMigrationSource(db)).rejects.toThrow('device storage busy');
    expect(native.files.has(legacy)).toBe(true);
    expect(native.files.get(encrypted)!.sql.prepare('SELECT revision FROM journal_state').get()!.revision).toBe(7);
    expect(native.files.get(encrypted)!.sql.prepare('SELECT verified FROM migration_receipt').get()!.verified).toBe(1);
    native.failCleanup = false;
    await cleanupMigrationSource(db);
    expect(native.files.has(legacy)).toBe(false);
    expect(native.files.get(encrypted)!.sql.prepare('SELECT count(*) AS count FROM migration_receipt').get()!.count).toBe(0);
  });

  it('blocks explicit erase when an unrelated legacy copy cannot be identified safely', async () => {
    const db = await openJournalDatabase();
    seed();
    await expect(cleanupMigrationSource(db)).rejects.toThrow('Le journal précédent ne peut pas être effacé');
    expect(native.files.has(legacy)).toBe(true);
    expect(native.files.get(encrypted)!.sql.prepare('SELECT count(*) AS count FROM journal_state').get()!.count).toBe(1);
  });

  it('never deletes the source after a failed verification, including on the next launch', async () => {
    seed(); native.failReopen = true;
    await expect(openJournalDatabase()).rejects.toThrow('reopen failed');
    native.failReopen = false;
    native.files.get(encrypted)!.sql.exec('UPDATE journal_state SET revision=8');
    await expect(openJournalDatabase()).rejects.toThrow('Vérification du journal impossible');
    await expect(openJournalDatabase()).rejects.toThrow('Vérification du journal impossible');
    expect(native.files.has(legacy)).toBe(true);
  });

  it('does not delete an unrelated legacy file without a migration receipt', async () => {
    await openJournalDatabase();
    native.files.get(encrypted)!.sql.exec('UPDATE journal_state SET revision=3');
    seed();
    await expect(openJournalDatabase()).rejects.toThrow('Deux journaux distincts existent');
    expect(native.files.has(legacy)).toBe(true);
  });

  it('finds and migrates legacy files when Android supplies a raw database directory', async () => {
    native.directory = '/data/user/0/app.lunea.mobile/files/SQLite';
    seed();
    await openJournalDatabase();
    expect(native.files.has(legacy)).toBe(false);
    expect(native.files.get(encrypted)!.sql.prepare('SELECT revision FROM journal_state').get()!.revision).toBe(7);
  });

  it('checks raw Android paths before generating a replacement key', async () => {
    native.directory = '/data/user/0/app.lunea.mobile/files/SQLite';
    native.key = null; native.sidecars.add(`${legacy}-wal`);
    await expect(openJournalDatabase()).rejects.toThrow('Clé locale indisponible');
    expect(native.savedKeys).toBe(0);
  });

  it('recovers migration into an untouched canonical journal created by an earlier startup', async () => {
    await openJournalDatabase();
    seed();
    await openJournalDatabase();
    expect(native.files.has(legacy)).toBe(false);
    expect(native.files.get(encrypted)!.sql.prepare('SELECT revision FROM journal_state').get()!.revision).toBe(7);
  });

  it('keeps canonical edits when an earlier startup missed a pristine empty legacy journal', async () => {
    await openJournalDatabase();
    native.files.get(encrypted)!.sql.exec('UPDATE journal_state SET revision=3');
    seed(legacy, null, 0);
    await openJournalDatabase();
    expect(native.files.has(legacy)).toBe(false);
    expect(native.files.get(encrypted)!.sql.prepare('SELECT revision FROM journal_state').get()!.revision).toBe(3);
  });

  it('recovers cleanup interrupted after deleting the main source', async () => {
    seed(); native.failCleanup = true;
    await openJournalDatabase();
    native.files.delete(legacy); native.sidecars.add(`${legacy}-wal`);
    native.failCleanup = false;
    await openJournalDatabase();
    expect(native.sidecars.size).toBe(0);
  });

  it('preserves divergent legacy edits after an interrupted cleanup', async () => {
    const source = seed(); native.failCleanup = true;
    await openJournalDatabase();
    source.exec('PRAGMA query_only=OFF; UPDATE journal_state SET revision=8');
    native.failCleanup = false;
    await expect(openJournalDatabase()).rejects.toThrow('les deux copies sont conservées');
    expect(native.files.has(legacy)).toBe(true);
  });

  it.each([legacy, `${legacy}-wal`, encrypted, `${encrypted}-journal`])('never creates a replacement key when %s exists', async name => {
    native.key = null; native.sidecars.add(name);
    await expect(openJournalDatabase()).rejects.toThrow('Clé locale indisponible');
    expect(native.savedKeys).toBe(0);
  });

  it('does not retry a damaged encrypted source without a key', async () => {
    seed(legacy, 'b'.repeat(64));
    await expect(openJournalDatabase()).rejects.toThrow('file is not a database');
    expect(native.files.has(legacy)).toBe(true);
  });

  it('rejects unknown source versions and extra journal rows', async () => {
    const source = seed(); source.exec('PRAGMA user_version=2');
    await expect(openJournalDatabase()).rejects.toThrow('Version du journal');
    source.exec('PRAGMA query_only=OFF; PRAGMA user_version=1');
    source.prepare('INSERT INTO journal_state VALUES (2, 0, ?)').run(JSON.stringify(snapshot()));
    await expect(openJournalDatabase()).rejects.toThrow('Journal illisible');
    expect(native.files.has(legacy)).toBe(true);
  });

  it('preserves legacy databases containing unexpected user tables', async () => {
    const source = seed();
    source.exec('CREATE TABLE unrelated (content TEXT); INSERT INTO unrelated VALUES (\'keep\')');
    await expect(openJournalDatabase()).rejects.toThrow('Structure du journal non reconnue');
    expect(native.files.has(legacy)).toBe(true);
    expect(source.prepare('SELECT content FROM unrelated').get()!.content).toBe('keep');
  });

  it('preserves nonempty version-zero source databases instead of assuming they are new', async () => {
    const source = seed(); source.exec('PRAGMA user_version=0');
    await expect(openJournalDatabase()).rejects.toThrow('Version du journal non prise en charge');
    expect(native.files.has(legacy)).toBe(true);
    expect(source.prepare('SELECT revision FROM journal_state').get()!.revision).toBe(7);
  });
});

import * as SQLite from 'expo-sqlite';
import { DEFAULT_SETTINGS } from '../contracts';
import type { DataSnapshot, ImportPreview, JournalRepository, RepositorySnapshot } from '../contracts';
import { canonical, mergeImport } from './merge';
import { validateSnapshot } from './validation';
import { cleanupMigrationSource, openJournalDatabase } from './database';

const empty = (): DataSnapshot => ({ schemaVersion: 1, entries: [], customFields: [], settings: { ...DEFAULT_SETTINGS } });

let opening: Promise<JournalRepository> | undefined;
export function openRepository(): Promise<JournalRepository> {
  if (!opening) opening = createRepository().catch(error => { opening = undefined; throw error; });
  return opening;
}

async function createRepository(): Promise<JournalRepository> {
  const db = await openJournalDatabase();
  let pending: Promise<unknown> = Promise.resolve();
  const serial = <T>(job: () => Promise<T>): Promise<T> => {
    const next = pending.then(job);
    pending = next.catch(() => undefined);
    return next;
  };
  async function read(dbHandle: SQLite.SQLiteDatabase): Promise<RepositorySnapshot> {
    const row = await dbHandle.getFirstAsync<{ revision: number; payload: string }>('SELECT revision, payload FROM journal_state WHERE id = 1');
    if (!row || !Number.isSafeInteger(row.revision) || row.revision < 0) throw new Error('Journal illisible ; données conservées.');
    return { ...validateSnapshot(JSON.parse(row.payload)), revision: row.revision };
  }
  async function mutate(fn: (current: RepositorySnapshot) => DataSnapshot): Promise<void> {
    await db.withTransactionAsync(async () => {
      const current = await read(db);
      const next = validateSnapshot(fn(current));
      await db.runAsync('UPDATE journal_state SET revision = ?, payload = ? WHERE id = 1', current.revision + 1, JSON.stringify(next));
    });
  }
  return {
    snapshot: () => serial(() => read(db)),
    saveEntry: (entry, newFields = []) => serial(() => mutate(current => {
      if (current.entries.some(e => e.id !== entry.id && e.date === entry.date)) throw new Error('Une entrée existe déjà pour cette date.');
      const customFields = [...current.customFields];
      for (const field of newFields) {
        const existing = customFields.find(item => item.id === field.id);
        if (!existing) customFields.push(field);
        else if (existing.type !== field.type || existing.label !== field.label || existing.archived !== field.archived) {
          throw new Error('Un champ du journal a changé. Vérifiez vos observations.');
        }
      }
      return { ...current, customFields, entries: [...current.entries.filter(e => e.id !== entry.id), entry] };
    })),
    deleteEntry: id => serial(() => mutate(current => ({ ...current, entries: current.entries.filter(e => e.id !== id) }))),
    updateSettings: settings => serial(() => mutate(current => ({ ...current, settings: { ...current.settings, ...settings } }))),
    upsertField: field => serial(() => mutate(current => ({ ...current, customFields: [...current.customFields.filter(f => f.id !== field.id), field] }))),
    previewImport: input => serial(async () => mergeImport(await read(db), input).preview),
    applyImport: (preview: ImportPreview) => serial(async () => {
      let result: ReturnType<typeof mergeImport>['preview'] | undefined;
      await mutate(current => {
        if (current.revision !== preview.revision) throw new Error('Le journal a changé ; veuillez vérifier à nouveau l’aperçu.');
        const merged = mergeImport(current, preview.snapshot);
        if (canonical(merged.preview) !== canonical(preview)) throw new Error('Aperçu modifié ; veuillez vérifier à nouveau l’import.');
        result = merged.preview;
        return merged.merged;
      });
      if (!result) throw new Error('Import impossible.');
      return { added: result.added, duplicates: result.duplicates, conflicts: result.conflicts, fieldConflicts: result.fieldConflicts };
    }),
    erase: () => serial(async () => {
      await cleanupMigrationSource(db);
      await db.execAsync('PRAGMA secure_delete = ON');
      await mutate(() => empty());
      await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE); VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
    }),
  };
}


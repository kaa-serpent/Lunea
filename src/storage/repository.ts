import { DEFAULT_SETTINGS } from '../contracts';
import type { DataSnapshot, ImportPreview, JournalRepository, RepositorySnapshot } from '../contracts';
import { canonical, mergeImport } from './merge';
import { validateSnapshot } from './validation';

export const emptySnapshot = (): DataSnapshot => ({ schemaVersion: 1, entries: [], customFields: [], settings: { ...DEFAULT_SETTINGS } });

/** Holds one journal state. `replace` must fail without writing when `expected` is no longer the stored revision. */
export interface StateStore {
  read(): Promise<{ revision: number; data: unknown }>;
  replace(expected: number, data: DataSnapshot): Promise<void>;
  /** Removes every stored generation, then starts again from `data`. */
  erase(data: DataSnapshot): Promise<void>;
  /** Runs a read followed by a write without another window writing in between. `replace` still checks the revision. */
  exclusive?<T>(job: () => Promise<T>): Promise<T>;
}

export function createRepository(store: StateStore): JournalRepository {
  let pending: Promise<unknown> = Promise.resolve();
  const serial = <T>(job: () => Promise<T>): Promise<T> => {
    const next = pending.then(job);
    pending = next.catch(() => undefined);
    return next;
  };
  async function read(): Promise<RepositorySnapshot> {
    const { revision, data } = await store.read();
    if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('Journal illisible ; données conservées.');
    return { ...validateSnapshot(data), revision };
  }
  const exclusive = <T>(job: () => Promise<T>): Promise<T> => store.exclusive ? store.exclusive(job) : job();
  const mutate = (fn: (current: RepositorySnapshot) => DataSnapshot): Promise<void> => exclusive(async () => {
    const current = await read();
    await store.replace(current.revision, validateSnapshot(fn(current)));
  });
  return {
    snapshot: () => serial(() => read()),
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
    previewImport: input => serial(async () => mergeImport(await read(), input).preview),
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
    erase: () => serial(() => exclusive(() => store.erase(emptySnapshot()))),
  };
}

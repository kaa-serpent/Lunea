import { expect, it } from 'vitest';
import type { DataSnapshot, JournalEntry } from '../contracts';
import { createRepository, emptySnapshot, type StateStore } from './repository';

const entry = (date: string, notes = ''): JournalEntry => ({ id: date, date, symptoms: {}, notes, customValues: {}, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' });
function store() {
  let revision = 0, data: DataSnapshot = emptySnapshot();
  const value: StateStore = {
    read: async () => ({ revision, data: structuredClone(data) }),
    replace: async (expected, next) => { if (expected !== revision) throw new Error('conflit'); revision++; data = next; },
    erase: async next => { revision++; data = next; },
  };
  return value;
}

it('sérialise les écritures simultanées sans en perdre', async () => {
  const repository = createRepository(store());
  await Promise.all(['2026-01-01', '2026-01-02', '2026-01-03'].map(date => repository.saveEntry(entry(date))));
  const saved = await repository.snapshot();
  expect(saved.entries).toHaveLength(3);
  expect(saved.revision).toBe(3);
});
it('refuse deux entrées à la même date et reste utilisable', async () => {
  const repository = createRepository(store());
  await repository.saveEntry(entry('2026-01-01'));
  await expect(repository.saveEntry({ ...entry('2026-01-01'), id: 'autre' })).rejects.toThrow('existe déjà');
  await repository.saveEntry(entry('2026-01-02'));
  expect((await repository.snapshot()).entries).toHaveLength(2);
});
it('refuse un aperçu d’import devenu obsolète', async () => {
  const repository = createRepository(store());
  const preview = await repository.previewImport({ ...emptySnapshot(), entries: [entry('2026-02-01')] });
  await repository.saveEntry(entry('2026-01-01'));
  await expect(repository.applyImport(preview)).rejects.toThrow('a changé');
});
it('refuse un journal illisible sans le remplacer', async () => {
  let writes = 0;
  const repository = createRepository({ read: async () => ({ revision: 4, data: { schemaVersion: 9 } }), replace: async () => { writes++; }, erase: async () => { writes++; } });
  await expect(repository.saveEntry(entry('2026-01-01'))).rejects.toThrow();
  expect(writes).toBe(0);
});
it('efface tout', async () => {
  const repository = createRepository(store());
  await repository.saveEntry(entry('2026-01-01'));
  await repository.erase();
  expect((await repository.snapshot()).entries).toEqual([]);
});

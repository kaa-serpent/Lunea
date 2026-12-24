// Runs in the browser. Exposes the real vault, without the interface, to vault.spec.ts.
import { vault, StorageError } from '../../src/storage';
import { derivePhraseKey } from '../../src/storage/kdf';
import { createVault } from '../../src/storage/vault';
import type { JournalEntry } from '../../src/contracts';

const entry = (date: string, notes = ''): JournalEntry => ({ id: date, date, symptoms: {}, notes, customValues: {}, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' });
/** Raw access to the store, to observe or damage it from outside the vault. */
function raw<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('lunea');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const transaction = open.result.transaction('coffre', mode), request = run(transaction.objectStore('coffre'));
      transaction.oncomplete = () => { open.result.close(); resolve(request.result); };
      transaction.onabort = () => { open.result.close(); reject(transaction.error); };
    };
  });
}
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
/** Text form of every record: strings as they are, bytes in hexadecimal, keys as a marker. */
async function dump(): Promise<string> {
  const keys = await raw('readonly', store => store.getAllKeys()), values = await raw('readonly', store => store.getAll());
  return JSON.stringify(keys.map((key, i) => [key, values[i]]), (_key, value) =>
    value instanceof CryptoKey ? `CryptoKey extractable=${value.extractable}` : value instanceof Uint8Array ? hex(value) : value);
}
/** Resolves to the outcome instead of rejecting, so that tests can compare codes and messages. */
const outcome = (job: Promise<unknown>) => job.then(() => 'ok', error => error instanceof StorageError ? `${error.code} : ${error.message}` : `inattendu : ${error}`);
const notes = async (from = vault) => (await (await from.open()).snapshot()).entries.map(item => `${item.date}=${item.notes}`).sort();
const save = async (date: string, text = '') => (await vault.open()).saveEntry(entry(date, text));

const api = { vault, createVault, derivePhraseKey, entry, raw, dump, hex, outcome, notes, save };
export type Coffre = typeof api;
(globalThis as unknown as { coffre: Coffre }).coffre = api;

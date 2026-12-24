import { StorageError, storageError } from './errors';

/**
 * One object store, four keys. Nothing here awaits anything but IndexedDB:
 * a transaction closes itself while WebCrypto works.
 */
const VERSION = 1, STORE = 'coffre';
const RING = 'trousseau', CURRENT = 'courant', PREVIOUS = 'precedent', DRAFT = 'brouillon';

export interface Stored {
  /** True only when the store holds no key at all; a missing or undecodable value is not emptiness. */
  empty: boolean;
  ring: unknown;
  current: unknown;
  previous: unknown;
  draft: unknown;
}
export interface Change {
  /** Given when the key changes: every former key and generation is removed in the same transaction. */
  ring?: object;
  current: object;
  previous?: object;
}

function connect(name: string, wait: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let settled = false, request: IDBOpenDBRequest;
    try { request = indexedDB.open(name, VERSION); }
    catch { reject(new StorageError('unavailable')); return; }
    const fail = (error: unknown) => { settled = true; clearTimeout(timer); reject(storageError(error)); };
    // A deletion pending in another window delays the opening without any event.
    const timer = setTimeout(() => fail(new StorageError('blocked')), wait);
    request.onblocked = () => fail(new StorageError('blocked'));
    request.onupgradeneeded = () => {
      if (settled) request.transaction?.abort();
      else request.result.createObjectStore(STORE);
    };
    request.onerror = event => { event.preventDefault(); if (!settled) fail(request.error?.name === 'InvalidStateError' ? new StorageError('unavailable') : request.error); };
    request.onsuccess = () => {
      const database = request.result;
      if (settled) { database.close(); return; }
      clearTimeout(timer);
      database.onversionchange = () => database.close();
      resolve(database);
    };
  });
}

/** Resolves only once the transaction is complete. Connections are short: iOS drops idle ones in the background. */
async function transact<T>(name: string, wait: number, mode: IDBTransactionMode, run: (store: IDBObjectStore, abort: (error: unknown) => void) => () => T): Promise<T> {
  const database = await connect(name, wait);
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode, { durability: 'strict' });
      let failure: unknown, result: () => T;
      const abort = (error: unknown) => {
        failure ??= error;
        try { transaction.abort(); } catch { /* Already finishing: its own event tells the outcome. */ }
      };
      const timer = setTimeout(() => abort(new StorageError('blocked')), wait);
      transaction.oncomplete = () => { clearTimeout(timer); resolve(result()); };
      transaction.onabort = () => { clearTimeout(timer); reject(failure ?? transaction.error); };
      try { result = run(transaction.objectStore(STORE), abort); } catch (error) { abort(error); }
    });
  } catch (error) { throw storageError(error); }
  finally { database.close(); }
}

/** WebKit restarts its storage process at times, and the request under way fails. Reading again is safe; writes are never replayed. */
export async function readStored(name: string, wait: number): Promise<Stored> {
  try { return await readOnce(name, wait); }
  catch (error) {
    if (storageError(error).code !== 'failed') throw error;
    await new Promise(resolve => setTimeout(resolve, 150));
    return readOnce(name, wait);
  }
}
function readOnce(name: string, wait: number): Promise<Stored> {
  return transact(name, wait, 'readonly', store => {
    const keys = store.getAllKeys(), ring = store.get(RING), current = store.get(CURRENT), previous = store.get(PREVIOUS), draft = store.get(DRAFT);
    return () => ({ empty: keys.result.length === 0, ring: ring.result, current: current.result, previous: previous.result, draft: draft.result });
  });
}

/** Every write carries a fresh IV, so this also detects a different state with the same revision. */
const identity = (ring: any, current: any) => JSON.stringify([ring == null, ring?.keyId, current == null, current?.revision,
  current?.iv instanceof Uint8Array ? Array.from(current.iv) : null]);

/** Writes `change` only if the store still holds `expected`; all or nothing. */
export function writeStored(name: string, wait: number, expected: Stored, change: Change): Promise<void> {
  return transact(name, wait, 'readwrite', (store, abort) => {
    const ring = store.get(RING), current = store.get(CURRENT);
    current.onsuccess = () => {
      try {
        if (identity(ring.result, current.result) !== identity(expected.ring, expected.current)) throw new StorageError('conflict');
        if (change.ring) { store.clear(); store.put(change.ring, RING); }
        store.put(change.current, CURRENT);
        if (change.previous) store.put(change.previous, PREVIOUS); else store.delete(PREVIOUS);
      } catch (error) { abort(error); }
    };
    return () => undefined;
  });
}

/** Written only under the key it was sealed with: a draft must not outlive a change of key or an erasure. */
export const writeDraft = (name: string, wait: number, keyId: string, draft: object) => transact(name, wait, 'readwrite', store => {
  const ring = store.get(RING);
  ring.onsuccess = () => { if (ring.result?.keyId === keyId) store.put(draft, DRAFT); };
  return () => undefined;
});
export const deleteDraft = (name: string, wait: number) => transact(name, wait, 'readwrite', store => { store.delete(DRAFT); return () => undefined; });

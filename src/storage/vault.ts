import type { DataSnapshot, JournalRepository } from '../contracts';
import type { Vault, VaultState } from '../contracts/platform';
import { deleteDraft, readStored, writeDraft, writeStored, type Change, type Stored } from './database';
import { StorageError, storageError } from './errors';
import type { DerivePhraseKey } from './kdf';
import { createRepository, emptySnapshot, type StateStore } from './repository';
import { createFreeRing, createPhraseRing, openPhraseRing, parseRing, parseState, seal, sealDraft, unseal, unsealDraft, type DataKey, type Ring } from './sealing';

const MIN_PHRASE = 8;

export interface VaultOptions {
  derive: DerivePhraseKey;
  /** Names the database, the lock and the channel. */
  name?: string;
  /** Milliseconds before another window is reported as blocking. */
  wait?: number;
}

/**
 * Above every revision seen in the store, damaged or not. A missing current state is assumed to have followed
 * the previous one. Absurd values left by damage are ignored: they would exhaust the counter.
 */
function nextRevision(stored: Stored): number {
  const known = (value: unknown) => {
    const revision = (value as { revision?: unknown } | null | undefined)?.revision;
    return typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 0 && revision < 2 ** 50 ? revision : -1;
  };
  return Math.max(known(stored.current), known(stored.previous) + 1) + 1;
}
function checkLength(phrase: string): void {
  if (Array.from(phrase.normalize('NFC')).length < MIN_PHRASE) throw new StorageError('phrase', `La phrase de verrouillage doit contenir au moins ${MIN_PHRASE} caractères.`);
}

export function createVault({ derive, name = 'lunea', wait = 10_000 }: VaultOptions): Vault {
  /** Data key of a phrase-locked journal, in memory only. */
  let session: DataKey | undefined;
  /** Raised by lock(): repositories and operations started earlier are refused. */
  let epoch = 0;
  let shared: BroadcastChannel | undefined;
  const channel = () => shared ??= typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(name);
  async function load(): Promise<Stored> {
    // Without WebCrypto (address not served over HTTPS), refuse now rather than at the first save.
    if (!globalThis.crypto?.subtle) throw new StorageError('unavailable');
    return readStored(name, wait);
  }

  async function exclusive<T>(job: () => Promise<T>): Promise<T> {
    // Without Web Locks, the comparison made by writeStored still refuses a concurrent change.
    if (!globalThis.navigator?.locks) return job();
    const waiting = new AbortController();
    const timer = setTimeout(() => waiting.abort(), wait);
    let started = false;
    try { return await navigator.locks.request(name, { signal: waiting.signal }, () => { started = true; clearTimeout(timer); return job(); }); }
    catch (error) { throw started ? error : new StorageError(waiting.signal.aborted ? 'blocked' : 'failed'); }
    finally { clearTimeout(timer); }
  }
  async function commit(expected: Stored, change: Change, since: number): Promise<void> {
    if (epoch !== since) throw new StorageError('locked');
    await writeStored(name, wait, expected, change);
    // The message says that something changed, never what.
    try { channel()?.postMessage('change'); } catch { /* The write itself succeeded. */ }
  }
  function keyOf(ring: Ring): DataKey {
    if (ring.kind === 'free') return ring;
    if (session?.keyId !== ring.keyId) throw new StorageError('locked');
    return session;
  }
  /** Decrypts what is stored. Throws rather than treating anything damaged or incomplete as an empty journal. */
  async function decode(stored: Stored, key?: DataKey): Promise<{ revision: number; data: DataSnapshot }> {
    if (stored.empty) return { revision: 0, data: emptySnapshot() };
    const used = key ?? keyOf(parseRing(stored.ring)), state = parseState(stored.current);
    return { revision: state.revision, data: await unseal(used, state) };
  }

  function storeSince(since: number): StateStore {
    const alive = () => { if (epoch !== since) throw new StorageError('locked'); };
    return {
      exclusive,
      async read() {
        alive();
        const result = await decode(await load());
        alive();
        return result;
      },
      async replace(expected, data) {
        alive();
        const stored = await load();
        if (stored.empty) {
          if (expected !== 0) throw new StorageError('conflict');
          const ring = await createFreeRing();
          return commit(stored, { ring, current: await seal(ring, 1, data) }, since);
        }
        const key = keyOf(parseRing(stored.ring)), current = parseState(stored.current);
        if (current.revision !== expected) throw new StorageError('conflict');
        // The former state moves as it is: its key has not changed.
        await commit(stored, { current: await seal(key, expected + 1, data), previous: current }, since);
      },
      async erase(data) {
        alive();
        const stored = await load();
        if (!stored.empty) keyOf(parseRing(stored.ring));
        await wipe(stored, data, since);
      },
    };
  }
  /** New unprotected key, nothing kept. The revision keeps growing so that older previews stay refused. */
  async function wipe(stored: Stored, data: DataSnapshot, since: number): Promise<void> {
    const revision = nextRevision(stored);
    const ring = await createFreeRing();
    await commit(stored, { ring, current: await seal(ring, revision, data) }, since);
    session = undefined;
  }
  /** Encrypts both generations again under `key`, checks them, then swaps the whole store in one transaction. */
  async function rekey(stored: Stored, from: DataKey | undefined, ring: Ring, key: DataKey, since: number): Promise<void> {
    const { revision, data } = await decode(stored, from);
    const current = await seal(key, revision, data);
    await unseal(key, current);
    let previous;
    try {
      const older = parseState(stored.previous);
      previous = await seal(key, older.revision, await unseal(from ?? keyOf(parseRing(stored.ring)), older));
    } catch { /* No former generation, or a damaged one that its lost key would not help to repair. */ }
    await commit(stored, { ring, current, previous }, since);
  }
  /** Proves the phrase, then replaces the key once alone, if the lock has not changed meanwhile. */
  async function replaceLock(phrase: string, create: () => Promise<{ ring: Ring; key: DataKey }>, swapped: (key: DataKey) => void): Promise<void> {
    const since = epoch;
    const before = await load(), old = before.empty ? undefined : parseRing(before.ring);
    if (old?.kind !== 'phrase') throw new StorageError('conflict', 'Le verrouillage n’est pas activé.');
    const from = await openPhraseRing(old, phrase, derive);
    // Slow for a phrase: done before holding up the other windows.
    const { ring, key } = await create();
    await exclusive(async () => {
      const stored = await load();
      if (stored.empty || parseRing(stored.ring).keyId !== old.keyId) throw new StorageError('conflict');
      await rekey(stored, from, ring, key, since);
      if (epoch === since) swapped(key);
    });
  }
  /** Reads the previous generation, only if the current one is damaged. */
  async function recoverable(stored: Stored): Promise<{ key: DataKey; data: DataSnapshot }> {
    const damaged = await decode(stored).then(() => false, error => {
      if (storageError(error).code === 'unreadable') return true;
      throw error;
    });
    if (!damaged) throw new StorageError('conflict', 'Le journal est lisible : aucune récupération n’est nécessaire.');
    const key = keyOf(parseRing(stored.ring));
    try { return { key, data: await unseal(key, parseState(stored.previous)) }; }
    catch (error) {
      if (storageError(error).code !== 'unreadable') throw error;
      throw new StorageError('unreadable', 'Aucune version précédente utilisable. Les données enregistrées sont conservées telles quelles.');
    }
  }

  async function state(): Promise<VaultState> {
    const stored = await load();
    if (stored.empty) return 'empty';
    try { await decode(stored); return 'open'; }
    catch (error) {
      const known = storageError(error);
      if (known.code === 'locked' || known.code === 'unreadable') return known.code;
      throw known;
    }
  }
  async function open(): Promise<JournalRepository> {
    const since = epoch;
    await decode(await load());
    if (epoch !== since) throw new StorageError('locked');
    return createRepository(storeSince(since));
  }

  return {
    state, open,
    async unlock(phrase) {
      const since = epoch, stored = await load();
      if (!stored.empty) {
        const ring = parseRing(stored.ring);
        if (ring.kind === 'phrase') {
          const key = await openPhraseRing(ring, phrase, derive);
          if (epoch !== since) throw new StorageError('locked');
          // Kept even if the journal turns out to be damaged, so that state() can say so.
          session = key;
        }
      }
      return open();
    },
    lock() { epoch += 1; session = undefined; },
    async enableLock(phrase) {
      checkLength(phrase);
      const since = epoch;
      // Refuses before the slow derivation; checked again once alone.
      const free = async () => {
        const stored = await load();
        await decode(stored);
        if (!stored.empty && parseRing(stored.ring).kind === 'phrase') throw new StorageError('conflict', 'Le verrouillage est déjà activé.');
        return stored;
      };
      await free();
      const { ring, key } = await createPhraseRing(phrase, derive);
      await exclusive(async () => {
        await rekey(await free(), undefined, ring, key, since);
        if (epoch === since) session = key;
      });
    },
    disableLock: phrase => replaceLock(phrase, async () => {
      const ring = await createFreeRing();
      return { ring, key: ring };
    }, () => { session = undefined; }),
    async changePhrase(current, next) {
      checkLength(next);
      // A tab that was locked stays locked.
      await replaceLock(current, () => createPhraseRing(next, derive), key => { if (session) session = key; });
    },
    async canRecover() {
      try { await recoverable(await load()); return true; }
      catch (error) {
        const known = storageError(error);
        if (['locked', 'unreadable', 'conflict'].includes(known.code)) return false;
        throw known;
      }
    },
    async recoverPrevious() {
      const since = epoch;
      await exclusive(async () => {
        const stored = await load(), { key, data } = await recoverable(stored), revision = nextRevision(stored);
        // Both generations are written again, so that a good one remains behind the current one.
        await commit(stored, { current: await seal(key, revision + 1, data), previous: await seal(key, revision, data) }, since);
      });
      return open();
    },
    eraseForgotten: () => exclusive(async () => {
      const current = await state();
      if (current === 'open') throw new StorageError('conflict', 'Le journal est accessible. Utilisez « Effacer toutes les données » dans les réglages.');
      if (current !== 'empty') await wipe(await load(), emptySnapshot(), epoch);
    }),
    draftWriter() {
      const held = session;
      return async text => {
        // A first draft needs a key: the journal starts empty, as after a first save.
        if ((await load()).empty) await exclusive(async () => {
          const stored = await load();
          if (!stored.empty) return;
          const ring = await createFreeRing();
          await commit(stored, { ring, current: await seal(ring, 1, emptySnapshot()) }, epoch);
        });
        const ring = parseRing((await load()).ring), key = ring.kind === 'free' ? ring : held;
        if (key?.keyId !== ring.keyId) throw new StorageError('locked');
        await writeDraft(name, wait, key.keyId, await sealDraft(key, text));
      };
    },
    async readDraft() {
      const stored = await load();
      if (stored.empty || stored.draft === undefined) return null;
      const key = keyOf(parseRing(stored.ring));
      try { return await unsealDraft(key, stored.draft); } catch { return null; }
    },
    discardDraft: () => deleteDraft(name, wait),
    onExternalChange(listener) {
      const source = channel(), notify = () => listener();
      source?.addEventListener('message', notify);
      return () => source?.removeEventListener('message', notify);
    },
  };
}

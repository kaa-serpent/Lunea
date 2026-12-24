import type { DataSnapshot } from '../contracts';
import { StorageError } from './errors';
import { KDF, type DerivePhraseKey } from './kdf';
import { validateSnapshot } from './validation';

/** Format of the stored records, independent of `schemaVersion`. */
const FORMAT = 1;
interface FreeRing { format: 1; kind: 'free'; keyId: string; key: CryptoKey }
export interface PhraseRing { format: 1; kind: 'phrase'; keyId: string; kdf: { name: string; ops: number; memory: number; salt: Uint8Array }; iv: Uint8Array; wrapped: Uint8Array }
export type Ring = FreeRing | PhraseRing;
export interface SealedState { format: 1; keyId: string; revision: number; iv: Uint8Array; cipher: Uint8Array }
export interface DataKey { keyId: string; key: CryptoKey }

const record = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object';
const bytes = (v: unknown, length?: number): v is Uint8Array => v instanceof Uint8Array && (length === undefined || v.length === length);
const utf8 = (text: string) => new TextEncoder().encode(text);
const random = (length: number) => crypto.getRandomValues(new Uint8Array(length));
const subtle = (): SubtleCrypto => {
  if (!globalThis.crypto?.subtle) throw new StorageError('unavailable');
  return crypto.subtle;
};
const aes = (iv: Uint8Array, context: unknown[]) => ({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: utf8(JSON.stringify(context)) });
const importKey = (raw: Uint8Array) => subtle().importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
const newKeyId = () => Array.from(random(16), b => b.toString(16).padStart(2, '0')).join('');

/** A record written by a later version must be reported as such, never as damage that could be erased. */
function known(value: unknown): Record<string, any> {
  if (record(value) && Number.isInteger(value.format) && value.format > FORMAT) throw new StorageError('newer');
  if (!record(value) || value.format !== FORMAT || typeof value.keyId !== 'string') throw new StorageError('unreadable');
  return value;
}
export function parseRing(value: unknown): Ring {
  const ring = known(value);
  if (ring.kind === 'free' && ring.key instanceof CryptoKey) return ring as FreeRing;
  if (ring.kind === 'phrase' && bytes(ring.iv, 12) && bytes(ring.wrapped, 48) && record(ring.kdf) && ring.kdf.name === KDF.name
    && ring.kdf.ops === KDF.ops && ring.kdf.memory === KDF.memory && bytes(ring.kdf.salt, 16)) return ring as PhraseRing;
  throw new StorageError('unreadable');
}
export function parseState(value: unknown): SealedState {
  const state = known(value);
  if (!Number.isSafeInteger(state.revision) || state.revision < 0 || !bytes(state.iv, 12) || !bytes(state.cipher)) throw new StorageError('unreadable');
  return state as SealedState;
}

const stateContext = (keyId: string, revision: number) => ['lunea-journal', FORMAT, keyId, revision];
export async function seal({ keyId, key }: DataKey, revision: number, data: DataSnapshot): Promise<SealedState> {
  const iv = random(12);
  const cipher = await subtle().encrypt(aes(iv, stateContext(keyId, revision)), key, utf8(JSON.stringify(data)));
  return { format: FORMAT, keyId, revision, iv, cipher: new Uint8Array(cipher) };
}
export async function unseal({ keyId, key }: DataKey, state: SealedState): Promise<DataSnapshot> {
  const algorithm = aes(state.iv, stateContext(state.keyId, state.revision)), api = subtle();
  if (state.keyId !== keyId) throw new StorageError('unreadable');
  let data: ArrayBuffer;
  try { data = await api.decrypt(algorithm, key, state.cipher as BufferSource); }
  catch { throw new StorageError('unreadable'); }
  // Authentic, hence undamaged: this version does not know a value that a later one wrote. Never offer to erase it.
  try { return validateSnapshot(JSON.parse(new TextDecoder().decode(data))); }
  catch { throw new StorageError('newer'); }
}

export interface SealedDraft { format: 1; keyId: string; iv: Uint8Array; cipher: Uint8Array }
const draftContext = (keyId: string) => ['lunea-brouillon', FORMAT, keyId];
export async function sealDraft({ keyId, key }: DataKey, text: string): Promise<SealedDraft> {
  const iv = random(12), cipher = await subtle().encrypt(aes(iv, draftContext(keyId)), key, utf8(text));
  return { format: FORMAT, keyId, iv, cipher: new Uint8Array(cipher) };
}
export async function unsealDraft({ keyId, key }: DataKey, value: unknown): Promise<string> {
  const draft = known(value);
  if (draft.keyId !== keyId || !bytes(draft.iv, 12) || !bytes(draft.cipher)) throw new StorageError('unreadable');
  return new TextDecoder().decode(await subtle().decrypt(aes(draft.iv, draftContext(keyId)), key, draft.cipher as BufferSource));
}

export async function createFreeRing(): Promise<FreeRing> {
  const key = await subtle().generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { format: FORMAT, kind: 'free', keyId: newKeyId(), key };
}

const ringContext = (ring: Pick<PhraseRing, 'keyId' | 'kdf'>) =>
  ['lunea-cle', FORMAT, ring.keyId, ring.kdf.name, ring.kdf.ops, ring.kdf.memory, Array.from(ring.kdf.salt)];
async function wrappingKey(phrase: string, salt: Uint8Array, derive: DerivePhraseKey): Promise<CryptoKey> {
  const secret = utf8(phrase.normalize('NFC')), raw = await derive(secret, salt);
  try { return await importKey(raw); } finally { secret.fill(0); raw.fill(0); }
}
/** The raw data key exists only here, in memory, and is wiped before returning. */
export async function createPhraseRing(phrase: string, derive: DerivePhraseKey): Promise<{ ring: PhraseRing; key: DataKey }> {
  const ring = { keyId: newKeyId(), kdf: { ...KDF, salt: random(16) } }, iv = random(12);
  const wrapping = await wrappingKey(phrase, ring.kdf.salt, derive), raw = random(32);
  try {
    const wrapped = new Uint8Array(await subtle().encrypt(aes(iv, ringContext(ring)), wrapping, raw));
    return { ring: { format: FORMAT, kind: 'phrase', ...ring, iv, wrapped }, key: { keyId: ring.keyId, key: await importKey(raw) } };
  } finally { raw.fill(0); }
}
export async function openPhraseRing(ring: PhraseRing, phrase: string, derive: DerivePhraseKey): Promise<DataKey> {
  const wrapping = await wrappingKey(phrase, ring.kdf.salt, derive);
  let raw: Uint8Array;
  try { raw = new Uint8Array(await subtle().decrypt(aes(ring.iv, ringContext(ring)), wrapping, ring.wrapped as BufferSource)); }
  catch { throw new StorageError('phrase'); }
  try { return { keyId: ring.keyId, key: await importKey(raw) }; } finally { raw.fill(0); }
}

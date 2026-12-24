import type { DataSnapshot } from '../contracts';
import { validateSnapshot } from '../storage/validation';

/** Subset of libsodium-wrappers-sumo used by the format. */
export interface Sodium {
  ready?: Promise<unknown>;
  randombytes_buf(length: number): Uint8Array;
  crypto_pwhash(length: number, password: Uint8Array, salt: Uint8Array, ops: number, memory: number, algorithm: number): Uint8Array;
  // The wrapper encodes a string AAD as UTF-8.
  crypto_aead_xchacha20poly1305_ietf_encrypt(message: Uint8Array, aad: string, secret: null, nonce: Uint8Array, key: Uint8Array): Uint8Array;
  crypto_aead_xchacha20poly1305_ietf_decrypt(secret: null, cipher: Uint8Array, aad: string, nonce: Uint8Array, key: Uint8Array): Uint8Array;
  to_base64(bytes: Uint8Array, variant: number): string;
  from_base64(value: string, variant: number): Uint8Array;
}
export class BackupError extends Error {
  constructor(public readonly code: 'format' | 'version' | 'authentication' | 'size' | 'schema', message: string) { super(message); this.name = 'BackupError'; }
}
const MAX_TEXT = 16 * 1024 * 1024;
const BASE64_ORIGINAL = 1; // libsodium base64_variants.ORIGINAL, padded standard alphabet.
const OPS = 3;
const MEMORY = 64 * 1024 * 1024;
const ALG_ARGON2ID13 = 2;
const fail = (code: BackupError['code'], message: string): never => { throw new BackupError(code, message); };
const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);
const decodeUtf8 = (data: Uint8Array): string => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data);
/** The v1 derivation, shared with the vault. Blocks the calling thread: the interface goes through `deriveKey` in client.ts. */
export function deriveKeySync(sodium: Pick<Sodium, 'crypto_pwhash'>, password: Uint8Array, salt: Uint8Array): Uint8Array {
  if (salt.length !== 16) throw new Error('Sel de dérivation invalide.');
  try { return sodium.crypto_pwhash(32, password, salt, OPS, MEMORY, ALG_ARGON2ID13); }
  catch { throw new Error('Le chiffrement a échoué, sans doute par manque de mémoire. Fermez d’autres applications puis réessayez.'); }
}
interface Header { magic: 'LUNEA'; version: 1; kdf: 'argon2id13'; ops: number; memory: number; cipher: 'xchacha20poly1305'; salt: string; nonce: string }
const headerText = (h: Header): string => JSON.stringify({ magic: h.magic, version: h.version, kdf: h.kdf, ops: h.ops, memory: h.memory, cipher: h.cipher, salt: h.salt, nonce: h.nonce });
const cleanSnapshot = (snapshot: DataSnapshot): DataSnapshot => ({ schemaVersion: snapshot.schemaVersion, entries: snapshot.entries, customFields: snapshot.customFields, settings: snapshot.settings });

export function createBackupCodec(sodium: Sodium) {
  async function exportSnapshot(snapshot: DataSnapshot, passphrase: string): Promise<string> {
    await sodium.ready;
    const data = cleanSnapshot(snapshot);
    validateSnapshot(data);
    if (Array.from(passphrase.normalize('NFC')).length < 12) throw new Error('La phrase secrète doit contenir au moins 12 caractères.');
    const salt = sodium.randombytes_buf(16), nonce = sodium.randombytes_buf(24);
    const h: Header = { magic: 'LUNEA', version: 1, kdf: 'argon2id13', ops: OPS, memory: MEMORY, cipher: 'xchacha20poly1305', salt: sodium.to_base64(salt, BASE64_ORIGINAL), nonce: sodium.to_base64(nonce, BASE64_ORIGINAL) };
    const payload = utf8(JSON.stringify(data));
    if (payload.length > 11 * 1024 * 1024) return fail('size', 'Sauvegarde trop volumineuse.');
    const password = utf8(passphrase.normalize('NFC'));
    let key: Uint8Array | undefined;
    try {
      key = deriveKeySync(sodium, password, salt);
      const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(payload, headerText(h), null, nonce, key);
      const text = JSON.stringify({ header: h, ciphertext: sodium.to_base64(ciphertext, BASE64_ORIGINAL) });
      if (text.length > MAX_TEXT) return fail('size', 'Sauvegarde trop volumineuse.');
      return text;
    } finally { password.fill(0); key?.fill(0); payload.fill(0); }
  }
  async function decryptBackup(text: string, passphrase: string): Promise<DataSnapshot> {
    if (typeof text !== 'string' || text.length > MAX_TEXT) return fail('size', 'Sauvegarde trop volumineuse.');
    let value: any;
    try { value = JSON.parse(text); } catch { return fail('format', 'Fichier de sauvegarde invalide.'); }
    if (!value || typeof value !== 'object' || !value.header || value.header.magic !== 'LUNEA') return fail('format', 'Fichier de sauvegarde invalide.');
    const h = value.header;
    if (h.version !== 1) return fail('version', 'Version de sauvegarde inconnue.');
    if (Object.keys(value).sort().join(',') !== 'ciphertext,header' || Object.keys(h).sort().join(',') !== 'cipher,kdf,magic,memory,nonce,ops,salt,version' || h.kdf !== 'argon2id13' || h.cipher !== 'xchacha20poly1305' || h.ops !== OPS || h.memory !== MEMORY || typeof h.salt !== 'string' || typeof h.nonce !== 'string' || typeof value.ciphertext !== 'string') return fail('format', 'En-tête de sauvegarde invalide.');
    if (h.salt.length !== 24 || h.nonce.length !== 32 || value.ciphertext.length > MAX_TEXT || !/^[A-Za-z0-9+/]*={0,2}$/.test(h.salt) || !/^[A-Za-z0-9+/]*={0,2}$/.test(h.nonce) || !/^[A-Za-z0-9+/]*={0,2}$/.test(value.ciphertext)) return fail('format', 'Encodage de sauvegarde invalide.');
    await sodium.ready;
    let salt: Uint8Array, nonce: Uint8Array, cipher: Uint8Array;
    try { salt = sodium.from_base64(h.salt, BASE64_ORIGINAL); nonce = sodium.from_base64(h.nonce, BASE64_ORIGINAL); cipher = sodium.from_base64(value.ciphertext, BASE64_ORIGINAL); } catch { return fail('format', 'Encodage de sauvegarde invalide.'); }
    if (salt.length !== 16 || nonce.length !== 24 || cipher.length < 16 || sodium.to_base64(salt, BASE64_ORIGINAL) !== h.salt || sodium.to_base64(nonce, BASE64_ORIGINAL) !== h.nonce || sodium.to_base64(cipher, BASE64_ORIGINAL) !== value.ciphertext) return fail('format', 'Encodage de sauvegarde invalide.');
    const password = utf8(passphrase.normalize('NFC'));
    let key: Uint8Array | undefined, plain: Uint8Array | undefined;
    try {
      key = deriveKeySync(sodium, password, salt);
      try { plain = sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(null, cipher, headerText(h), nonce, key); }
      catch { return fail('authentication', 'Phrase secrète incorrecte ou sauvegarde altérée.'); }
      let snapshot: unknown;
      try { snapshot = JSON.parse(decodeUtf8(plain)); validateSnapshot(snapshot); }
      catch { return fail('schema', 'Données de sauvegarde invalides ou non prises en charge.'); }
      return snapshot as DataSnapshot;
    } finally { password.fill(0); key?.fill(0); plain?.fill(0); }
  }
  return { exportSnapshot, decryptBackup };
}
export { MAX_TEXT as MAX_BACKUP_TEXT_LENGTH };


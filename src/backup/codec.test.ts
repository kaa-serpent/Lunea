import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type DataSnapshot } from '../contracts';
import { BackupError, createBackupCodec, type Sodium } from './codec';

// Adapter exercises framing and validation only; native libsodium is verified on devices.
const fake: Sodium = {
  randombytes_buf: n => randomBytes(n),
  crypto_pwhash: (_n, password, salt) => createHash('sha256').update(password).update(salt).digest(),
  crypto_aead_xchacha20poly1305_ietf_encrypt: (message, aad, _secret, nonce, key) => {
    const cipher = createCipheriv('aes-256-gcm', key, nonce.subarray(0, 12));
    cipher.setAAD(Buffer.from(aad, 'utf8'));
    return Buffer.concat([cipher.update(message), cipher.final(), cipher.getAuthTag()]);
  },
  crypto_aead_xchacha20poly1305_ietf_decrypt: (_secret, bytes, aad, nonce, key) => {
    const cipher = createDecipheriv('aes-256-gcm', key, nonce.subarray(0, 12));
    cipher.setAAD(Buffer.from(aad, 'utf8')); cipher.setAuthTag(bytes.subarray(bytes.length - 16));
    return Buffer.concat([cipher.update(bytes.subarray(0, -16)), cipher.final()]);
  },
  to_base64: (bytes, variant) => { expect(variant).toBe(1); return Buffer.from(bytes).toString('base64'); },
  from_base64: (text, variant) => { expect(variant).toBe(1); return Buffer.from(text, 'base64'); },
};
const snapshot: DataSnapshot = { schemaVersion: 1, entries: [{ id: 'one', date: '2024-02-29', symptoms: { pain: 0 }, notes: 'Donnée fictive 🌸', customValues: {}, createdAt: '2024-02-29T00:00:00.000Z', updatedAt: '2024-02-29T00:00:00.000Z' }], customFields: [], settings: DEFAULT_SETTINGS };
const codec = createBackupCodec(fake);
describe('sauvegarde portable', () => {
  it('uses the installed native wrapper contract for UTF-8 authenticated headers', async () => {
    const require = createRequire(import.meta.url);
    const wrapperPath = join(dirname(require.resolve('react-native-libsodium/package.json')), 'lib/commonjs/lib.native.js');
    const wrapperRequire = createRequire(wrapperPath);
    const nativeExports: Record<string, unknown> = {};
    const bytes = (buffer: ArrayBuffer) => new Uint8Array(buffer);
    const arrayBuffer = (value: Uint8Array) => Uint8Array.from(value).buffer;
    // Execute the installed JS wrapper, including its real argument guards and
    // ArrayBuffer conversions. Only JSI cryptography is substituted; native
    // Argon2id/XChaCha20-Poly1305 still require device verification.
    runInNewContext(readFileSync(wrapperPath, 'utf8'), {
      exports: nativeExports, ArrayBuffer, Uint8Array, console,
      require: (name: string) => name === 'react-native'
        ? { NativeModules: { Libsodium: { install() {} } } }
        : wrapperRequire(name),
      global: {
        jsi_crypto_aead_xchacha20poly1305_ietf_encrypt: (message: ArrayBuffer, aad: string, nonce: ArrayBuffer, key: ArrayBuffer) =>
          arrayBuffer(fake.crypto_aead_xchacha20poly1305_ietf_encrypt(bytes(message), aad, null, bytes(nonce), bytes(key))),
        jsi_crypto_aead_xchacha20poly1305_ietf_decrypt: (cipher: ArrayBuffer, aad: string, nonce: ArrayBuffer, key: ArrayBuffer) =>
          arrayBuffer(fake.crypto_aead_xchacha20poly1305_ietf_decrypt(null, bytes(cipher), aad, bytes(nonce), bytes(key))),
      },
    });
    const nativeCodec = createBackupCodec({
      ...fake,
      // Native sodium returns plain Uint8Array values, unlike Node's pooled
      // Buffer subclasses whose slice() preserves the larger backing buffer.
      randombytes_buf: length => Uint8Array.from(fake.randombytes_buf(length)),
      crypto_pwhash: (...args) => Uint8Array.from(fake.crypto_pwhash(...args)),
      from_base64: (...args) => Uint8Array.from(fake.from_base64(...args)),
      crypto_aead_xchacha20poly1305_ietf_encrypt: nativeExports.crypto_aead_xchacha20poly1305_ietf_encrypt as Sodium['crypto_aead_xchacha20poly1305_ietf_encrypt'],
      crypto_aead_xchacha20poly1305_ietf_decrypt: nativeExports.crypto_aead_xchacha20poly1305_ietf_decrypt as Sodium['crypto_aead_xchacha20poly1305_ietf_decrypt'],
    });
    const encrypted = await nativeCodec.exportSnapshot(snapshot, 'phrase café longue');
    expect(await nativeCodec.decryptBackup(encrypted, 'phrase cafe\u0301 longue')).toEqual(snapshot);
    expect(await codec.decryptBackup(encrypted, 'phrase café longue')).toEqual(snapshot);
    await expect(nativeCodec.decryptBackup(encrypted, 'phrase incorrecte')).rejects.toMatchObject({ code: 'authentication' });
  });
  it('round-trips normalized passphrases and civil dates without exposing notes', async () => {
    const encrypted = await codec.exportSnapshot(snapshot, 'phrase café longue');
    expect(encrypted).not.toContain('Donnée fictive');
    expect(await codec.decryptBackup(encrypted, 'phrase cafe\u0301 longue')).toEqual(snapshot);
    expect(await codec.exportSnapshot(snapshot, 'phrase café longue')).not.toBe(encrypted);
  });
  it('reports the same authentication error for an incorrect phrase and tampering', async () => {
    const encrypted = await codec.exportSnapshot(snapshot, 'phrase secrète longue');
    const envelope = JSON.parse(encrypted);
    const raw = Buffer.from(envelope.ciphertext, 'base64'); raw[0] ^= 1; envelope.ciphertext = raw.toString('base64');
    for (const [file, phrase] of [[encrypted, 'wrong'], [JSON.stringify(envelope), 'phrase secrète longue']]) {
      await expect(codec.decryptBackup(file, phrase)).rejects.toMatchObject({ code: 'authentication' });
    }
  });
  it('authenticates the header and rejects unknown versions and excessive cost before derivation', async () => {
    const encrypted = JSON.parse(await codec.exportSnapshot(snapshot, 'phrase secrète longue'));
    const kdf = vi.spyOn(fake, 'crypto_pwhash');
    const altered = JSON.parse(JSON.stringify(encrypted));
    const nonce = Buffer.from(altered.header.nonce, 'base64'); nonce[0] ^= 1; altered.header.nonce = nonce.toString('base64');
    await expect(codec.decryptBackup(JSON.stringify(altered), 'phrase secrète longue')).rejects.toMatchObject({ code: 'authentication' });
    kdf.mockClear();
    encrypted.header.ops = 100000;
    await expect(codec.decryptBackup(JSON.stringify(encrypted), 'phrase secrète longue')).rejects.toMatchObject({ code: 'format' });
    expect(kdf).not.toHaveBeenCalled();
    encrypted.header.version = 2;
    await expect(codec.decryptBackup(JSON.stringify(encrypted), 'phrase secrète longue')).rejects.toMatchObject({ code: 'version' });
    kdf.mockRestore();
  });
  it('rejects short export passphrases', async () => {
    await expect(codec.exportSnapshot(snapshot, 'trop courte')).rejects.toThrow();
  });
  it('rejects malformed, oversized, and invalid schema content', async () => {
    await expect(codec.decryptBackup('x', 'phrase secrète longue')).rejects.toBeInstanceOf(BackupError);
    await expect(codec.decryptBackup('x'.repeat(16 * 1024 * 1024 + 1), 'phrase secrète longue')).rejects.toMatchObject({ code: 'size' });
    await expect(codec.exportSnapshot({ ...snapshot, schemaVersion: 2 } as unknown as DataSnapshot, 'phrase secrète longue')).rejects.toThrow();
  });
});



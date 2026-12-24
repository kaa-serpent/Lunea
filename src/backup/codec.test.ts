import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import sodium from 'libsodium-wrappers-sumo';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type DataSnapshot } from '../contracts';
import { BackupError, createBackupCodec, type Sodium } from './codec';

// Fast adapter for framing and validation; one test below uses the real libsodium.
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
  it('chiffre et relit avec le véritable libsodium (Argon2id et XChaCha20-Poly1305)', async () => {
    const real = createBackupCodec(sodium as unknown as Sodium);
    const encrypted = await real.exportSnapshot(snapshot, 'phrase café longue');
    expect(encrypted).not.toContain('Donnée fictive');
    expect(await real.decryptBackup(encrypted, 'phrase cafe\u0301 longue')).toEqual(snapshot);
    await expect(real.decryptBackup(encrypted, 'phrase incorrecte')).rejects.toMatchObject({ code: 'authentication' });
  }, 20000);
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



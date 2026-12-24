import sodium from 'libsodium-wrappers-sumo';

/** Same fixed costs as the `.lunea` v1 backup. */
export const KDF = { name: 'argon2id13', ops: 3, memory: 64 * 1024 * 1024 } as const;
/** Derives the 32-byte wrapping key. Injected into the vault so that a worker can replace it. */
export type DerivePhraseKey = (phrase: Uint8Array, salt: Uint8Array) => Promise<Uint8Array>;

/** Blocks the calling thread for about a second on a phone. */
export const derivePhraseKey: DerivePhraseKey = async (phrase, salt) => {
  await sodium.ready;
  return sodium.crypto_pwhash(32, phrase, salt, KDF.ops, KDF.memory, sodium.crypto_pwhash_ALG_ARGON2ID13);
};

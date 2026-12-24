import type { Vault } from '../contracts/platform';
import { derivePhraseKey } from './kdf';
import { createVault } from './vault';

export { StorageError, type StorageErrorCode } from './errors';
export const vault: Vault = createVault({ derive: derivePhraseKey });

import type { Vault } from '../contracts/platform';
import { deriveKey } from '../backup/client';
import { createVault } from './vault';

export { StorageError, type StorageErrorCode } from './errors';
export const vault: Vault = createVault({ derive: deriveKey });

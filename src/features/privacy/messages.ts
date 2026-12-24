import { StorageError } from '../../storage/errors';

/** Errors written for the person keep their text. Those of the browser, often in English, do not. */
export function messageOf(error: unknown): string {
  const known = error instanceof Error && ['Error', 'StorageError', 'BackupError'].includes(error.name) && error.message;
  return known || new StorageError('failed').message;
}

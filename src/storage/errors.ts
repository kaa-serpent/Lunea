export type StorageErrorCode = 'locked' | 'phrase' | 'unreadable' | 'newer' | 'blocked' | 'quota' | 'unavailable' | 'conflict' | 'failed';

const MESSAGES: Record<StorageErrorCode, string> = {
  locked: 'Le journal est verrouillé. Saisissez votre phrase de verrouillage.',
  phrase: 'Phrase de verrouillage incorrecte.',
  unreadable: 'Journal illisible ; les données enregistrées sont conservées telles quelles.',
  newer: 'Ce journal a été enregistré par une version plus récente de Lunea. Fermez toutes ses fenêtres puis rouvrez l’app pour la mettre à jour. Rien n’a été modifié.',
  blocked: 'Une autre fenêtre de Lunea bloque l’accès au journal. Fermez-la puis réessayez. Rien n’a été modifié.',
  quota: 'L’espace de stockage est insuffisant. Libérez de la place puis réessayez. Rien n’a été enregistré et le journal précédent est conservé.',
  unavailable: 'Ce navigateur ne permet pas d’enregistrer le journal sur cet appareil. Quittez la navigation privée ou mettez le navigateur à jour.',
  conflict: 'Le journal a changé dans une autre fenêtre. Rien n’a été modifié ; réessayez.',
  failed: 'Le stockage du navigateur a échoué. Rien n’a été modifié ; réessayez.',
};
export class StorageError extends Error {
  constructor(public readonly code: StorageErrorCode, message = MESSAGES[code]) { super(message); this.name = 'StorageError'; }
}

/** Turns a browser storage exception into a message a person can act on. */
export function storageError(error: unknown): StorageError {
  if (error instanceof StorageError) return error;
  switch ((error as { name?: string } | null)?.name) {
    case 'VersionError': return new StorageError('newer');
    case 'QuotaExceededError': return new StorageError('quota');
    case 'SecurityError': return new StorageError('unavailable');
    default: return new StorageError('failed');
  }
}

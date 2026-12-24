/** best-effort: the browser may delete the journal when the device runs out of space. */
export type Persistence = 'persistent' | 'best-effort' | 'unknown';

export async function persistenceState(): Promise<Persistence> {
  try { return await navigator.storage.persisted() ? 'persistent' : 'best-effort'; } catch { return 'unknown'; }
}
/** The browser decides, often without asking. A refusal can become an agreement later, so ask at each start. */
export async function requestPersistence(): Promise<Persistence> {
  try { return await navigator.storage.persist() ? 'persistent' : 'best-effort'; } catch { return 'unknown'; }
}

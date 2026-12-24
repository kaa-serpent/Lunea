import { StorageError } from '../../storage/errors';

/** Checks a day then writes it without another window saving the same day in between. */
export async function alone<T>(job: () => Promise<T>): Promise<T> {
  if (!navigator.locks) return job();
  const waiting = new AbortController(), timer = setTimeout(() => waiting.abort(), 10_000);
  let started = false;
  try { return await navigator.locks.request('lunea-journee', { signal: waiting.signal }, () => { started = true; clearTimeout(timer); return job(); }); }
  catch (error) { throw started ? error : new StorageError('blocked'); }
  finally { clearTimeout(timer); }
}

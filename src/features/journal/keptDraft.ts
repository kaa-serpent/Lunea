import { isCivilDate, type CivilDate, type JournalEntry } from '../../contracts';
import { vault } from '../../storage';
import { validEntry } from '../../storage/validation';

/** A draft in progress, sealed with the key of the journal: phones close background apps without warning. */
export interface KeptDraft {
  date: CivilDate;
  /** Version of the day the draft started from. */
  base?: Pick<JournalEntry, 'id' | 'updatedAt'>;
  draft: Partial<JournalEntry>;
  numberText: Record<string, string>;
}

const NAME = 'lunea-brouillon';
let queue: Promise<unknown> = Promise.resolve();
const enqueue = <T>(job: () => Promise<T>): Promise<T> => { const run = queue.then(job); queue = run.catch(() => undefined); return run; };

/** One window at a time keeps its draft; the browser frees the lock when that window dies. */
let release: (() => void) | undefined;
function hold(wait: number): Promise<boolean> {
  if (release || !navigator.locks) return Promise.resolve(true);
  return new Promise(resolve => {
    const waiting = new AbortController(), timer = setTimeout(() => waiting.abort(), wait);
    navigator.locks.request(NAME, { signal: waiting.signal }, () => {
      clearTimeout(timer);
      return new Promise<void>(free => { release = free; resolve(true); });
    }).catch(() => resolve(false));
  });
}
function letGo() { release?.(); release = undefined; }

/** Failures stay silent: the draft is still on screen, and saving the day reports its own errors. */
export function keepDraft(kept: KeptDraft): void {
  // Taken now: the journal may lock before the queue reaches this write.
  const write = vault.draftWriter();
  void enqueue(async () => { if (await hold(100)) await write(JSON.stringify(kept)); }).catch(() => undefined);
}
export function discardDraft(): void {
  void enqueue(async () => {
    if (navigator.locks && !release) return; // Another window's draft, or none.
    try { await vault.discardDraft(); } finally { letGo(); }
  }).catch(() => undefined);
}

export function parseDraft(text: string): KeptDraft | null {
  let value: any;
  try { value = JSON.parse(text); } catch { return null; }
  const { date, base, draft, numberText } = value ?? {};
  if (!isCivilDate(date) || !draft || typeof draft !== 'object' || !numberText || typeof numberText !== 'object') return null;
  if (base !== undefined && (typeof base?.id !== 'string' || typeof base.updatedAt !== 'string')) return null;
  const stamp = '2026-01-01T00:00:00.000Z';
  if (!validEntry({ symptoms: {}, notes: '', customValues: {}, createdAt: stamp, updatedAt: stamp, ...draft, id: 'brouillon', date })) return null;
  return { date, base, draft, numberText: Object.fromEntries(Object.entries(numberText).filter((pair): pair is [string, string] => typeof pair[1] === 'string')) };
}
/** Null without a draft, or while the window it belongs to is still alive. */
export const readKeptDraft = (): Promise<KeptDraft | null> => enqueue(async () => {
  try {
    const text = await vault.readDraft();
    // A reload may be faster than the release of the former page.
    if (!text || !await hold(1000)) return null;
    const kept = parseDraft(text);
    if (!kept) { await vault.discardDraft(); letGo(); }
    return kept;
  } catch { return null; }
});

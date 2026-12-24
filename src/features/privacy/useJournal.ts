import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { JournalRepository, RepositorySnapshot } from '../../contracts';
import { clearDialogs, showDialog } from '../../platform/dialog';
import { StorageError, vault } from '../../storage';
import { createVault } from '../../storage/vault';
import { readKeptDraft, type KeptDraft } from '../journal/keptDraft';
import { suspendReminders, syncReminders } from '../reminders';
import { clearReport } from '../report/print';
import { relockDelay, relockDue } from './device';
import { forgetOutsideJournal } from './erased';
import { messageOf } from './messages';

export type Gate = { step: 'loading' | 'locked' | 'open' } | { step: 'failed'; message: string } | { step: 'unreadable'; recoverable: boolean };
export interface Content { repository: JournalRepository; snapshot: RepositorySnapshot }
export interface Notice { text: string; retry?: boolean }

// Never given a phrase, so it finds the journal locked exactly when a phrase protects it, whatever this window has unlocked.
const witness = createVault({ derive: () => Promise.reject(new StorageError('failed')) });

/**
 * Follows the vault: what may be shown, when to read again, when to lock.
 * `keep` tells whether something unsaved must survive the lock; the journal is otherwise dropped from the page.
 */
export function useJournal({ busy, keep }: { busy: boolean; keep: boolean }) {
  const [gate, setGate] = useState<Gate>({ step: 'loading' });
  const [content, setContent] = useState<Content | null>(null);
  const [visible, setVisible] = useState(document.visibilityState !== 'hidden');
  /** Discreet mode: covered at startup and after each return, until the person asks to see. */
  const [covered, setCovered] = useState(true);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [erasures, setErasures] = useState(0);
  const live = useRef({ busy, keep, protectedByPhrase: false, shown: false, lockPending: false });
  live.current.busy = busy; live.current.keep = keep; live.current.shown = !!content;
  /** Raised by whatever makes a reading under way obsolete. */
  const turn = useRef(0);
  /** Looked for once per page: later, any draft on the device is the one on screen. */
  const found = useRef<{ searched: boolean; draft: KeptDraft | null }>({ searched: false, draft: null });

  const remind = async ({ settings, entries }: RepositorySnapshot) => {
    const locked = live.current.protectedByPhrase;
    // The real state of the lock replaces the stored field, which older versions wrote.
    try { await syncReminders({ ...settings, lockEnabled: locked }, entries, { locked }); setNotice(null); }
    catch { setNotice({ text: 'Rappels indisponibles. Vérifiez les réglages.' }); }
  };
  /** What must survive the lock keeps its screen, but not the journal behind it. */
  const conceal = () => setContent(current => current && live.current.keep
    ? { ...current, snapshot: { ...current.snapshot, entries: [], customFields: live.current.busy ? current.snapshot.customFields : [] } } : null);
  /** Asks the vault everything again. */
  const check = useCallback(async () => {
    // Still open for the save under way, but already locked for the person.
    if (live.current.lockPending) return;
    const mine = ++turn.current, obsolete = () => mine !== turn.current;
    try {
      const state = await vault.state();
      if (state === 'unreadable') {
        const recoverable = await vault.canRecover();
        if (!obsolete()) setGate({ step: 'unreadable', recoverable });
        return;
      }
      if (state === 'locked') {
        if (obsolete()) return;
        live.current.protectedByPhrase = true;
        suspendReminders();
        conceal();
        setGate({ step: 'locked' });
        return;
      }
      const repository = await vault.open(), snapshot = await repository.snapshot();
      const protectedByPhrase = await witness.state() === 'locked';
      const draft = found.current.searched ? null : await readKeptDraft();
      if (obsolete()) return;
      if (!found.current.searched) found.current = { searched: true, draft };
      live.current.protectedByPhrase = protectedByPhrase;
      setContent({ repository, snapshot }); setGate({ step: 'open' });
      await remind(snapshot);
      // The phrase was set while the page was going to the background.
      if (document.visibilityState === 'hidden' && !relockDelay()) lock();
    } catch (error) {
      if (obsolete()) return;
      if (__DEV__) console.warn('Lunea : lecture du journal impossible.', error);
      // The journal on screen is still valid: say that it may be out of date, without taking it away.
      if (live.current.shown) setNotice({ text: messageOf(error), retry: true });
      else setGate({ step: 'failed', message: messageOf(error) });
    }
  }, []);
  /** Shows what this window has just written. */
  const refresh = async () => {
    const mine = turn.current;
    try {
      const snapshot = await content!.repository.snapshot();
      if (mine !== turn.current) return;
      setContent(current => current && { ...current, snapshot });
      await remind(snapshot);
      // The write already succeeded: a failed re-read must not be reported as a failed save.
    } catch { setNotice({ text: 'Données enregistrées, mais l’affichage n’a pas pu être actualisé.', retry: true }); }
  };

  const lock = useCallback(() => {
    if (!live.current.protectedByPhrase) return;
    turn.current += 1;
    // A save started just before must finish; the lock screen already covers everything.
    if (live.current.busy) live.current.lockPending = true; else vault.lock();
    suspendReminders();
    clearDialogs();
    conceal();
    setGate({ step: 'locked' });
  }, []);
  const finishLock = () => { if (live.current.lockPending) { live.current.lockPending = false; vault.lock(); } };
  useEffect(() => { if (!busy) finishLock(); }, [busy]);

  const unlock = async (phrase: string) => {
    finishLock();
    // A damaged journal keeps its phrase: check() then says so and offers what can be done.
    try { await vault.unlock(phrase); }
    catch (error) { if (!(error instanceof StorageError && error.code === 'unreadable')) throw error; }
    setCovered(false);
    await check();
  };
  const recover = async () => { try { await vault.recoverPrevious(); } finally { await check(); } };
  /** After the journal itself has been erased: nothing here may suggest that it was not. */
  const erased = async () => {
    const remindersCleared = await forgetOutsideJournal();
    setErasures(count => count + 1);
    await check();
    if (!remindersCleared) showDialog('Journal effacé', 'Des rappels déjà programmés n’ont pas pu être retirés. Pour ne plus en recevoir, bloquez les notifications de Lunea dans les réglages du navigateur.');
  };
  const eraseForgotten = async () => {
    finishLock();
    try { await vault.eraseForgotten(); } catch (error) { await check(); throw error; }
    await erased();
  };
  const retry = () => { setNotice(null); if (!content) setGate({ step: 'loading' }); void check(); };

  useEffect(() => { void check(); return vault.onExternalChange(() => void check()); }, [check]);
  useEffect(() => {
    let hiddenAt: number | undefined, timer: ReturnType<typeof setTimeout> | undefined;
    const change = () => {
      clearTimeout(timer);
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        const delay = relockDelay();
        // At once rather than at the next frame, which may never come.
        flushSync(() => { setVisible(false); setCovered(true); if (!delay) lock(); });
        if (delay) timer = setTimeout(lock, delay * 60_000); // May sleep with the page, hence the check on return.
      } else {
        flushSync(() => { if (hiddenAt !== undefined && relockDue(hiddenAt, Date.now(), relockDelay())) lock(); setVisible(true); });
        hiddenAt = undefined;
        void check();
      }
    };
    document.addEventListener('visibilitychange', change);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', change); };
  }, [check, lock]);
  // A print in progress hides the page and locks the journal: its report stays until the return, no longer.
  useEffect(() => { if (visible && gate.step === 'locked') clearReport(); }, [visible, gate.step]);
  // Turning discreet mode on must not cover the screen at once; it applies from the next time in the background.
  const discreet = !!content?.snapshot.settings.discreet;
  useEffect(() => { if (visible && content && !discreet) setCovered(false); }, [visible, content, discreet]);

  return {
    gate, content, visible, notice, erasures, protectedByPhrase: live.current.protectedByPhrase,
    covered: discreet && covered, reveal: () => setCovered(false),
    takeDraft: () => { const { draft } = found.current; found.current.draft = null; return draft; },
    check, refresh, unlock, recover, erased, eraseForgotten, retry,
  };
}

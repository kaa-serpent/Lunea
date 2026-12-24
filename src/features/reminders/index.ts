import type { JournalEntry, PortableSettings } from '../../contracts';
import { dueSince, isNeutral, GENERAL_TEXT, nextOccurrence, schedule } from './due';
import { exchangeSchedule, registerNotifications, unregisterNotifications } from './notifications';
import { planReminders } from './plan';

// Kept outside the journal: the moment of the last check, nothing else.
const SEEN = 'lunea.rappels.vus';
const LONGEST_WAIT = 6 * 3_600_000;

interface Context { settings: PortableSettings; entries: JournalEntry[] }
export interface Messages { personal?: string; kindness?: string }
let context: Context | undefined;
let messages: Messages = {};
let pending: Promise<unknown> = Promise.resolve();
let timer: ReturnType<typeof setTimeout> | undefined;
let listening = false;
/** Used when the browser refuses localStorage. */
let seenInMemory: number | undefined;
const listeners = new Set<() => void>();

export const currentMessages = () => messages;
export function onMessages(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function publish(next: Messages) { messages = next; listeners.forEach(listener => listener()); }
export const dismissMessage = (kind: keyof Messages) => publish({ ...messages, [kind]: undefined });

/** Returns the last check and replaces it at once, so that two windows never show the same reminder. Keeps nothing without a reminder. */
function claim(now: Date, active: boolean): Date {
  let since = seenInMemory;
  try { since = Number(localStorage.getItem(SEEN) ?? undefined); if (active) localStorage.setItem(SEEN, String(+now)); else localStorage.removeItem(SEEN); } catch { /* The reminders of this session still work. */ }
  seenInMemory = +now;
  // First use, damaged value, or a clock that went back: nothing is due yet.
  return since !== undefined && Number.isFinite(since) && since < +now ? new Date(since) : now;
}

/** Due reminders follow the settings in force until now: a reminder set after its hour is not late. */
async function pass(next: Context) {
  const now = new Date(), former = context ?? next;
  const since = claim(now, planReminders(next.settings, next.entries, now).length > 0);
  context = next;
  if (isNeutral(next.settings)) publish({ personal: messages.personal && GENERAL_TEXT });
  else if (!next.settings.encouragementsEnabled && messages.kindness) dismissMessage('kindness');
  let notified: Set<number> | undefined;
  try { notified = await exchangeSchedule(schedule(next.settings, next.entries, now)); }
  catch { /* Notifications are a bonus: the reminders shown in the page do not depend on them. */ }
  // Erased or locked in the meantime.
  if (context !== next) return;
  // The wording follows the current privacy settings, even for a reminder planned before.
  const { discreet, lockEnabled, encouragementsEnabled } = next.settings;
  const settings = { ...former.settings, discreet, lockEnabled, encouragementsEnabled: former.settings.encouragementsEnabled && encouragementsEnabled };
  const due = dueSince(settings, former.entries, since, now, notified);
  if (due.length) publish({ ...messages, ...Object.fromEntries(due.map(item => [item.kind, item.text])) });
  arm();
}
const enqueue = (job: () => Promise<void>) => { const run = pending.then(job, job); pending = run.catch(() => undefined); return run; };
const check = () => { if (document.visibilityState === 'visible') void enqueue(async () => { if (context) await pass(context); }).catch(() => undefined); };

function arm() {
  clearTimeout(timer);
  if (!context) return;
  const now = new Date();
  const upcoming = planReminders(context.settings, context.entries, now).flatMap(reminder => nextOccurrence(reminder, now)?.getTime() ?? []);
  if (upcoming.length) timer = setTimeout(check, Math.min(Math.min(...upcoming) - +now + 100, LONGEST_WAIT));
}

/**
 * To call once the journal is open, then after each change. `locked` says that a lock phrase protects the journal:
 * texts then stay general. Always resolves to true: no permission is needed to be reminded inside Lunea.
 */
export async function syncReminders(settings: PortableSettings, entries: JournalEntry[], { locked = false } = {}) {
  if (!listening) { listening = true; document.addEventListener('visibilitychange', check); }
  await enqueue(() => pass({ settings: { ...settings, lockEnabled: settings.lockEnabled || locked }, entries }));
  return true;
}

/** Call only from a gesture. */
export async function enableNotifications() {
  const result = await registerNotifications();
  if (result === 'on') check();
  return result;
}
export const disableNotifications = () => enqueue(unregisterNotifications);

/** To call when the journal locks: its entries must not stay in memory. Unread messages, already general, remain. The next syncReminders resumes. */
export function suspendReminders() {
  context = undefined;
  clearTimeout(timer);
}

/** To call when the whole journal is erased, before the next syncReminders. */
export async function clearReminders() {
  const forget = () => {
    context = undefined;
    clearTimeout(timer);
    publish({});
    seenInMemory = undefined;
    try { localStorage.removeItem(SEEN); } catch { /* Nothing was stored. */ }
  };
  forget();
  await enqueue(async () => {
    // A check that was already waiting may have run in between.
    forget();
    await unregisterNotifications();
  });
}

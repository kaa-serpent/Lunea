import { addDays, localToday, type JournalEntry, type PortableSettings } from '../../contracts';
import { planReminders, type Reminder } from './plan';

const DAY = 86_400_000;
/** Older reminders are dropped: a long absence must not end in a pile of stale messages. */
const RECALL_DAYS = 7;
/** Android notifications stop this long after the last opening, since only the page can plan them. */
export const SCHEDULE_DAYS = 30;
export const GENERAL_TEXT = 'Vous avez un rappel.';

export interface Due { at: number; kind: 'personal' | 'kindness'; text: string }
export interface Scheduled { at: number; text: string }
export const isNeutral = (settings: PortableSettings) => !!(settings.discreet || settings.lockEnabled);

/** Moments in ]after, until], in local wall-clock time: 08:00 stays 08:00 when the clocks change. */
export function occurrences({ key, date, hour, minute, weekday }: Reminder, after: Date, until: Date): Date[] {
  const inside = (moment: Date) => moment > after && moment <= until;
  if (date) return inside(date) ? [date] : [];
  const result: Date[] = [], last = localToday(until);
  for (let day = localToday(after); day <= last; day = addDays(day, 1)) {
    const [year, month, number] = day.split('-').map(Number);
    if (key === 'monthly' && number !== 1) continue;
    const moment = new Date(year, month - 1, number, hour, minute);
    // Same convention as Routine.weekdays: 1 is Sunday.
    if (weekday !== undefined && moment.getDay() !== weekday - 1) continue;
    if (inside(moment)) result.push(moment);
  }
  return result;
}
const clock = (moment: Date) => moment.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const dayMonth = (moment: Date) => moment.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

function describe(moments: Date[], now: Date, neutral: boolean): string {
  if (neutral) return GENERAL_TEXT;
  const last = moments[moments.length - 1], day = localToday(last), today = localToday(now);
  const when = (day === today ? 'aujourd’hui' : day === addDays(today, -1) ? 'hier' : 'le ' + dayMonth(last)) + ' à ' + clock(last);
  return moments.length === 1 ? `Rappel personnel prévu ${when}.`
    : `${moments.length} rappels personnels sont passés. Le dernier était prévu ${when}.`;
}

/** What to show at opening: at most one line for personal reminders and one kind word. */
export function dueSince(settings: PortableSettings, entries: JournalEntry[], since: Date, now: Date, notified: ReadonlySet<number> = new Set()): Due[] {
  const from = new Date(Math.max(+since, +now - RECALL_DAYS * DAY));
  if (from >= now) return [];
  const personal = new Map<string, Date>();
  let word: Due | undefined;
  // Planned as of the last opening, so that dates which have passed since then are still there.
  for (const reminder of planReminders(settings, entries, from)) {
    const last = occurrences(reminder, from, now).at(-1);
    if (!last || notified.has(+last)) continue;
    if (reminder.key === 'kindness') {
      if (!word || +last > word.at) word = { at: +last, kind: 'kindness', text: reminder.message! };
      continue;
    }
    const group = `${reminder.key}-${reminder.slot}`, known = personal.get(group);
    if (!known || last > known) personal.set(group, last);
  }
  const result: Due[] = [];
  const moments = [...personal.values()].sort((a, b) => +a - +b);
  if (moments.length) result.push({ at: +moments[moments.length - 1], kind: 'personal', text: describe(moments, now, isNeutral(settings)) });
  if (word) result.push(word);
  return result;
}

/** Everything the service worker may know: moments and texts that say nothing about the journal. */
export function schedule(settings: PortableSettings, entries: JournalEntry[], now: Date): Scheduled[] {
  const until = new Date(+now + SCHEDULE_DAYS * DAY), neutral = isNeutral(settings), result = new Map<number, string>();
  // Discreet wording even in normal mode: words chosen from a mood or a phase stay in the page.
  for (const reminder of planReminders({ ...settings, discreet: true }, entries, now)) for (const moment of occurrences(reminder, now, until)) {
    if (reminder.key !== 'kindness') result.set(+moment, neutral ? GENERAL_TEXT : `Rappel personnel prévu le ${dayMonth(moment)} à ${clock(moment)}.`);
    else if (!result.has(+moment)) result.set(+moment, reminder.message!);
  }
  return [...result].map(([at, text]) => ({ at, text })).sort((a, b) => a.at - b.at);
}

export function nextOccurrence(reminder: Reminder, now: Date): Date | undefined {
  return occurrences(reminder, now, reminder.date ?? new Date(+now + 32 * DAY))[0];
}

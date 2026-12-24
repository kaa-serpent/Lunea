import { daysBetween, isCivilDate, localToday, type CivilDate, type JournalEntry } from '../contracts';

// Kept outside the journal: a restored journal must not bring another device's dates. Dates only, nothing else.
const LAST = 'lunea.sauvegarde.date', SNOOZED = 'lunea.sauvegarde.rappel';
const REMIND_AFTER_DAYS = 30, SNOOZE_DAYS = 7, FIRST_REMINDER_ENTRIES = 3;

function read(key: string, today: CivilDate): CivilDate | null {
  // Storage can be blocked; a date in the future comes from a wrong clock and would silence the reminder.
  try { const value = localStorage.getItem(key); return isCivilDate(value) && value <= today ? value : null; } catch { return null; }
}
const write = (key: string, date: CivilDate) => { try { localStorage.setItem(key, date); } catch { /* The reminder just comes back. */ } };

export const lastBackupDate = (today = localToday()) => read(LAST, today);
/** Only after the person confirmed having the file: the browser never tells. */
export const recordBackup = (date: CivilDate) => write(LAST, date);
export const snoozeBackupReminder = (today = localToday()) => write(SNOOZED, today);
/** To call when the whole journal is erased. */
export function forgetBackupDates() { try { localStorage.removeItem(LAST); localStorage.removeItem(SNOOZED); } catch { /* Nothing was stored. */ } }

/** Due from the third day written without any backup, then after 30 days if the journal changed since. */
export function backupReminderDue(entries: readonly Pick<JournalEntry, 'updatedAt'>[], today = localToday()): boolean {
  const snoozed = read(SNOOZED, today), last = read(LAST, today);
  if (snoozed && daysBetween(snoozed, today) < SNOOZE_DAYS) return false;
  if (!last) return entries.length >= FIRST_REMINDER_ENTRIES;
  return daysBetween(last, today) >= REMIND_AFTER_DAYS && entries.some(entry => localToday(new Date(entry.updatedAt)) > last);
}

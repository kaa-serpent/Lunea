import type { JournalEntry, PortableSettings } from '../../contracts';

// TODO(lot G): in-app reminders, calendar export and best-effort Android notifications.
export async function requestReminderPermission(_kindness = false) { return false; }
export async function syncReminders(_settings: PortableSettings, _entries: JournalEntry[]) { return true; }

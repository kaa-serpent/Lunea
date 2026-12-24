import { forgetBackupDates } from '../../backup';
import { clearReminders } from '../reminders';
import { notificationState } from '../reminders/notifications';
import { forgetDevicePreferences } from './device';

/**
 * Everything kept outside the journal. The only place to call after any erasure, whatever screen asked for it.
 * Never rejects, since the journal is already gone: false when scheduled reminders could not be removed.
 */
export async function forgetOutsideJournal(): Promise<boolean> {
  forgetBackupDates();
  forgetDevicePreferences();
  // Public news, but their presence shows that the contraception screen was used.
  try { localStorage.removeItem('ansm.gynecologie.v1'); } catch { /* Nothing was stored. */ }
  // Chrome also refuses to cancel what was never registered: only notifications in service deserve a warning.
  const notified = await notificationState() === 'on';
  try { await clearReminders(); return true; } catch { return !notified; }
}

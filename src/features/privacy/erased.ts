import { forgetBackupDates } from '../../backup';
import { forgetDevicePreferences } from './device';

/** Everything kept outside the journal. The only place to call after any erasure, whatever screen asked for it. */
export async function forgetOutsideJournal(): Promise<void> {
  forgetBackupDates();
  forgetDevicePreferences();
  // TODO(intégration G): await clearReminders();
}

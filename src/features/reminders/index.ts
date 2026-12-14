import * as Notifications from 'expo-notifications';
import type { JournalEntry, PortableSettings } from '../../contracts';
import { alertLabels, planReminders } from './plan';

const id = (key: string) => 'lunea-' + key + '-reminder';
let pending = Promise.resolve(true);

export async function requestReminderPermission() {
  const permission = await Notifications.getPermissionsAsync();
  return permission.granted || (await Notifications.requestPermissionsAsync()).granted;
}

export function syncReminders(settings: PortableSettings, entries: JournalEntry[]) {
  async function apply() {
    const plan = planReminders(settings, entries);
    for (const key of ['daily', ...Object.keys(alertLabels)]) {
      await Notifications.cancelScheduledNotificationAsync(id(key));
    }
    if (plan.length && !(await Notifications.getPermissionsAsync()).granted) return false;
    for (const { key, hour, minute, date } of plan) {
      await Notifications.scheduleNotificationAsync({
        identifier: id(key),
        content: { title: 'Rappel', body: 'Votre rappel personnel.' },
        trigger: date ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date }
          : { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
      });
    }
    return true;
  }
  pending = pending.then(apply, apply);
  return pending;
}

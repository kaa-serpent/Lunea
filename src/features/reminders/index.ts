import * as Notifications from 'expo-notifications';
import type { JournalEntry, PortableSettings } from '../../contracts';
import { planReminders } from './plan';

const id = (key: string) => 'lunea-' + key + '-reminder';
let pending = Promise.resolve(true);

export async function requestReminderPermission() {
  const permission = await Notifications.getPermissionsAsync();
  return permission.granted || (await Notifications.requestPermissionsAsync()).granted;
}

export function syncReminders(settings: PortableSettings, entries: JournalEntry[]) {
  async function apply() {
    const plan = planReminders(settings, entries);
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    for (const { identifier } of existing) {
      if (identifier.startsWith('lunea-') && identifier.endsWith('-reminder'))
        await Notifications.cancelScheduledNotificationAsync(identifier);
    }
    if (plan.length && !(await Notifications.getPermissionsAsync()).granted) return false;
    for (const { key, hour, minute, date, slot, weekday } of plan) {
      await Notifications.scheduleNotificationAsync({
        identifier: id(slot === undefined ? key : key + '-' + slot + '-' + (weekday ?? 'daily')),
        content: { title: 'Rappel', body: 'Votre rappel personnel.' },
        trigger: date ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date }
          : key === 'monthly' ? { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day: 1, hour, minute }
          : weekday ? { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour, minute }
          : { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
      });
    }
    return true;
  }
  pending = pending.then(apply, apply);
  return pending;
}

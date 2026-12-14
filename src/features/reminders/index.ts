import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { JournalEntry, PortableSettings } from '../../contracts';
import { planReminders } from './plan';

const id = (key: string) => 'lunea-' + key + '-reminder';
let pending = Promise.resolve(true);

const channelId = 'lunea-kindness';
async function prepareChannel() {
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(channelId, {
    name: 'Petits mots doux', importance: Notifications.AndroidImportance.HIGH,
    sound: null, enableVibrate: false, showBadge: false,
  });
}

export async function requestReminderPermission(kindness = false) {
  if (kindness) await prepareChannel();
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
    let channelReady = false;
    for (const { key, hour, minute, date, slot, weekday, message } of plan) {
      if (key === 'kindness') {
        if (!date || !message) continue;
        if (!channelReady) { await prepareChannel(); channelReady = true; }
        await Notifications.scheduleNotificationAsync({
          identifier: id('kindness-' + date.getTime()),
          content: { title: 'Un petit mot', body: message, sound: false },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId },
        });
        continue;
      }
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

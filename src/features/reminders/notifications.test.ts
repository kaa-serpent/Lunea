import { expect, it, vi } from 'vitest';
import * as notifications from 'expo-notifications';
import { DEFAULT_SETTINGS } from '../../contracts';
import { syncReminders } from './index';

const scheduled = vi.hoisted(() => vi.fn().mockResolvedValue([]));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily' },
  getPermissionsAsync: async () => ({ granted: true }),
  getAllScheduledNotificationsAsync: scheduled,
  setNotificationChannelAsync: vi.fn(),
  scheduleNotificationAsync: vi.fn(),
  cancelScheduledNotificationAsync: vi.fn(),
}));

it('annule les mots doux sans couper le rappel quotidien', async () => {
  const settings = { ...DEFAULT_SETTINGS, reminderEnabled: true };
  await syncReminders({ ...settings, encouragementsEnabled: true }, []);
  const schedule = vi.mocked(notifications.scheduleNotificationAsync);
  const requests = schedule.mock.calls.map(([request]) => request);
  const words = requests.filter(r => r.identifier?.startsWith('lunea-kindness-'));
  expect(words.length).toBeGreaterThanOrEqual(3);
  expect(new Set(words.map(r => r.identifier)).size).toBe(words.length);
  expect(words.every(r => r.content.sound === false && r.content.body)).toBe(true);
  expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith('lunea-kindness',
    expect.objectContaining({ sound: null, enableVibrate: false }));

  scheduled.mockResolvedValueOnce(requests);
  schedule.mockClear();
  await syncReminders(settings, []);
  for (const word of words)
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(word.identifier);
  expect(schedule).toHaveBeenCalledTimes(1);
  expect(schedule.mock.calls[0][0].identifier).toBe('lunea-daily-reminder');
});

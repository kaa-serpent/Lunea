import { addDays, localToday, type PortableSettings, type JournalEntry } from '../../contracts';
import { analyzeCycles } from '../insights/analysis';
import { premenstrualPatterns } from '../insights/personal';

export const alertLabels = {
  period: 'Préparer mes protections',
  symptoms: 'Symptômes récurrents avant les règles',
  pill: 'Contraception quotidienne',
  medicine: 'Traitement quotidien',
  appointment: 'Rendez-vous médical',
};
export type AlertKey = keyof typeof alertLabels;
export type Reminder = { key: AlertKey | 'daily'; hour: number; minute: number; date?: Date };

export function planReminders(settings: PortableSettings, entries: JournalEntry[], now = new Date()) {
  const reminders: Reminder[] = [];
  if (settings.reminderEnabled) reminders.push({ key: 'daily', hour: settings.reminderHour, minute: settings.reminderMinute });
  const alerts = settings.alerts ?? {};
  const today = localToday(now);
  const observed = entries.filter(entry => entry.date <= today);
  const analysis = !settings.periodFree && !settings.predictionsPaused && (alerts.period || alerts.symptoms)
    ? analyzeCycles(observed) : null;
  for (const key of Object.keys(alertLabels) as AlertKey[]) {
    const time = alerts[key];
    if (!time) continue;
    const [hour, minute] = time.slice(-5).split(':').map(Number);
    if (key === 'pill' || key === 'medicine') {
      reminders.push({ key, hour, minute });
      continue;
    }
    let day: string | null | undefined;
    if (key === 'appointment') day = time.slice(0, 10);
    else if (analysis?.prediction) day = key === 'period'
      ? addDays(analysis.prediction.start, -1)
      : premenstrualPatterns(observed, analysis, today).find(pattern => pattern.estimated)?.estimated;
    if (!day) continue;
    const date = new Date(day + 'T' + time.slice(-5) + ':00');
    if (date > now && date.getHours() === hour && date.getMinutes() === minute) reminders.push({ key, hour, minute, date });
  }
  return reminders;
}

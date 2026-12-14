import { addDays, daysBetween, localToday, type PortableSettings, type JournalEntry } from '../../contracts';
import { byPhase, comfort, everyday, enjoy } from './messages';
import { analyzeCycles, calendarPhases } from '../insights/analysis';
import { premenstrualPatterns } from '../insights/personal';

export const alertLabels = {
  period: 'Préparer mes protections',
  symptoms: 'Symptômes récurrents avant les règles',
  pill: 'Contraception',
  medicine: 'Traitement',
  monthly: 'Bilan mensuel',
  appointment: 'Rendez-vous médical',
};
export type AlertKey = keyof typeof alertLabels;
export type Reminder = { key: AlertKey | 'daily' | 'kindness'; message?: string; hour: number; minute: number; date?: Date; weekday?: number; slot?: number };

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
    if (key === 'pill' || key === 'medicine' || key === 'monthly') {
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
  settings.routines?.forEach(({ kind, time, weekdays }, slot) => {
    const [hour, minute] = time.split(':').map(Number);
    const base = { key: kind, hour, minute, slot };
    if (weekdays.length === 7) reminders.push(base);
    else for (const weekday of weekdays) reminders.push({ ...base, weekday });
  });
  if (settings.encouragementsEnabled) {
    const neutral = settings.discreet || settings.lockEnabled;
    const phases = calendarPhases(observed, today, !!(neutral || settings.periodFree || settings.predictionsPaused));
    const mood = neutral ? undefined : observed.find(entry => entry.date === today)?.symptoms.mood;
    for (let offset = 0; offset < 14; offset++) {
      const day = addDays(today, offset);
      const date = new Date(day + 'T14:00:00');
      if (date <= now || (date.getDay() !== 3 && date.getDay() !== 0)) continue;
      const phase = phases.get(day);
      const words = offset === 0 && mood !== undefined
        ? (mood > 0 ? comfort : enjoy)
        : phase === undefined ? everyday : byPhase[phase];
      // A stable rotation keeps the same message when a save rebuilds the schedule.
      const turn = Math.floor(daysBetween('1970-01-04', day) / 7) * 2 + (date.getDay() === 3 ? 1 : 0);
      reminders.push({ key: 'kindness', hour: 14, minute: 0, date, message: words[((turn % words.length) + words.length) % words.length] });
    }
  }
  return reminders;
}

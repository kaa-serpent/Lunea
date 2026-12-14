import { addDays, daysBetween, localToday, type PortableSettings, type JournalEntry } from '../../contracts';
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
      reminders.push({ key: 'kindness', hour: 14, minute: 0, date, message: words[Math.abs(turn) % words.length] });
    }
  }
  return reminders;
}

const comfort = [
  'Vous n’avez pas à tout porter seule. Un petit message à quelqu’un qui vous écoute, peut-être ?',
  'Même les jours difficiles, vous méritez autant de douceur que celle que vous offrez aux autres.',
  'Vous pouvez avoir une journée compliquée et être fière du chemin parcouru.',
];
const enjoy = [
  'Quel petit moment de la journée aimeriez-vous garder en mémoire ?',
  'Une chanson qui vous fait sourire mérite bien un deuxième passage.',
  'Les petits plaisirs comptent aussi. Lequel vous ferait envie aujourd’hui ?',
];
const everyday = [
  'Vous avez le droit d’aller à votre rythme.',
  'Une petite pause, juste pour vous. Le reste peut attendre quelques minutes.',
  'Pensez à une petite chose que vous avez faite pour vous cette semaine. Elle compte.',
  'Un peu de lumière, une gorgée d’eau, un instant à vous. Parfois, ça fait du bien.',
  'Vous n’avez rien à prouver pour mériter un moment agréable.',
];
// Same order as the cycle ring. A phase never implies a particular mood.
const byPhase = [
  ['Un peu de confort, à votre façon. De quoi auriez-vous envie maintenant ?', 'Le repos aussi a sa place dans votre journée.', 'Vous pouvez ralentir sans avoir à vous justifier.'],
  ['Une petite envie à explorer ? Un premier pas suffit.', 'Vous pouvez essayer quelque chose juste pour le plaisir.', 'Ce qui vous rend curieuse mérite un peu de votre temps.'],
  ['Un sourire partagé ou un moment au calme ? À vous de choisir.', 'Un petit mot à une personne qui vous fait rire, ça vous dit ?', 'Votre façon d’être vous suffit, aujourd’hui aussi.'],
  ['Vous pouvez laisser une chose pour demain.', 'Et si vous vous parliez comme à une amie chère ?', 'Faire de votre mieux peut aussi vouloir dire en faire moins.'],
];

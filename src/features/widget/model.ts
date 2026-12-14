import { daysBetween, localToday, type RepositorySnapshot } from '../../contracts';
import { analyzeCycles } from '../insights/analysis';

export function widgetState(snapshot: RepositorySnapshot, now = new Date()) {
  const { settings, entries } = snapshot;
  if (settings.widgetEnabled !== true || settings.discreet || settings.lockEnabled || settings.periodFree) return null;
  const today = localToday(now);
  const analysis = analyzeCycles(entries.filter(entry => entry.date <= today), settings.predictionsPaused);
  const start = analysis.starts.at(-1);
  if (!start) return null;
  const day = daysBetween(start, today) + 1;
  if (day > 90) return null;
  const total = analysis.prediction ? daysBetween(start, analysis.prediction.estimated) : 0;
  const expiry = new Date(now);
  expiry.setHours(24, 0, 0, 0);
  return { day, total: total >= day ? total : 0, expiry: expiry.getTime() };
}

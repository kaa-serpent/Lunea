import { addDays, daysBetween, isCivilDate, type CivilDate, type JournalEntry } from '../../contracts';
import { analyzeCycles, completedPeriods, type PeriodEstimate } from '../insights/analysis';

type Window = { start: CivilDate; end: CivilDate };
type Plan = {
  today: CivilDate;
  limit: CivilDate;
  windows: Window[];
  earlyEstimate?: PeriodEstimate;
  lengths: number[];
  reason: 'paused' | 'insufficient' | 'incomplete' | 'expired' | null;
};

function appendWindow(windows: Window[], start: CivilDate, end: CivilDate) {
  const last = windows.at(-1);
  if (last && start <= addDays(last.end, 1)) {
    if (end > last.end) last.end = end;
  } else windows.push({ start, end });
}

export function annualPlan(entries: JournalEntry[], today: CivilDate, paused: boolean): Plan {
  const nextYear = (Number(today.slice(0, 4)) + 1).toString().padStart(4, '0');
  const anniversary = nextYear + today.slice(4);
  // On 29 February the last day shown is 28 February of the following year.
  const limit = isCivilDate(anniversary) ? addDays(anniversary, -1) : nextYear + '-02-28';
  const observed = entries.filter(entry => entry.date <= today);
  const analysis = analyzeCycles(observed, paused);
  const { prediction, averageLength, cycles } = analysis;
  const periods = completedPeriods(observed, cycles);
  const lengths = periods.map(item => daysBetween(item.start, item.nextStart));
  const plan: Plan = { today, limit, windows: [], lengths, reason: analysis.predictionReason };
  const start = analysis.starts.at(-1);
  if (analysis.earlyEstimate && start) {
    const early = analysis.earlyEstimate;
    if (early.end < today || daysBetween(start, today) >= 90) return { ...plan, reason: 'expired' };
    // This is a window for onset only. The annual simulator requires known durations.
    return { ...plan, earlyEstimate: early };
  }
  if (!prediction || !start || !averageLength) return plan;
  if (lengths.length < 3) return { ...plan, reason: 'insufficient' };
  if (prediction.end < today || daysBetween(start, today) >= 90) return { ...plan, reason: 'expired' };

  const flow = new Map(observed.map(item => [item.date, item.flow]));
  for (let date = start; date < today; date = addDays(date, 1)) {
    if (!flow.get(date)) return { ...plan, reason: 'incomplete' };
  }
  const longest = Math.max(...periods.map(item => item.length));
  // Include the current period until its end is recorded, never treating a blank day as "none".
  if (!observed.some(item => item.date >= start && item.flow === 'none')) {
    const last = addDays(start, longest - 1);
    appendWindow(plan.windows, today, last > today ? last : today);
  }
  const stride = Math.round(averageLength);
  const margin = daysBetween(prediction.estimated, prediction.end);
  const earliest = flow.get(today) === 'none' ? addDays(today, 1) : today;
  if (prediction.end < earliest) return { ...plan, reason: 'expired' };
  // Planning heuristic, not a confidence interval. Merge overlaps to avoid false precision.
  for (let i = 1; ; i++) {
    const center = addDays(start, stride * i);
    const radius = Math.ceil(margin * Math.sqrt(i));
    const first = addDays(center, -radius);
    if (first > limit) break;
    const last = addDays(center, radius + longest - 1);
    appendWindow(plan.windows, first < earliest ? earliest : first, last > limit ? limit : last);
    if (last >= limit) break;
  }
  return plan;
}

export function checkEvent(plan: Plan, from: string, to: string) {
  if (plan.reason || !isCivilDate(from) || !isCivilDate(to) ||
      from < plan.today || from > to || to > plan.limit) return null;
  return plan.windows.filter(window => window.start <= to && window.end >= from);
}

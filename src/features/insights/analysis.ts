import { addDays, daysBetween, type CivilDate, type JournalEntry, type Symptom } from '../../contracts';

export interface Cycle { start: CivilDate; nextStart: CivilDate; length: number; missingFlowDays: number }
export interface PeriodEstimate {
  estimated: CivilDate;
  start: CivilDate;
  end: CivilDate;
  cyclesUsed: number;
}
export interface CycleAnalysis {
  cycles: Cycle[];
  starts: CivilDate[];
  averageLength: number | null;
  /** Différence entre les durées maximale et minimale observées. */
  variability: number | null;
  /** Only this estimate can feed phase calculations, reminders and long-term planning. */
  prediction: PeriodEstimate | null;
  earlyEstimate: PeriodEstimate | null;
  predictionReason: 'paused' | 'insufficient' | 'incomplete' | null;
  missingFlowDays: number;
  spottingDays: number;
}
const hasFlow = (entry?: JournalEntry) => entry?.flow === 'light' || entry?.flow === 'medium' || entry?.flow === 'heavy';

function onset(start: CivilDate, length: number, margin: number, cyclesUsed: number): PeriodEstimate {
  const estimated = addDays(start, Math.round(length));
  return { estimated, start: addDays(estimated, -margin), end: addDays(estimated, margin), cyclesUsed };
}

/** A missing flow log never means "no bleeding". Keep the initial estimate separate
 * so it cannot produce theoretical phases, annual projections or reminders. */
export function analyzeCycles(entries: JournalEntry[], paused = false): CycleAnalysis {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(sorted.map(entry => [entry.date, entry]));
  const starts = sorted.filter(entry => hasFlow(entry) && !hasFlow(byDate.get(addDays(entry.date, -1)))).map(entry => entry.date);
  const cycles: Cycle[] = starts.slice(0, -1).map((start, index) => {
    const nextStart = starts[index + 1];
    const length = daysBetween(start, nextStart);
    // Éviter une boucle sur des millénaires en cas de dates aberrantes.
    let missingFlowDays = length > 366 ? length : 0;
    for (let i = 0; length <= 366 && i < length; i++) if (byDate.get(addDays(start, i))?.flow === undefined) missingFlowDays++;
    return { start, nextStart, length, missingFlowDays };
  });
  const lengths = cycles.map(cycle => cycle.length);
  const averageLength = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : null;
  const variability = lengths.length ? Math.max(...lengths) - Math.min(...lengths) : null;
  const missingFlowDays = cycles.reduce((sum, cycle) => sum + cycle.missingFlowDays, 0);
  const predictionReason = paused ? 'paused' : cycles.length < 3 ? 'insufficient' : missingFlowDays ? 'incomplete' : null;
  const margin = Math.max(1, Math.ceil((variability ?? 0) / 2));
  const last = starts.at(-1);
  const prediction = !predictionReason && last && averageLength !== null
    ? onset(last, averageLength, margin, cycles.length) : null;
  let earlyEstimate: PeriodEstimate | null = null;
  if (last && !paused && !prediction) {
    // Bleeding duration does not determine cycle length. Never learn from gaps.
    earlyEstimate = averageLength === null || missingFlowDays
      ? onset(last, 28, 7, 0)
      : onset(last, averageLength, Math.max(7, margin), cycles.length);
  }
  return { cycles, starts, averageLength, variability, missingFlowDays,
    spottingDays: sorted.filter(entry => entry.spotting === true).length,
    prediction, earlyEstimate, predictionReason };
}

export function earlyEstimateNote(cyclesUsed: number) {
  if (!cyclesUsed) return 'Lunea suppose un cycle de 28 jours à partir du premier jour des dernières règles saisies. Votre cycle peut être plus court ou plus long.';
  return cyclesUsed === 1 ? 'Estimation basée sur un seul cycle. La date peut varier.'
    : 'Estimation basée sur deux cycles seulement. La date peut varier.';
}

/** Calendar landmarks only. Flow data cannot confirm ovulation. */
export function phaseDates(entries: JournalEntry[], start: CivilDate, today: CivilDate, next?: CivilDate) {
  const flow = new Map(entries.map(entry => [entry.date, entry.flow]));
  let date = start;
  while (date < today && flow.get(date) && flow.get(date) !== 'none') date = addDays(date, 1);
  // A missing log is not evidence that bleeding stopped.
  const afterPeriod = flow.get(date) === 'none' ? date : undefined;
  const ovulation = next ? addDays(next, -14) : undefined;
  if (!ovulation || ovulation <= (afterPeriod ?? date)) return { start, afterPeriod };
  return { start, afterPeriod, ovulation, luteal: addDays(ovulation, 1) };
}

function periodLengths(entries: JournalEntry[], cycles: Cycle[]) {
  const byDate = new Map(entries.map(entry => [entry.date, entry]));
  return cycles.map(cycle => {
    let days = 0;
    while (days < cycle.length && hasFlow(byDate.get(addDays(cycle.start, days)))) days++;
    return days;
  });
}

function meanPeriodDays(entries: JournalEntry[], cycles: Cycle[]) {
  const durations = periodLengths(entries, cycles);
  if (!durations.length) return null;
  return Math.round(durations.reduce((sum, days) => sum + days, 0) / durations.length);
}

// Use completed cycles only. A gap in flow can split a single period in two.
export function completedPeriods(entries: JournalEntry[], cycles: Cycle[]) {
  const flow = new Map(entries.map(entry => [entry.date, entry.flow]));
  const first = entries.reduce((min, entry) => entry.date < min ? entry.date : min, entries[0]?.date);
  const complete = cycles.filter(cycle => !cycle.missingFlowDays &&
    (cycle.start === first || flow.get(addDays(cycle.start, -1)) === 'none'));
  const lengths = periodLengths(entries, complete);
  return complete.map(({ start, nextStart }, i) => ({
    start, nextStart, length: lengths[i],
  }));
}

/** Lit une valeur par jour et la répartit dans les quatre phases des cycles terminés. */
export function phaseStats(entries: JournalEntry[], periods: ReturnType<typeof completedPeriods>,
  read: (entry: JournalEntry) => number | undefined) {
  const readings = new Map(entries.map(entry => [entry.date, read(entry)]));
  const counts = Array.from({ length: 4 }, () => ({ recorded: 0, present: 0, sum: 0 }));
  let cycles = 0;
  for (const { start, nextStart, length } of periods) {
    const afterPeriod = addDays(start, length);
    const ovulation = addDays(nextStart, -14);
    if (ovulation <= afterPeriod) continue;
    const segments = makeSegments(start, afterPeriod, ovulation, addDays(ovulation, 1), nextStart, false);
    let logged = false;
    segments.forEach(({ date, days }, phase) => {
      for (let i = 0; i < days; i++) {
        const value = readings.get(addDays(date, i));
        if (value === undefined) continue;
        logged = true;
        counts[phase].recorded++;
        counts[phase].sum += value;
        if (value > 0) counts[phase].present++;
      }
    });
    if (logged) cycles++;
  }
  return { counts, cycles };
}

export function phaseFrequency(entries: JournalEntry[], periods: ReturnType<typeof completedPeriods>, symptom: Symptom) {
  const { counts, cycles } = phaseStats(entries, periods, entry => entry.symptoms[symptom]);
  return { counts: counts.map(({ recorded, present }) => ({ recorded, present })), cycles };
}

/** Fréquence d’un symptôme selon le jour du cycle (1 = premier jour de flux), sur les cycles terminés. */
export function cycleDayFrequency(entries: JournalEntry[], periods: ReturnType<typeof completedPeriods>,
  symptom: Symptom, maxDay = 35) {
  const readings = new Map(entries.map(entry => [entry.date, entry.symptoms[symptom]]));
  const days = Array.from({ length: maxDay }, (_, i) => ({ day: i + 1, recorded: 0, present: 0 }));
  for (const { start, nextStart } of periods) {
    const cycleLength = Math.min(daysBetween(start, nextStart), maxDay);
    for (let i = 0; i < cycleLength; i++) {
      const value = readings.get(addDays(start, i));
      if (value === undefined) continue;
      days[i].recorded++;
      if (value > 0) days[i].present++;
    }
  }
  return days;
}

/** Half-open intervals so every day belongs to exactly one colour on the ring. */
export function cycleSegments(entries: JournalEntry[], analysis: CycleAnalysis, today: CivilDate) {
  const start = analysis.starts.at(-1);
  if (!start || !analysis.prediction || analysis.prediction.end < today || daysBetween(start, today) >= 90) return null;
  const next = analysis.prediction.estimated;
  const dates = phaseDates(entries, start, today, next);
  if (!dates.ovulation || !dates.luteal) return null;
  let afterPeriod = dates.afterPeriod;
  if (!afterPeriod) {
    // While bleeding continues, use the mean of the recorded periods in complete cycles.
    const mean = meanPeriodDays(entries, analysis.cycles);
    if (!mean) return null;
    afterPeriod = addDays(start, mean);
    if (afterPeriod <= today || afterPeriod >= dates.ovulation) return null;
  }
  return makeSegments(start, afterPeriod, dates.ovulation, dates.luteal, next, !dates.afterPeriod);
}

function makeSegments(start: CivilDate, afterPeriod: CivilDate, ovulation: CivilDate, luteal: CivilDate, next: CivilDate, estimatedEnd: boolean) {
  const boundaries = [start, afterPeriod, ovulation, luteal, next];
  const total = daysBetween(start, next);
  return boundaries.slice(0, -1).map((date, index) => {
    const days = daysBetween(date, boundaries[index + 1]);
    return {
      date, days, estimated: index >= 2 || (index === 1 && estimatedEnd),
      offset: daysBetween(start, date) / total, fraction: days / total,
    };
  });
}

/** Project only one additional cycle. Never add forecasts to the journal. */
export function calendarPhases(entries: JournalEntry[], today: CivilDate, paused: boolean) {
  const result = new Map<CivilDate, number>();
  if (paused) return result;
  const observed = entries.filter(entry => entry.date <= today);
  const analysis = analyzeCycles(observed, paused);
  const { prediction, averageLength } = analysis;
  const start = analysis.starts.at(-1);
  if (!start || !prediction || !averageLength || prediction.end < today || daysBetween(start, today) >= 90) return result;

  function include(segments: ReturnType<typeof cycleSegments>) {
    segments?.forEach(({ date, days }, phase) => {
      for (let i = 0; i < days; i++) result.set(addDays(date, i), phase);
    });
  }
  include(cycleSegments(observed, analysis, today));
  const period = meanPeriodDays(observed, analysis.cycles);
  const next = prediction.estimated;
  const length = Math.round(averageLength);
  if (period && period < length - 14) {
    const end = addDays(next, length);
    include(makeSegments(next, addDays(next, period), addDays(end, -14), addDays(end, -13), end, true));
  }
  return result;
}

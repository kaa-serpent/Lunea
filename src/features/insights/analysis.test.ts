import { describe, expect, it } from 'vitest';
import { addDays, type JournalEntry } from '../../contracts';
import { analyzeCycles, calendarPhases, completedPeriods, cycleDayFrequency, cycleSegments, phaseDates, phaseFrequency, phaseStats } from './analysis';
const entry = (date: string, flow: JournalEntry['flow'] = 'none'): JournalEntry => ({ id: date, date, flow, symptoms: {}, notes: '', customValues: {}, createdAt: '', updatedAt: '' });
const sample = () => Array.from({ length: 85 }, (_, i) => entry(addDays('2025-01-01', i), i % 28 === 0 ? 'medium' : 'none'));
describe('analyzeCycles', () => {
  it('anchors the rough estimate to the first flow day, including after a correction', () => {
    const days = Array.from({ length: 5 }, (_, i) => entry(addDays('2026-03-01', i), 'light'));
    const expected = { estimated: '2026-03-29', start: '2026-03-22', end: '2026-04-05', cyclesUsed: 0 };
    expect(analyzeCycles(days.slice(0, 1)).earlyEstimate).toEqual(expected);
    expect(analyzeCycles(days.slice(1)).earlyEstimate?.estimated).toBe('2026-03-30');
    const result = analyzeCycles([...days].reverse());
    expect(result.earlyEstimate).toEqual(expected);
    expect(result.averageLength).toBeNull();
    expect(result.prediction).toBeNull();
    expect(cycleSegments(days, result, '2026-03-05')).toBeNull();
    expect(calendarPhases(days, '2026-03-05', false).size).toBe(0);
    expect(analyzeCycles(days, true).earlyEstimate).toBeNull();
    expect(analyzeCycles([]).earlyEstimate).toBeNull();
    expect(analyzeCycles([{ ...entry('2026-03-01'), spotting: true }]).earlyEstimate).toBeNull();
  });
  it('uses the measured length after one cycle, then the mean, then retires the rough estimate', () => {
    const data = sample();
    data[28].flow = 'none';
    data[30].flow = 'heavy';
    expect(analyzeCycles(data.slice(0, 31)).earlyEstimate).toEqual({
      estimated: '2025-03-02', start: '2025-02-23', end: '2025-03-09', cyclesUsed: 1,
    });
    expect(analyzeCycles(data.slice(0, 57)).earlyEstimate).toEqual({
      estimated: '2025-03-26', start: '2025-03-19', end: '2025-04-02', cyclesUsed: 2,
    });
    expect(analyzeCycles(data).earlyEstimate).toBeNull();
    data[10].flow = undefined;
    expect(analyzeCycles(data).earlyEstimate?.cyclesUsed).toBe(0);
  });
  it('requires three complete cycles for extended predictions and respects pause', () => {
    const data = sample();
    expect(analyzeCycles(data.slice(0, 57)).predictionReason).toBe('insufficient');
    expect(analyzeCycles(data).prediction).toEqual({ estimated: '2025-04-23', start: '2025-04-22', end: '2025-04-24', cyclesUsed: 3 });
    expect(analyzeCycles(data, true).prediction).toBeNull();
    expect(analyzeCycles(data, true).predictionReason).toBe('paused');
  });
  it('recalculates after a retroactive correction and does not infer missing data', () => {
    const data = sample();
    data[10].flow = undefined;
    expect(analyzeCycles(data).predictionReason).toBe('incomplete');
    data[10].flow = 'none';
    expect(analyzeCycles(data).prediction).not.toBeNull();
    data[28].flow = 'none';
    expect(analyzeCycles(data).cycles.map(cycle => cycle.length)).toEqual([56, 28]);
  });
  it('keeps the estimated onset at the rounded mean with variable cycle lengths', () => {
    const data = sample();
    data[28].flow = 'none';
    data[30].flow = 'medium';
    expect(analyzeCycles(data).prediction).toEqual({
      estimated: '2025-04-23', start: '2025-04-21', end: '2025-04-25', cyclesUsed: 3,
    });
  });
  it('keeps spotting separate and preserves explicit zero', () => {
    const data = [entry('2025-01-01')]; data[0].spotting = true; data[0].symptoms.pain = 0;
    expect(analyzeCycles(data).spottingDays).toBe(1);
    expect(analyzeCycles(data).starts).toEqual([]);
  });
});

describe('phaseDates', () => {
  const start = '2026-12-20';
  const entries = [entry(start, 'heavy'), entry('2026-12-21', 'light'), entry('2026-12-22')];
  it('distinguishes the first recorded day without flow from theoretical dates across years', () => {
    expect(phaseDates(entries, start, '2026-12-22', '2027-01-17')).toEqual({
      start, afterPeriod: '2026-12-22', ovulation: '2027-01-03', luteal: '2027-01-04',
    });
  });
  it('omits unsupported transitions and ignores future logs', () => {
    expect(phaseDates([entries[0], entries[2]], start, '2026-12-22').afterPeriod).toBeUndefined();
    expect(phaseDates(entries, start, '2026-12-21').afterPeriod).toBeUndefined();
    expect(phaseDates(entries, start, '2026-12-22').ovulation).toBeUndefined();
    expect(phaseDates(entries, start, '2026-12-22', '2027-01-04').ovulation).toBeUndefined();
  });
});

describe('lectures par phase et par jour du cycle', () => {
  const build = () => {
    const entries = Array.from({ length: 85 }, (_, i): JournalEntry => ({
      id: String(i), date: addDays('2025-01-01', i), flow: i % 28 < 4 ? 'medium' : 'none',
      symptoms: { mood: i % 28 === 24 ? 2 : 0 }, customValues: {}, notes: '', createdAt: '', updatedAt: '',
    }));
    const analysis = analyzeCycles(entries);
    return { entries, periods: completedPeriods(entries, analysis.cycles) };
  };

  it('somme les valeurs par phase sans compter les jours non renseignés', () => {
    const { entries, periods } = build();
    delete entries[5].symptoms.mood;
    const { counts, cycles } = phaseStats(entries, periods, entry => entry.symptoms.mood);
    expect(cycles).toBe(3);
    expect(counts.reduce((sum, phase) => sum + phase.recorded, 0)).toBe(3 * 28 - 1);
    expect(counts[3].sum).toBe(6);
    expect(phaseFrequency(entries, periods, 'mood').counts[3]).toEqual({ recorded: counts[3].recorded, present: 3 });
  });

  it('range les saisies par jour du cycle', () => {
    const { entries, periods } = build();
    const days = cycleDayFrequency(entries, periods, 'mood');
    expect(days).toHaveLength(35);
    expect(days[24]).toEqual({ day: 25, recorded: 3, present: 3 });
    expect(days[0]).toEqual({ day: 1, recorded: 3, present: 0 });
    expect(days[30]).toEqual({ day: 31, recorded: 0, present: 0 });
  });
});

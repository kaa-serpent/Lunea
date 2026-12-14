import { describe, expect, it } from 'vitest';
import { addDays, type JournalEntry } from '../../contracts';
import { analyzeCycles, phaseDates } from './analysis';
const entry = (date: string, flow: JournalEntry['flow'] = 'none'): JournalEntry => ({ id: date, date, flow, symptoms: {}, notes: '', customValues: {}, createdAt: '', updatedAt: '' });
const sample = () => Array.from({ length: 85 }, (_, i) => entry(addDays('2025-01-01', i), i % 28 === 0 ? 'medium' : 'none'));
describe('analyzeCycles', () => {
  it('requires three complete cycles and respects pause', () => {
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

import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isCivilDate } from './index';
describe('civil dates independent of timezone', () => {
  it('rejects invalid and ambiguous calendar dates', () => {
    for (const date of ['0001-02-29', '0100-02-29', '2025-02-29', '1900-02-29', '2026-04-31', '2026-1-01', '2026-01-01T00:00Z', '0000-01-01']) expect(isCivilDate(date)).toBe(false);
    expect(isCivilDate('0004-02-29')).toBe(true);
    expect(isCivilDate('0001-02-28')).toBe(true);
    expect(isCivilDate('2000-02-29')).toBe(true);
    expect(isCivilDate('2024-02-29')).toBe(true);
  });
  it('counts calendar days across daylight saving and year changes', () => {
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-03-30', '2026-03-28')).toBe(-2);
  });
});


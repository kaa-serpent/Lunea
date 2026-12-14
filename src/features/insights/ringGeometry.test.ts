import { describe, expect, it } from 'vitest';
import { addDays } from '../../contracts';
import { analyzeCycles, calendarPhases, cycleSegments } from './analysis';
import { demoSnapshot } from './demo';
import { bandColor, datePositions, phaseColors } from './ringGeometry';

describe('cycle ring', () => {
  const today = '2026-12-31';
  const { entries } = demoSnapshot(today);
  const analysis = analyzeCycles(entries, false);
  it('covers the whole cycle exactly once and centres each colour on its phase', () => {
    const segments = cycleSegments(entries, analysis, today)!;
    expect(segments.map(s => s.days)).toEqual([4, 10, 1, 13]);
    expect(segments.map(s => s.offset)).toEqual([0, 4 / 28, 14 / 28, 15 / 28]);
    expect(segments.map(s => s.estimated)).toEqual([false, false, true, true]);
    expect(segments.reduce((total, s) => total + s.fraction, 0)).toBeCloseTo(1);
    segments.forEach((s, i) => {
      expect(bandColor(segments, s.offset + s.fraction / 2)).toBe(phaseColors[i]);
    });
  });
  it('estimates the end of ongoing bleeding only while supported by history', () => {
    const start = analysis.starts.at(-1)!;
    const early = entries.filter(e => e.date <= start);
    const segments = cycleSegments(early, analysis, start)!;
    expect(segments[1]).toMatchObject({ date: addDays(start, 4), estimated: true });
    expect(cycleSegments(early, analysis, addDays(start, 5))).toBeNull();
    expect(cycleSegments(entries, analyzeCycles(entries, true), today)).toBeNull();
    expect(cycleSegments(entries, analysis, addDays(analysis.prediction!.end, 1))).toBeNull();
  });
  it('matches the ring across month boundaries and stops after the next cycle', () => {
    const phases = calendarPhases(entries, today, false);
    const segments = cycleSegments(entries, analysis, today)!;
    for (const [phase, segment] of segments.entries()) {
      for (let i = 0; i < segment.days; i++) {
        expect(phases.get(addDays(segment.date, i))).toBe(phase);
        expect(phases.get(addDays(segment.date, 28 + i))).toBe(phase);
      }
    }
    expect(phases.size).toBe(56);
    expect(phases.has(addDays(analysis.prediction!.estimated, 28))).toBe(false);
  });
  it('hides calendar forecasts when paused, incomplete, expired or insufficient', () => {
    expect(calendarPhases(entries, today, true).size).toBe(0);
    expect(calendarPhases(entries.slice(27), today, false).size).toBe(0);
    expect(calendarPhases(entries.filter((_, i) => i !== 10), today, false).size).toBe(0);
    expect(calendarPhases(entries, addDays(analysis.prediction!.end, 1), false).size).toBe(0);
  });
  it('keeps neighbouring dates readable on narrow screens and long cycles', () => {
    for (const days of [22, 28, 35, 60]) {
      const start = analysis.starts.at(-1)!;
      const next = addDays(start, days);
      const data = { ...analysis, prediction: { estimated: next, start: next, end: next, cyclesUsed: 3 } };
      const segments = cycleSegments(entries, data, addDays(start, 8))!;
      expect(segments.map(s => s.days)).toEqual([4, days - 18, 1, 13]);
      const positions = datePositions(segments, 200, 280);
      expect(positions).toHaveLength(4);
      positions.forEach((p, i) => {
        expect(Math.abs(p.x)).toBeLessThanOrEqual(113);
        for (const q of positions.slice(0, i)) {
          expect(Math.abs(p.x - q.x) >= 55 || Math.abs(p.y - q.y) >= 23).toBe(true);
        }
      });
    }
  });
});

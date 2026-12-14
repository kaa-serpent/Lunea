import { describe, expect, it } from 'vitest';
import { analyzeCycles } from './analysis';
import { demoSnapshot } from './demo';

describe('données de démonstration', () => {
  it('présente des cycles complets et des lacunes de douleur sans modifier les données entre appels', () => {
    const sample = demoSnapshot('2026-12-13');
    const analysis = analyzeCycles(sample.entries);
    expect(analysis.cycles).toHaveLength(3);
    expect(analysis.prediction).not.toBeNull();
    expect(sample.entries.some(entry => entry.symptoms.pain === undefined)).toBe(true);
    expect(sample.entries.some(entry => entry.symptoms.pain === 0)).toBe(true);
    sample.entries[0].notes = 'modification locale';
    expect(demoSnapshot('2026-12-13').entries[0].notes).toBe('');
  });
});

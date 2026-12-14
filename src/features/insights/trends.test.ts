import { describe, expect, it } from 'vitest';
import { analyzeCycles, completedPeriods, phaseFrequency } from './analysis';
import { demoSnapshot } from './demo';

describe('Tendances du journal', () => {
  it('mesure les règles terminées sans ajouter le spotting ni le cycle en cours', () => {
    const { entries } = demoSnapshot('2026-12-13');
    const periods = completedPeriods(entries, analyzeCycles(entries).cycles);
    expect(periods.map(item => item.length)).toEqual([4, 5, 4]);
  });

  it('écarte les deux fragments quand le flux manque en cours de règles', () => {
    const { entries } = demoSnapshot('2026-12-13');
    entries[1].flow = undefined;
    entries.reverse();
    expect(completedPeriods(entries, analyzeCycles(entries).cycles).map(item => item.length)).toEqual([5, 4]);
  });

  it('distingue absence, présence et saisie manquante aux limites des phases', () => {
    const { entries } = demoSnapshot('2026-12-13');
    entries.forEach(entry => { entry.symptoms = {}; });
    for (const i of [0, 3, 4, 12, 13, 14, 26, 84]) entries[i].symptoms.fatigue = i % 2;
    const periods = completedPeriods(entries, analyzeCycles(entries).cycles);
    expect(phaseFrequency(entries, periods, 'fatigue')).toEqual({
      cycles: 1, counts: [
        { recorded: 2, present: 1 }, { recorded: 2, present: 0 },
        { recorded: 1, present: 1 }, { recorded: 2, present: 0 },
      ],
    });
    expect(phaseFrequency(entries, periods, 'pain').cycles).toBe(0);
  });

  it('ignore les cycles trop courts pour distinguer les quatre phases', () => {
    const { entries } = demoSnapshot('2026-12-13');
    entries[17].flow = 'light';
    const periods = completedPeriods(entries, analyzeCycles(entries.slice(0, 18)).cycles);
    expect(phaseFrequency(entries, periods, 'pain').cycles).toBe(0);
  });
});

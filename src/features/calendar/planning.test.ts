import { describe, expect, it } from 'vitest';
import { addDays, daysBetween } from '../../contracts';
import { demoSnapshot } from '../insights/demo';
import { annualPlan, checkEvent } from './planning';

const today = '2026-12-13';
const sample = () => demoSnapshot(today).entries;

describe('Planification sur douze mois', () => {
  it('conserve la première estimation, ajoute la durée observée puis élargit la marge', () => {
    const plan = annualPlan(sample(), today, false);
    expect(plan.lengths).toEqual([27, 30, 27]);
    expect(plan.limit).toBe('2027-12-12');
    expect(plan.windows[0]).toEqual({ start: '2026-12-23', end: '2026-12-31' });
    expect(plan.windows.length).toBeGreaterThan(12);
    const { start, end } = plan.windows[5];
    expect(daysBetween(start, end)).toBeGreaterThan(8);
    expect(plan.windows.every(item => item.start >= today && item.end <= plan.limit)).toBe(true);
  });

  it('montre uniquement le prochain début même sans saisies entre les règles et aujourd’hui', () => {
    const entries = sample().slice(0, 4);
    const start = entries[0].date;
    const date = addDays(start, 12);
    const plan = annualPlan([...entries, { ...entries[0], date: addDays(date, 1) }], date, false);
    expect(plan.earlyEstimate?.estimated).toBe(addDays(start, 28));
    expect(plan.windows).toEqual([]);
    expect(checkEvent(plan, date, date)).toBeNull();
    expect(annualPlan(entries, date, true).earlyEstimate).toBeUndefined();
    expect(annualPlan(entries, addDays(start, 35), false).earlyEstimate).toBeDefined();
    expect(annualPlan(entries, addDays(start, 36), false).reason).toBe('expired');
    expect(annualPlan(entries, addDays(start, 36), false).earlyEstimate).toBeUndefined();
  });

  it('gère les anniversaires bissextiles', () => {
    expect(annualPlan([], '2028-02-29', false).limit).toBe('2029-02-28');
    expect(annualPlan([], '2027-03-01', false).limit).toBe('2028-02-29');
  });

  it('distingue une période sans chevauchement, une date incluse et une demande invalide', () => {
    const plan = annualPlan(sample(), today, false);
    expect(checkEvent(plan, today, '2026-12-22')).toEqual([]);
    expect(checkEvent(plan, '2026-12-31', '2026-12-31')).toEqual([plan.windows[0]]);
    expect(checkEvent(plan, today, '2026-12-23')).toEqual([plan.windows[0]]);
    expect(checkEvent(plan, '2026-12-31', today)).toBeNull();
    expect(checkEvent(plan, today, '2027-02-29')).toBeNull();
    expect(checkEvent(plan, today, addDays(plan.limit, 1))).toBeNull();
  });

  it('ne donne aucun résultat en pause, sans historique, avec lacunes ou après expiration', () => {
    const entries = sample();
    const paused = annualPlan(entries, today, true);
    expect(paused.windows).toEqual([]);
    expect(checkEvent(paused, today, today)).toBeNull();
    expect(annualPlan(entries.slice(-50), today, false).reason).toBe('insufficient');
    expect(annualPlan(entries, addDays(today, 15), false).reason).toBe('expired');
    entries[5].flow = undefined;
    expect(annualPlan(entries, today, false).reason).toBe('incomplete');
    expect(annualPlan(sample().slice(0, -2), today, false).reason).toBe('incomplete');
  });

  it('inclut les règles en cours et ignore les saisies futures', () => {
    const entries = sample();
    const date = entries[84].date;
    const plan = annualPlan(entries, date, false);
    expect(plan.windows[0]).toEqual({ start: date, end: addDays(date, 4) });
    expect(plan).toEqual(annualPlan(entries.slice(0, 85), date, false));
  });

  it('respecte une absence de flux consignée le premier jour estimé', () => {
    const entries = sample();
    const last = entries.at(-1)!;
    for (let i = 1; i <= 10; i++) entries.push({ ...last, date: addDays(today, i) });
    const date = '2026-12-23';
    const plan = annualPlan(entries, date, false);
    expect(checkEvent(plan, date, date)).toEqual([]);
    expect(plan.windows[0].start).toBe('2026-12-24');
  });
});

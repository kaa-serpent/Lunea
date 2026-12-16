import { describe, expect, it } from 'vitest';
import { addDays, type Flow, type JournalEntry } from '../../contracts';
import { analyzeCycles } from './analysis';
import { detectAnomalies } from './anomalies';

/** Journal fictif : chaque cycle commence par `period` jours de flux, tous les jours sont renseignés. */
function journal(lengths: number[], period = 4, flow: Flow = 'medium', start = '2025-01-01') {
  const entries: JournalEntry[] = [];
  let cursor = start;
  for (const length of [...lengths, 1]) {
    for (let i = 0; i < length; i++) entries.push({
      id: cursor + i, date: addDays(cursor, i), flow: i < period ? flow : 'none', symptoms: {}, customValues: {}, notes: '', createdAt: '', updatedAt: '',
    });
    cursor = addDays(cursor, length);
  }
  return entries;
}
const run = (entries: JournalEntry[], today: string, options = {}) =>
  detectAnomalies(entries, analyzeCycles(entries), today, options).map(item => item.id);

describe('observations atypiques', () => {
  it('ne signale rien pour des cycles réguliers', () => {
    const entries = journal([28, 29, 28, 27, 28]);
    expect(run(entries, entries.at(-1)!.date)).toEqual([]);
  });

  it('signale cycles courts, longs et durées très variables avec des repères descriptifs', () => {
    const short = journal([19, 20, 28, 28]);
    expect(run(short, short.at(-1)!.date)).toContain('shortCycle');
    const long = journal([40, 28, 28]);
    expect(run(long, long.at(-1)!.date)).toContain('longCycle');
    const variable = journal([24, 36, 25, 35]);
    expect(run(variable, variable.at(-1)!.date)).toContain('irregular');
    const twoCycles = journal([24, 36]);
    expect(run(twoCycles, twoCycles.at(-1)!.date)).not.toContain('irregular');
  });

  it('ignore les cycles dont des jours de flux sont manquants', () => {
    const entries = journal([19, 28, 28, 28]).filter(entry => entry.date !== '2025-01-10');
    expect(run(entries, entries.at(-1)!.date)).not.toContain('shortCycle');
  });

  it('signale règles longues et flux abondant seulement s’ils se répètent', () => {
    const long = journal([30, 30, 30, 30], 8);
    expect(run(long, long.at(-1)!.date)).toContain('longPeriod');
    const heavy = journal([30, 30, 30, 30], 5, 'heavy');
    expect(run(heavy, heavy.at(-1)!.date)).toContain('heavyFlow');
    const once = journal([30, 30, 30, 30], 4);
    once.slice(30, 34).forEach(entry => { entry.flow = 'heavy'; });
    expect(run(once, once.at(-1)!.date)).not.toContain('heavyFlow');
  });

  it('signale l’absence de règles seulement si le journal est récent', () => {
    const entries = journal([28, 28, 28]);
    const last = analyzeCycles(entries).starts.at(-1)!;
    const kept = entries.filter(entry => entry.date <= addDays(last, 3));
    expect(run(kept, addDays(last, 70))).not.toContain('lateStart');
    kept.push({ ...kept[0], id: 'recent', date: addDays(last, 66), flow: 'none' });
    expect(run(kept, addDays(last, 70))).toContain('lateStart');
    expect(run(kept, addDays(last, 70), { paused: true })).not.toContain('lateStart');
    expect(run(kept, addDays(last, 40))).not.toContain('lateStart');
  });

  it('ne compte pas le spotting collé aux règles ni les dates futures, et respecte le mode sans règles', () => {
    const entries = journal([28, 28, 28]);
    const today = entries.at(-1)!.date;
    for (const date of [addDays(today, -17), addDays(today, -12), addDays(today, -8)]) {
      const entry = entries.find(item => item.date === date)!;
      entry.spotting = true; entry.flow = 'none';
    }
    const ids = run(entries, today);
    expect(ids).toContain('spotting');
    expect(run(entries, today, { periodFree: true })).toEqual([]);
    const near = journal([28, 28, 28]);
    near.filter(entry => entry.flow === 'none').slice(0, 4).forEach(entry => { entry.spotting = true; });
    expect(run(near, near.at(-1)!.date)).not.toContain('spotting');
  });

  it('signale une douleur forte récurrente, jamais un zéro ou une absence de saisie', () => {
    const entries = journal([28, 28, 28, 28]);
    const starts = analyzeCycles(entries).starts;
    entries.find(entry => entry.date === starts[1])!.symptoms.pain = 3;
    expect(run(entries, entries.at(-1)!.date)).not.toContain('strongPain');
    entries.find(entry => entry.date === addDays(starts[2], 1))!.symptoms.pain = 3;
    expect(run(entries, entries.at(-1)!.date)).toContain('strongPain');
  });
});

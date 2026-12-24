import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backOrder, createBackStack } from './backStack';

/** Like a browser: moves are asynchronous and announced by an event, additions are not. */
function browser(start = 0) {
  const entries: unknown[] = [null, ...Array.from({ length: start }, (_, i) => ({ lunea: i + 1 }))];
  let index = start, left = false, listener = () => {};
  const move = (delta: number) => { if (index + delta < 0) left = true; else { index = Math.min(index + delta, entries.length - 1); listener(); } };
  const history = {
    get state() { return entries[index]; },
    pushState(state: unknown) { index += 1; entries.splice(index, Infinity, state); },
    replaceState(state: unknown) { entries[index] = state; },
    go(delta = 0) { setTimeout(() => move(delta), 5); },
  };
  const stack = createBackStack({ history, onPop: next => { listener = next; }, flush: action => action() });
  return { stack, history, back: (delta = -1) => { move(delta); vi.runAllTimers(); }, size: () => entries.length, index: () => index, hasLeft: () => left };
}
const settle = () => vi.runAllTimers();

describe('retour en arrière', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('défait les étapes de la plus haute à la plus basse, puis laisse quitter', () => {
    const { stack, back, hasLeft, index } = browser(), seen: string[] = [];
    const add = (order: keyof typeof backOrder) => { const remove = stack.add({ order: backOrder[order], back: () => { seen.push(order); remove(); } }); };
    add('tool'); add('tab'); settle(); add('dialog'); settle();
    expect(index()).toBe(3);
    back(); back(); back();
    expect(seen).toEqual(['dialog', 'tool', 'tab']);
    expect(hasLeft()).toBe(false);
    back();
    expect(hasLeft()).toBe(true);
  });
  it('retire l’entrée quand l’écran est fermé autrement, sans rien défaire d’autre', () => {
    const { stack, index, size } = browser(), tab = vi.fn();
    stack.add({ order: backOrder.tab, back: tab }); settle();
    for (let i = 0; i < 5; i++) { const remove = stack.add({ order: backOrder.dialog, back: vi.fn() }); settle(); remove(); settle(); }
    expect([index(), size()]).toEqual([1, 3]); // The entry after the current one is only reachable by going forward.
    expect(tab).not.toHaveBeenCalled();
  });
  it('n’ajoute rien quand une étape en remplace une autre aussitôt', () => {
    const { stack, history, index } = browser(), push = vi.spyOn(history, 'pushState');
    const remove = stack.add({ order: backOrder.dialog, back: vi.fn() }); settle();
    remove(); stack.add({ order: backOrder.tab, back: vi.fn() }); settle();
    expect(index()).toBe(1);
    expect(push).toHaveBeenCalledTimes(1);
  });
  it('rétablit l’entrée d’une étape qui refuse de se fermer', () => {
    const { stack, back, index } = browser(), refuse = vi.fn();
    stack.add({ order: backOrder.draft, back: refuse }); settle();
    back(); back();
    expect(refuse).toHaveBeenCalledTimes(2);
    expect(index()).toBe(1);
  });
  it('annule un retour en avant et repart de la racine après un rechargement', () => {
    const { stack, back, index } = browser(2);
    settle();
    expect(index()).toBe(0);
    const step = vi.fn();
    stack.add({ order: backOrder.tab, back: step }); settle();
    back(1);
    expect(index()).toBe(1);
    expect(step).not.toHaveBeenCalled();
  });
  it('défait plusieurs étapes d’un seul saut', () => {
    const { stack, back, index } = browser(), seen: number[] = [];
    for (const order of [1, 2]) { const remove = stack.add({ order, back: () => { seen.push(order); remove(); } }); }
    settle(); back(-2);
    expect(seen).toEqual([2, 1]);
    expect(index()).toBe(0);
  });
});

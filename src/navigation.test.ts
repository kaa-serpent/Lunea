import { expect, it } from 'vitest';
import { backTarget } from './navigation';

it('ramène un outil à « Mon espace », un onglet au journal, puis laisse quitter', () => {
  for (const tool of ['backup', 'report', 'settings'] as const) expect(backTarget(tool)).toBe('more');
  for (const tab of ['calendar', 'insights', 'contraception', 'more'] as const) expect(backTarget(tab)).toBe('journal');
  expect(backTarget('journal')).toBeNull();
});

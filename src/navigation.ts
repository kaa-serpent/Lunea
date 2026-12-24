export type Tab = 'journal' | 'calendar' | 'insights' | 'contraception' | 'more' | 'backup' | 'report' | 'settings';
export const isTool = (tab: Tab) => tab === 'backup' || tab === 'report' || tab === 'settings';

/** Where going back leads. Null at the root, where it leaves the app. */
export function backTarget(tab: Tab): Tab | null {
  if (isTool(tab)) return 'more';
  return tab === 'journal' ? null : 'journal';
}

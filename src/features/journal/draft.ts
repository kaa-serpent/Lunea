import type { JournalEntry } from '../../contracts';

type Draft = Partial<JournalEntry>;
/** Every save sets a new date of change: the identifier and that date name one version of a day. */
export const sameVersion = (a: Draft | undefined, b: Draft | undefined) => a?.id === b?.id && a?.updatedAt === b?.updatedAt;

const filled = (values: object = {}) => JSON.stringify(Object.entries(values).filter(([, value]) => value !== undefined && value !== '')
  .map(([key, value]) => [key, String(value).replace(',', '.')]).sort(([a], [b]) => a < b ? -1 : 1));
/** Names what differs, to help choose between the draft and the version saved elsewhere. */
export function differences(draft: Draft, stored: Draft = {}): string[] {
  return [
    draft.flow !== stored.flow && 'flux', draft.spotting !== stored.spotting && 'spotting',
    filled(draft.symptoms) !== filled(stored.symptoms) && 'ressenti',
    filled(draft.customValues) !== filled(stored.customValues) && 'santé et observations',
    (draft.notes ?? '') !== (stored.notes ?? '') && 'notes',
  ].filter(name => name !== false);
}

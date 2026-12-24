import { expect, it } from 'vitest';
import type { JournalEntry } from '../../contracts';
import { differences, sameVersion } from './draft';

const entry: JournalEntry = { id: 'a', date: '2026-01-05', flow: 'light', symptoms: { pain: 0 }, notes: 'fictif', customValues: { 'lunea.sleep': 7.5 }, createdAt: '2026-01-05T08:00:00.000Z', updatedAt: '2026-01-05T08:00:00.000Z' };

it('reconnaît une même version, une modification, une suppression et un remplacement', () => {
  expect(sameVersion(undefined, undefined)).toBe(true);
  expect(sameVersion(entry, { ...entry })).toBe(true);
  expect(sameVersion(entry, { ...entry, updatedAt: '2026-01-05T09:00:00.000Z' })).toBe(false);
  expect(sameVersion(entry, undefined)).toBe(false);
  expect(sameVersion(entry, { ...entry, id: 'b' })).toBe(false);
});
it('nomme seulement ce qui diffère', () => {
  expect(differences(entry, entry)).toEqual([]);
  expect(differences({ ...entry, customValues: { 'lunea.sleep': '7,5' } }, entry)).toEqual([]);
  expect(differences({}, undefined)).toEqual([]);
  // An explicit absence is not the same as no answer.
  expect(differences({ ...entry, symptoms: {} }, entry)).toEqual(['ressenti']);
  expect(differences({ notes: 'autre' }, entry)).toEqual(['flux', 'ressenti', 'santé et observations', 'notes']);
});

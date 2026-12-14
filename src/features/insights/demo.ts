import { addDays, DEFAULT_SETTINGS, type JournalEntry, type RepositorySnapshot } from '../../contracts';

// Démonstration éphémère : aucun accès au dépôt ni écriture de données.
export function demoSnapshot(today: string): RepositorySnapshot {
  // Trois cycles de durées différentes, puis un cycle en cours.
  const lengths = [27, 30, 27, 17];
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let i = 0;
  const entries: JournalEntry[] = lengths.flatMap(length => Array.from({ length }, (_, day) => {
    const date = addDays(today, ++i - total);
    return { id: `demo-${date}`, date, flow: day < (length === 30 ? 5 : 4) ? (day === 1 ? 'medium' : 'light') : 'none',
      spotting: day === 19, symptoms: i % 5 === 0 ? {} : { fatigue: day > 22 ? 2 : 0, mood: day > 24 ? 1 : 0, headache: day === 2 ? 2 : 0, bloating: day < 3 ? 1 : 0, pain: day < 4 ? (day === 1 ? 3 : 2) : day % 8 === 0 ? 1 : 0 },
      notes: '', customValues: {}, createdAt: '', updatedAt: '' };
  }));
  return { schemaVersion: 1, revision: 0, entries, customFields: [], settings: { ...DEFAULT_SETTINGS } };
}

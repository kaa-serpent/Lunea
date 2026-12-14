import { expect, it } from 'vitest';
import type { JournalEntry } from '../../contracts';
import { monthlyReview, previousMonth } from './monthly';
import { monthlyHtml } from './reportHtml';

it('compare deux mois civils, y compris le 29 février, sans exporter les notes', () => {
  expect(previousMonth('2025-01-03')).toBe('2024-12');
  const entries = ['2024-01-20', '2024-02-01', '2024-02-29', '2024-03-01'].map((date, i): JournalEntry => ({
    id: date, date, notes: 'secret', customValues: { field: 'privé' }, symptoms: i ? { pain: i === 1 ? 0 : 3 } : {},
    createdAt: '', updatedAt: '',
  }));
  const review = monthlyReview(entries, '2024-02', true, false);
  expect(review.headings).toEqual(['02/2024', '01/2024']);
  expect(review.rows).toContainEqual(['Douleur', '1/2', '—']);
  expect(monthlyHtml(review)).not.toMatch(/secret|privé/);
  expect(monthlyHtml(monthlyReview(entries, '2024-02', false, true))).not.toMatch(/Douleur|Flux|Cycles/);
});

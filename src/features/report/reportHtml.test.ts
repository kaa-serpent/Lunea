import { describe, expect, it } from 'vitest';
import { reportHtml } from './reportHtml';
import type { JournalEntry } from '../../contracts';
const sample: JournalEntry = { id: '1', date: '2025-01-01', flow: 'light', symptoms: { pain: 0 }, notes: '<secret>', customValues: {}, createdAt: '', updatedAt: '' };
describe('reportHtml', () => {
  it('filters dates, escapes notes and follows selected sections', () => {
    expect(reportHtml([sample], '2025-01-02', '2025-02-01', true, true)).not.toContain('secret');
    expect(reportHtml([sample], '2025-01-01', '2025-02-01', true, true)).toContain('&lt;secret&gt;');
    expect(reportHtml([sample], '2025-01-01', '2025-02-01', false, false)).not.toContain('secret');
  });
});

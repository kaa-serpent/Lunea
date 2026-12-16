import { describe, expect, it } from 'vitest';
import { topics } from './topics';

describe('bibliothèque', () => {
  it('garde des fiches complètes, uniques et avec une source https', () => {
    expect(new Set(topics.map(topic => topic.title)).size).toBe(topics.length);
    for (const topic of topics) {
      expect(topic.title.length).toBeGreaterThan(2);
      for (const field of [topic.overview, topic.journal, topic.advice, topic.source]) expect(field.trim().length).toBeGreaterThan(10);
      expect(topic.url).toMatch(/^https:\/\//);
    }
  });
  it('demande conseil à un professionnel dans chaque fiche, sans promettre de diagnostic', () => {
    for (const topic of topics) {
      expect(topic.advice).toMatch(/professionnel|médecin|consult|conseil|urgence|avis|parlez|aide/i);
      expect(topic.overview + topic.journal + topic.advice).not.toMatch(/vous avez (une|un) |diagnostic (est|confirm)/i);
    }
  });
});

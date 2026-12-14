import { describe, it, expect } from 'vitest';
import { demoSnapshot } from '../insights/demo';
import { widgetState } from './model';

const now = new Date(2026, 2, 29, 0, 30);
function optedIn() {
  const snapshot = demoSnapshot('2026-03-29');
  snapshot.settings.widgetEnabled = true;
  return snapshot;
}

describe('Widget privé', () => {
  it('ne transmet que le jour et la durée avec expiration à minuit local', () => {
    expect(widgetState(optedIn(), now)).toEqual({ day: 17, total: 28, expiry: new Date(2026, 2, 30).getTime() });
  });
  it('refuse sans activation explicite', () => {
    expect(widgetState(demoSnapshot('2026-03-29'), now)).toBeNull();
  });
  it.each(['discreet', 'periodFree', 'lockEnabled'] as const)('efface en mode %s', key => {
    const snapshot = optedIn();
    snapshot.settings[key] = true;
    expect(widgetState(snapshot, now)).toBeNull();
  });
  it('supprime la progression en pause et toute donnée après effacement', () => {
    const snapshot = optedIn();
    snapshot.settings.predictionsPaused = true;
    expect(widgetState(snapshot, now)?.total).toBe(0);
    snapshot.entries = [];
    expect(widgetState(snapshot, now)).toBeNull();
  });
  it('écarte les dates futures et les cycles trop anciens', () => {
    expect(widgetState(optedIn(), new Date(2025, 0, 1))).toBeNull();
    expect(widgetState(optedIn(), new Date(2027, 0, 1))).toBeNull();
  });
});

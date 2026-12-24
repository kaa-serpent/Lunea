import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backupReminderDue, forgetBackupDates, lastBackupDate, recordBackup, snoozeBackupReminder } from './history';

const days = (...dates: string[]) => dates.map(date => ({ updatedAt: `${date}T12:00:00.000Z` }));
const three = days('2026-01-01', '2026-01-02', '2026-01-03');

describe('date et rappel de sauvegarde', () => {
  let stored: Map<string, string>;
  beforeEach(() => {
    stored = new Map();
    vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v), removeItem: (k: string) => stored.delete(k) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('rappelle dès la troisième journée sans sauvegarde', () => {
    expect(backupReminderDue(three.slice(0, 2), '2026-01-03')).toBe(false);
    expect(backupReminderDue(three, '2026-01-03')).toBe(true);
  });
  it('rappelle après 30 jours, seulement si le journal a changé', () => {
    recordBackup('2026-01-03');
    expect(backupReminderDue([...three, ...days('2026-01-20')], '2026-02-01')).toBe(false);
    expect(backupReminderDue([...three, ...days('2026-01-20')], '2026-02-02')).toBe(true);
    expect(backupReminderDue(three, '2026-02-02')).toBe(false);
  });
  it('se tait sept jours après un report', () => {
    snoozeBackupReminder('2026-01-03');
    expect(backupReminderDue(three, '2026-01-09')).toBe(false);
    expect(backupReminderDue(three, '2026-01-10')).toBe(true);
  });
  it('ne garde que des dates, ignore les valeurs impossibles et s’efface', () => {
    recordBackup('2026-01-03'); snoozeBackupReminder('2026-01-03');
    expect([...stored.values()]).toEqual(['2026-01-03', '2026-01-03']);
    expect(lastBackupDate('2026-01-02')).toBeNull();
    forgetBackupDates();
    expect(stored.size).toBe(0);
    stored.set('lunea.sauvegarde.date', 'n’importe quoi');
    expect(lastBackupDate('2026-01-03')).toBeNull();
  });
  it('fonctionne sans stockage local', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('bloqué'); }, setItem() { throw new Error('bloqué'); }, removeItem() { throw new Error('bloqué'); } });
    recordBackup('2026-01-03'); snoozeBackupReminder('2026-01-03'); forgetBackupDates();
    expect(lastBackupDate('2026-01-03')).toBeNull();
    expect(backupReminderDue(three, '2026-01-03')).toBe(true);
  });
});

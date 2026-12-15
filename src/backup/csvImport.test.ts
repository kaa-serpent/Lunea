import { describe, expect, it } from 'vitest';
import { CsvImportError, importCsv, parseCsv } from './csvImport';
import { mergeImport } from '../storage/merge';
import { DEFAULT_SETTINGS } from '../contracts';

const now = new Date('2026-12-15T10:00:00Z');
let n = 0;
const opts = { now, makeId: () => `id-${n++}` };
const dripHeader = 'date,temperature.value,temperature.exclude,temperature.time,temperature.note,bleeding.value,bleeding.exclude,mucus.feeling,mucus.texture,mucus.value,mucus.exclude,cervix.opening,cervix.firmness,cervix.position,cervix.exclude,note.value,desire.value,sex.solo,sex.partner,sex.condom,sex.pill,sex.iud,sex.patch,sex.ring,sex.implant,sex.diaphragm,sex.none,sex.other,sex.note,pain.cramps,pain.ovulationPain,pain.headache,pain.backache,pain.nausea,pain.tenderBreasts,pain.migraine,pain.other,pain.note,mood.happy,mood.sad,mood.stressed,mood.balanced,mood.fine,mood.anxious,mood.energetic,mood.fatigue,mood.angry,mood.other,mood.note';
const dripRow = (o: Record<string, string>) => dripHeader.split(',').map(c => o[c] ?? '').join(',');

describe('analyse CSV', () => {
  it('gère guillemets, retours à la ligne, BOM et séparateur point-virgule', () => {
    expect(parseCsv('﻿date;notes\r\n2026-01-01;"a ""b""\nc"\r\n')).toEqual([['date', 'notes'], ['2026-01-01', 'a "b"\nc']]);
  });
  it('refuse un guillemet non fermé', () => { expect(() => parseCsv('a,b\n"x,y')).toThrow(CsvImportError); });
});

describe('import Drip', () => {
  it('convertit flux, spotting, température, glaire, douleurs et exclusions', () => {
    const csv = [dripHeader,
      dripRow({ date: '2026-03-01', 'bleeding.value': '2', 'temperature.value': '36.55', 'mucus.texture': '2', 'pain.cramps': 'true', 'pain.tenderBreasts': 'true', 'mood.fatigue': 'true', 'mood.sad': 'true', 'note.value': 'fatiguée' }),
      dripRow({ date: '2026-03-02', 'bleeding.value': '0' }),
      dripRow({ date: '2026-03-03', 'bleeding.value': '3', 'bleeding.exclude': 'true' }),
      dripRow({ date: '2026-03-04' }),
      dripRow({ date: '2027-01-01', 'note.value': 'futur' })].join('\n');
    const { snapshot, report } = importCsv(csv, opts);
    expect(report.format).toBe('drip');
    expect(report.imported).toBe(2);
    expect(report.skipped).toMatchObject({ empty: 2, future: 1 });
    const [a, b] = snapshot.entries;
    expect(a).toMatchObject({ date: '2026-03-01', flow: 'medium', symptoms: { pain: 1, fatigue: 1 }, customValues: { 'lunea.temperature': 36.55, 'lunea.mucus': 'Filante' } });
    expect(a.notes).toBe('fatiguée\nDouleurs : crampes, seins sensibles\nHumeur : triste');
    expect(b).toMatchObject({ spotting: true });
    expect(b.flow).toBeUndefined();
    expect(snapshot.customFields.map(f => f.id).sort()).toEqual(['lunea.mucus', 'lunea.temperature']);
    expect(snapshot.settings).toEqual(DEFAULT_SETTINGS);
  });
  it('ignore une colonne inconnue sans échouer et signale les doublons', () => {
    const { report } = importCsv('date,bleeding.value\n2026-03-01,1\n2026-03-01,2\n', opts);
    expect(report.skipped.duplicate).toBe(1);
  });
});

describe('import CSV générique', () => {
  it('reconnaît des colonnes françaises et le format jour/mois', () => {
    const { snapshot, report } = importCsv('Date;Flux;Douleur;Fatigue;Température;Notes\n03/03/2026;Abondant;Fort;oui;36,4;bonne nuit\n04/03/2026;léger;0;;;\n', opts);
    expect(report.format).toBe('generic');
    expect(snapshot.entries[0]).toMatchObject({ date: '2026-03-03', flow: 'heavy', symptoms: { pain: 3, fatigue: 1 }, notes: 'bonne nuit', customValues: { 'lunea.temperature': 36.4 } });
    expect(snapshot.entries[1]).toMatchObject({ date: '2026-03-04', flow: 'light', symptoms: { pain: 0 } });
    expect(report.warnings.some(w => w.includes('jour/mois'))).toBe(true);
  });
  it('détecte le format mois/jour quand un jour dépasse 12', () => {
    const { snapshot } = importCsv('date,flow\n03/25/2026,medium\n', opts);
    expect(snapshot.entries[0].date).toBe('2026-03-25');
  });
  it('signale les valeurs non reconnues et rejette les fichiers inexploitables', () => {
    expect(importCsv('date,flow\n2026-03-01,bizarre\n2026-03-02,light\n', opts).report.warnings.join()).toContain('non reconnue');
    expect(() => importCsv('foo,bar\n1,2\n', opts)).toThrow(CsvImportError);
    expect(() => importCsv('date,foo\n2026-01-01,2\n', opts)).toThrow(CsvImportError);
    expect(() => importCsv('date,flow\n', opts)).toThrow(CsvImportError);
    expect(() => importCsv('date,flow\n31/02/2026,light\n', opts)).toThrow(CsvImportError);
  });
});

describe('fusion avec le journal existant', () => {
  it('conserve les valeurs locales et ne touche pas aux réglages', () => {
    const { snapshot } = importCsv('date,flow\n2026-03-01,light\n2026-03-02,heavy\n', opts);
    const local = { schemaVersion: 1 as const, revision: 3, customFields: [], settings: { ...DEFAULT_SETTINGS, lockEnabled: true, reminderEnabled: true },
      entries: [{ id: 'x', date: '2026-03-01', flow: 'heavy' as const, symptoms: {}, notes: '', customValues: {}, createdAt: '2026-03-01T00:00:00.000Z', updatedAt: '2026-03-01T00:00:00.000Z' }] };
    const { preview, merged } = mergeImport(local, snapshot);
    expect(preview).toMatchObject({ added: 1, duplicates: 0 });
    expect(preview.conflicts).toHaveLength(1);
    expect(merged.entries.find(e => e.date === '2026-03-01')?.flow).toBe('heavy');
    expect(merged.settings).toEqual(local.settings);
  });
});

describe('import Natural Cycles', () => {
  const csv = ['Date,Temperature,Menstruation,Menstruation Quantity,Data Flag,Autre',
    '2026-03-01,36.5,MENSTRUATION,HEAVY,"PAIN_CRAMPS, PAIN_NAUSEOUS",x',
    '2026-03-02,97.7,SPOTTING,,,',
    '2026-03-03,36.9,MENSTRUATION,,DEVIATION,',
    '2026-03-04,36.4,,,PAIN_HEADACHE,'].join('\n');
  it('convertit températures (°F), règles, spotting, déviations et flags', () => {
    const { snapshot, report } = importCsv(csv, opts);
    expect(report.format).toBe('naturalcycles');
    expect(report.ignoredColumns).toEqual(['Autre']);
    const [a, b, c, d] = snapshot.entries;
    expect(a).toMatchObject({ flow: 'heavy', symptoms: { pain: 1 }, customValues: { 'lunea.temperature': 36.5 }, notes: 'Douleurs : nausées' });
    expect(b).toMatchObject({ spotting: true, customValues: { 'lunea.temperature': 36.5 } });
    expect(c).toMatchObject({ flow: 'medium', customValues: {} });
    expect(d).toMatchObject({ symptoms: { headache: 1 } });
    expect(report.warnings.join(' ')).toContain('flux moyen');
  });
});

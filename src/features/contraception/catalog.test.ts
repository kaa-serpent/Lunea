import { describe, expect, it } from 'vitest';
import { discouraged, featured, irreversible, findMethods, methods, partnerFilter, research } from './catalog';

describe('contraception masculine', () => {
  it('signale les méthodes portées par le partenaire', () => {
    expect(methods.filter(m => m.partner).map(m => m.name)).toEqual(['Préservatif externe', 'Retrait', 'Vasectomie']);
  });

  it('met en avant les méthodes réversibles, pas la vasectomie', () => {
    const all = findMethods('', 'Toutes');
    expect(all).toHaveLength(methods.length);
    expect(all[0].name).toBe('Préservatif externe');
    expect(methods.filter(featured).map(m => m.name)).toEqual(['Préservatif externe']);
    expect(all.findIndex(m => m.name === 'Vasectomie')).toBeGreaterThan(all.length - 3);
  });

  it('déconseille le retrait sans le mettre en avant', () => {
    const retrait = methods.find(m => m.name === 'Retrait')!;
    expect(discouraged(retrait)).toBe(true);
    expect(featured(retrait)).toBe(false);
    expect(retrait.detail).toMatch(/^Déconseillé/);
  });

  it('signale les méthodes sans retour en arrière', () => {
    expect(methods.filter(irreversible).map(m => m.name)).toEqual(['Vasectomie', 'Stérilisation tubaire']);
  });

  it('présente les pistes à l’étude avec une source', () => {
    expect(research.length).toBeGreaterThanOrEqual(4);
    for (const r of research) {
      expect(r.url).toMatch(/^https:\/\//);
      expect([r.how, r.effects, r.status].every(Boolean)).toBe(true);
    }
  });

  it('filtre et combine avec la recherche', () => {
    expect(findMethods('', partnerFilter).map(m => m.name)).toEqual(['Préservatif externe', 'Retrait', 'Vasectomie']);
    expect(findMethods('vasectomie', partnerFilter).map(m => m.name)).toEqual(['Vasectomie']);
    expect(findMethods('', 'Protection IST')[0].name).toBe('Préservatif externe');
    expect(findMethods('', 'Hormonale').some(m => m.partner)).toBe(false);
  });
});

import type { CivilDate } from '../../contracts';

export const longDate = (date: CivilDate) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

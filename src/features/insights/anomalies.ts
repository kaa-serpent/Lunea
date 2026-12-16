import { addDays, daysBetween, type CivilDate, type JournalEntry } from '../../contracts';
import { completedPeriods, type CycleAnalysis } from './analysis';

export type AnomalyId = 'shortCycle' | 'longCycle' | 'irregular' | 'longPeriod' | 'heavyFlow' | 'lateStart' | 'spotting' | 'strongPain';
export interface Anomaly { id: AnomalyId; title: string; detail: string }

// Repères descriptifs (FIGO 2018 pour la durée et la régularité des cycles). Ils signalent
// qu’un sujet peut être abordé avec un professionnel de santé, sans poser de diagnostic.
export const thresholds = {
  shortCycle: 21, longCycle: 38, irregularSpread: 10, longPeriod: 7, heavyDays: 4,
  lateStartDays: 60, spottingDays: 3, recentCycles: 6,
} as const;

const hasFlow = (entry?: JournalEntry) => entry?.flow === 'light' || entry?.flow === 'medium' || entry?.flow === 'heavy';
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/**
 * Observations factuelles sur les cycles terminés. Un jour sans saisie n’est jamais un
 * jour sans saignement : seuls les cycles dont chaque jour de flux est renseigné comptent
 * pour les durées. Le mode « sans règles » masque tout ce qui concerne le flux.
 */
export function detectAnomalies(entries: JournalEntry[], analysis: CycleAnalysis, today: CivilDate,
  options: { periodFree?: boolean; paused?: boolean } = {}): Anomaly[] {
  if (options.periodFree) return [];
  const found: Anomaly[] = [];
  const byDate = new Map(entries.map(entry => [entry.date, entry]));
  const complete = analysis.cycles.filter(cycle => !cycle.missingFlowDays).slice(-thresholds.recentCycles);

  const short = complete.filter(cycle => cycle.length < thresholds.shortCycle);
  if (short.length) found.push({ id: 'shortCycle', title: 'Cycles courts',
    detail: `${plural(short.length, 'cycle', 'cycles')} de moins de ${thresholds.shortCycle} jours sur les ${complete.length} derniers cycles complets (le plus court : ${Math.min(...short.map(c => c.length))} jours).` });
  const long = complete.filter(cycle => cycle.length > thresholds.longCycle);
  if (long.length) found.push({ id: 'longCycle', title: 'Cycles longs',
    detail: `${plural(long.length, 'cycle', 'cycles')} de plus de ${thresholds.longCycle} jours sur les ${complete.length} derniers cycles complets (le plus long : ${Math.max(...long.map(c => c.length))} jours).` });
  if (complete.length >= 3) {
    const lengths = complete.map(cycle => cycle.length);
    const spread = Math.max(...lengths) - Math.min(...lengths);
    if (spread >= thresholds.irregularSpread) found.push({ id: 'irregular', title: 'Durées très variables',
      detail: `Vos ${complete.length} derniers cycles complets vont de ${Math.min(...lengths)} à ${Math.max(...lengths)} jours, soit ${spread} jours d’écart.` });
  }

  const periods = completedPeriods(entries, analysis.cycles).slice(-3);
  const longPeriods = periods.filter(period => period.length > thresholds.longPeriod);
  if (longPeriods.length) found.push({ id: 'longPeriod', title: 'Règles longues',
    detail: `${plural(longPeriods.length, 'période', 'périodes')} de règles de plus de ${thresholds.longPeriod} jours parmi vos ${periods.length} dernières périodes complètes.` });
  const heavy = periods.filter(period => {
    let days = 0;
    for (let i = 0; i < period.length; i++) if (byDate.get(addDays(period.start, i))?.flow === 'heavy') days++;
    return days >= thresholds.heavyDays;
  });
  if (periods.length >= 2 && heavy.length >= 2) found.push({ id: 'heavyFlow', title: 'Flux abondant',
    detail: `Au moins ${thresholds.heavyDays} jours de flux abondant sur ${heavy.length} de vos ${periods.length} dernières périodes complètes.` });

  const last = analysis.starts.at(-1);
  const recentlyLogged = entries.some(entry => entry.date <= today && daysBetween(entry.date, today) <= 14);
  if (last && !options.paused && recentlyLogged && daysBetween(last, today) >= thresholds.lateStartDays) {
    found.push({ id: 'lateStart', title: 'Règles absentes depuis longtemps',
      detail: `Aucun flux saisi depuis le ${last.split('-').reverse().join('/')}, soit ${daysBetween(last, today)} jours. Si vous n’avez pas noté vos règles récentes, ignorez ce message.` });
  }

  // Spotting isolé : à plus de deux jours de tout flux saisi, sur les 90 derniers jours.
  const spotting = entries.filter(entry => entry.spotting === true && entry.date <= today && daysBetween(entry.date, today) < 90 &&
    ![-2, -1, 0, 1, 2].some(offset => hasFlow(byDate.get(addDays(entry.date, offset)))));
  if (spotting.length >= thresholds.spottingDays) found.push({ id: 'spotting', title: 'Saignements entre les règles',
    detail: `${plural(spotting.length, 'jour', 'jours')} de spotting éloignés de vos règles sur les 90 derniers jours.` });

  const cyclesWithPain = analysis.cycles.slice(-3).filter(cycle => {
    for (let i = 0; i < cycle.length; i++) if (byDate.get(addDays(cycle.start, i))?.symptoms.pain === 3) return true;
    return false;
  });
  if (analysis.cycles.length >= 3 && cyclesWithPain.length >= 2) found.push({ id: 'strongPain', title: 'Douleurs fortes récurrentes',
    detail: `Une douleur notée « forte » dans ${cyclesWithPain.length} de vos 3 derniers cycles.` });
  return found;
}

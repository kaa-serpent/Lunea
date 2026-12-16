import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CustomField, JournalEntry, Symptom } from '../../contracts';
import { symptomLabels, useTheme } from '../../ui';
import { matchesMeasure, measureId, measures } from '../journal/health';
import { cycleDayFrequency, phaseStats, type completedPeriods } from './analysis';
import { phaseColors, phaseNames, phaseTints } from './ringGeometry';

type Periods = ReturnType<typeof completedPeriods>;
const mean = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

/** Moyenne par phase de l’inconfort émotionnel (0–3) et de l’énergie (0–3), jours renseignés seulement. */
export function MoodEnergyByPhase({ entries, periods, fields }: { entries: JournalEntry[]; periods: Periods; fields: CustomField[] }) {
  const { styles, phaseInks } = useTheme();
  const energyId = measureId('energy');
  const hasEnergy = fields.some(field => field.id === energyId && matchesMeasure(field));
  const series = React.useMemo(() => [
    { name: 'Inconfort émotionnel', read: (entry: JournalEntry) => entry.symptoms.mood, labels: ['Absent', 'Léger', 'Modéré', 'Fort'], high: 'plus élevé' },
    ...(hasEnergy ? [{ name: 'Énergie', read: (entry: JournalEntry) => {
      const value = entry.customValues[energyId];
      return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 3 ? value : undefined;
    }, labels: measures.energy.options, high: 'plus haute' }] : []),
  ].map(item => ({ ...item, ...phaseStats(entries, periods, item.read) })), [entries, periods, hasEnergy, energyId]);
  const shown = series.filter(item => item.cycles > 0);
  if (!shown.length) return <Text style={styles.muted}>Pour comparer votre humeur et votre énergie selon les phases, renseignez-les chaque jour ainsi que le flux sur un cycle terminé.</Text>;
  return <>{shown.map(item => <View key={item.name} style={{ gap: 8 }}>
    <Text style={styles.label}>{item.name} · niveau moyen par phase · {item.cycles} {item.cycles === 1 ? 'cycle' : 'cycles'}</Text>
    {item.counts.map(({ recorded, sum }, i) => {
      const average = recorded ? sum / recorded : null;
      return <View key={i} style={{ gap: 5 }} accessible accessibilityLabel={phaseNames[i] + (average === null ? ' : aucune saisie'
        : `: niveau moyen ${mean(average)} sur 3, ${recorded} jours renseignés`)}>
        <View style={local.line}>
          <Text style={[styles.label, { color: phaseInks[i] }]}>{phaseNames[i]}</Text>
          <Text style={styles.muted}>{average === null ? 'Aucune saisie' : `${mean(average)} / 3 · ${recorded} j`}</Text>
        </View>
        <View style={[local.track, { backgroundColor: phaseTints[i] }]}>
          <View style={{ width: `${average === null ? 0 : average / 3 * 100}%`, backgroundColor: phaseColors[i], borderRadius: 6, height: 12 }} />
        </View>
      </View>;
    })}
    <Text style={styles.muted}>Échelle de 0 ({item.labels[0].toLowerCase()}) à 3 ({item.labels[3].toLowerCase()}). Valeur moyenne sur les jours renseignés des cycles terminés avec flux complet.</Text>
  </View>)}</>;
}

const MIN_CYCLES = 2;

/** Grille des jours 1 à 35 du cycle, en lignes de sept jours : part des cycles où le symptôme est noté ce jour-là. */
export function CycleDayGrid({ entries, periods, symptom }: { entries: JournalEntry[]; periods: Periods; symptom: Symptom }) {
  const { colors, styles } = useTheme();
  const days = React.useMemo(() => cycleDayFrequency(entries, periods, symptom), [entries, periods, symptom]);
  const usable = days.filter(day => day.recorded >= MIN_CYCLES);
  if (!usable.length) return <Text style={styles.muted}>La grille par jour du cycle demande au moins deux cycles terminés avec ce symptôme renseigné aux mêmes jours.</Text>;
  const top = [...usable].filter(day => day.present).sort((a, b) => b.present / b.recorded - a.present / a.recorded || b.recorded - a.recorded).slice(0, 3);
  const summary = top.length
    ? `Jours où ${symptomLabels[symptom].toLowerCase()} revient le plus : ${top.map(day => `J${day.day} (${day.present}/${day.recorded})`).join(', ')}.`
    : `${symptomLabels[symptom]} n’est noté sur aucun jour comparable.`;
  return <View style={{ gap: 8 }}>
    <Text style={styles.label}>{symptomLabels[symptom]} selon le jour du cycle</Text>
    <Text accessibilityLiveRegion="polite" style={styles.text}>{summary}</Text>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: 4 }}>
      {Array.from({ length: 5 }, (_, week) => <View key={week} style={{ flexDirection: 'row', gap: 4 }}>
        {days.slice(week * 7, week * 7 + 7).map(({ day, recorded, present }) => {
          const ratio = recorded >= MIN_CYCLES ? present / recorded : null;
          return <View key={day} style={[local.cell, {
            backgroundColor: ratio === null ? 'transparent' : colors.accentSoft, borderColor: colors.line,
            borderWidth: ratio === null ? StyleSheet.hairlineWidth : 0 }]}>
            {ratio !== null && <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.accent, opacity: ratio, borderRadius: 8 }]} />}
            <Text maxFontSizeMultiplier={1.2} style={[local.day, { color: ratio !== null && ratio >= 0.5 ? colors.onAccent : colors.ink }]}>{day}</Text>
          </View>;
        })}
      </View>)}
    </View>
    <Text style={styles.muted}>Plus la case est foncée, plus le symptôme est noté ce jour-là d’un cycle à l’autre. Les cases vides manquent de saisies (deux cycles minimum). Le jour 1 est le premier jour de flux. Ces repères décrivent vos données, pas une prévision.</Text>
  </View>;
}

const local = StyleSheet.create({
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  track: { height: 12, borderRadius: 6, overflow: 'hidden' },
  cell: { flex: 1, aspectRatio: 1, minHeight: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  day: { fontSize: 12, fontWeight: '600' },
});

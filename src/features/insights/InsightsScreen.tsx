import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { addDays, localToday, type RepositorySnapshot, type Symptom } from '../../contracts';
import { Card, Choice, symptomLabels, useTheme, type Theme } from '../../ui';
import { analyzeCycles, completedPeriods } from './analysis';
import { detectAnomalies } from './anomalies';
import { CycleRing } from './CycleRing';
import { CycleBars, PhaseComparison, SymptomChart } from './Charts';
import { CycleDayGrid, MoodEnergyByPhase } from './PhaseInsights';
import { demoSnapshot } from './demo';
import { dailyAssociations, premenstrualPatterns, symptomTrend } from './personal';
import { FertilityChart } from '../journal/FertilityChart';
import { Library } from './DailyGuide';
import { MonthlyReview } from '../report/MonthlyReview';
import { matchesMeasure, measureId, measures } from '../journal/health';

export function InsightsScreen({ snapshot }: { snapshot: RepositorySnapshot }) {
  const theme = useTheme();
  const { styles } = theme;
  const local = React.useMemo(() => makeStyles(theme), [theme]);
  const [period, setPeriod] = useState<90 | 180 | 0>(0);
  const [symptom, setSymptom] = useState<Symptom>('pain');
  const [duration, setDuration] = useState<'cycles' | 'periods'>('cycles');
  const [demo, setDemo] = useState(false);
  const today = localToday();
  const active = React.useMemo(() => demo ? demoSnapshot(today) : snapshot, [demo, today, snapshot]);
  const currentEntries = React.useMemo(() => active.entries.filter(entry => entry.date <= today), [active, today]);
  const currentAnalysis = React.useMemo(() => analyzeCycles(currentEntries, active.settings.predictionsPaused), [currentEntries, active.settings.predictionsPaused]);
  const from = period ? addDays(today, 1 - period) : null;
  const entries = React.useMemo(() => from ? currentEntries.filter(entry => entry.date >= from) : currentEntries, [currentEntries, from]);
  // Filtering entries first would turn a period spanning the cutoff into a new cycle.
  const cycles = React.useMemo(() => from ? currentAnalysis.cycles.filter(cycle => cycle.start >= from) : currentAnalysis.cycles, [currentAnalysis, from]);
  const periods = React.useMemo(() => completedPeriods(currentEntries, cycles), [currentEntries, cycles]);
  const missing = cycles.reduce((sum, cycle) => sum + cycle.missingFlowDays, 0);
  const lengths = (duration === 'cycles' ? cycles : periods).map(item => item.length);
  const spotting = entries.filter(entry => entry.spotting).length;
  const trend = React.useMemo(() => symptomTrend(entries, symptom, today), [entries, symptom, today]);
  const patterns = React.useMemo(() => active.settings.periodFree ? [] : premenstrualPatterns(currentEntries, currentAnalysis, today),
    [active.settings.periodFree, currentEntries, currentAnalysis, today]);
  const anomalies = React.useMemo(() => detectAnomalies(currentEntries, currentAnalysis, today,
    { periodFree: active.settings.periodFree, paused: active.settings.predictionsPaused }),
    [currentEntries, currentAnalysis, today, active.settings.periodFree, active.settings.predictionsPaused]);
  const associations = React.useMemo(() => dailyAssociations(entries, symptom)
    .filter(group => active.customFields.some(field => field.id === group.field && matchesMeasure(field))),
    [entries, symptom, active.customFields]);
  const zones = React.useMemo(() => {
    const id = measureId('zones');
    if (!active.customFields.some(field => field.id === id && matchesMeasure(field))) return [];
    const days = entries.map(entry => String(entry.customValues[id] ?? '').split(' · '));
    return measures.zones.options.map(zone => ({ zone, count: days.filter(items => items.includes(zone)).length }))
      .filter(item => item.count).sort((a, b) => b.count - a.count);
  }, [entries, active.customFields]);
  const average = !lengths.length ? null : (lengths.reduce((a, b) => a + b, 0) / lengths.length).toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

  return <ScrollView contentContainerStyle={styles.page}>
    {!active.settings.periodFree && <CycleRing entries={currentEntries} analysis={currentAnalysis} today={today} detailed />}
    {__DEV__ && <View style={{ gap: 8 }}><Choice title={demo ? 'Quitter la démonstration' : 'Voir des données fictives'} selected={demo} onPress={() => setDemo(!demo)} />{demo && <Text style={styles.muted}>Démonstration : données fictives en mémoire, jamais enregistrées.</Text>}</View>}

    <MonthlyReview entries={currentEntries} today={today} periodFree={active.settings.periodFree} demo={demo} />
    {anomalies.length > 0 && <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>À en parler à un professionnel ?</Text>
      <Text style={styles.muted}>Ces observations décrivent vos données récentes. Elles ne constituent pas un diagnostic et ne signifient pas forcément qu’il y a un problème. Un professionnel de santé peut les interpréter avec vous.</Text>
      {anomalies.map(item => <View key={item.id} accessible style={{ gap: 4 }}>
        <Text style={styles.label}>{item.title}</Text><Text style={styles.text}>{item.detail}</Text>
      </View>)}
      <Text style={styles.muted}>En cas de douleur intense, de saignement très abondant (une protection saturée en moins d’une heure) ou de malaise, consultez sans attendre.</Text>
    </Card>}
    {patterns.length > 0 && <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Avant vos règles</Text>
      <Text style={styles.muted}>Symptômes notés au moins une fois dans les trois jours précédant les règles. Seules les séries de trois jours renseignés sur les six derniers cycles sont comptées.</Text>
      {patterns.map(item => <Text style={styles.label} key={item.symptom}>{symptomLabels[item.symptom]} · {item.present} cycles sur {item.recorded}</Text>)}
      {patterns[0].estimated && <Text style={styles.muted}>Prochaine période à observer vers le {new Date(patterns[0].estimated + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long' })}. La date et les symptômes peuvent varier.</Text>}
    </Card>}
    <View style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={styles.subtitle}>Tendances</Text>
      <View style={styles.row}>{([90, 180, 0] as const).map(value =>
        <Choice key={value} title={value ? `${value} jours` : 'Tout'} selected={period === value} onPress={() => setPeriod(value)} />
      )}</View>
    </View>

    {!active.settings.periodFree && <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Durées</Text>
      <View style={styles.row}>
        <Choice title="Cycles" selected={duration === 'cycles'} onPress={() => setDuration('cycles')} />
        <Choice title="Règles" selected={duration === 'periods'} onPress={() => setDuration('periods')} />
      </View>
      {average !== null && <View style={local.metrics}>
        {[[average + ' j', 'Durée moyenne'], [lengths.length, lengths.length === 1 ? 'Cycle' : 'Cycles'], [Math.max(...lengths) - Math.min(...lengths) + ' j', 'Écart min–max']].map(([value, name]) =>
          <View key={name} style={local.metric}><Text style={local.metricValue}>{value}</Text><Text style={styles.muted}>{name}</Text></View>)}
      </View>}
      {duration === 'periods'
        ? <Text style={styles.muted}>Jours de règles consécutifs, hors spotting, sur les cycles terminés dont le flux est renseigné chaque jour.</Text>
        : missing > 0 && <Text style={styles.muted}>Flux inconnu sur {missing} j dans ces cycles.</Text>}
      <CycleBars key={`${duration}-${period}-${demo}`} duration={duration} data={duration === 'periods' ? periods : cycles} />
    </Card>}

    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Votre ressenti</Text>
      <View style={styles.row}>{(Object.keys(symptomLabels) as Symptom[]).map(key =>
        <Choice key={key} title={symptomLabels[key]} selected={key === symptom} onPress={() => setSymptom(key)} />
      )}</View>
      <SymptomChart key={`${symptom}-${period}-${demo}`} entries={entries} today={today} symptom={symptom} />
      {trend && <>
        <Text style={styles.label}>Évolution sur deux périodes de 28 jours</Text>
        {trend.map(({ start, end, recorded, present, moderate }) => <View key={start} accessible style={{ gap: 5 }}>
          <Text style={styles.label}>{start.slice(5).split('-').reverse().join('/')} – {end.slice(5).split('-').reverse().join('/')} · {present}/{recorded} j ({Math.round(100 * present / recorded)} %)</Text>
          <View style={{ backgroundColor: theme.colors.accentSoft, borderRadius: 5 }}>
            <View style={{ height: 9, borderRadius: 5, backgroundColor: theme.colors.accent, width: `${100 * present / recorded}%` }} />
          </View>
          <Text style={styles.muted}>Intensité modérée ou forte · {moderate}/{recorded} j</Text>
        </View>)}
        <Text style={styles.muted}>Fréquence sur les jours renseignés. Le nombre de saisies et les phases couvertes peuvent varier d’une période à l’autre.</Text>
      </>}
      {!active.settings.predictionsPaused && <PhaseComparison entries={entries} periods={periods} symptom={symptom} />}
      {!active.settings.predictionsPaused && !active.settings.periodFree && <CycleDayGrid entries={currentEntries} periods={periods} symptom={symptom} />}
      <Text style={styles.label}>{symptomLabels[symptom]} et habitudes</Text>
      {!associations.length && <Text style={styles.muted}>Dans le journal, notez ce symptôme et votre sommeil, stress, énergie ou sport le même jour. Une comparaison demande au moins trois jours dans chaque groupe.</Text>}
      {associations.map(({ field, groups }) => <View key={field} style={{ gap: 4 }}>
        {groups.map(({ label, recorded, present }) => <Text key={label} style={styles.text}>{label} · {present}/{recorded} j ({Math.round(100 * present / recorded)} %)</Text>)}
      </View>)}
      {associations.length > 0 && <Text style={styles.muted}>Jours avec symptôme sur les jours où les deux observations sont renseignées. Ces écarts ne prouvent pas de lien de cause à effet.</Text>}
    </Card>

    {!active.settings.predictionsPaused && !active.settings.periodFree && <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Humeur et énergie selon les phases</Text>
      <MoodEnergyByPhase entries={currentEntries} periods={periods} fields={active.customFields} />
    </Card>}

    {zones.length > 0 && <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Zones douloureuses</Text>
      <Text style={styles.muted}>Jours signalés par zone. Une même journée peut figurer dans plusieurs zones.</Text>
      {zones.map(({ zone, count }) => <View key={zone} accessible accessibilityLabel={`${zone}, ${count} ${count > 1 ? 'jours' : 'jour'}`} style={{ gap: 5 }}>
        <Text style={styles.label}>{zone} · {count} j</Text>
        <View style={{ height: 9, borderRadius: 5, backgroundColor: theme.colors.accent, width: `${100 * count / zones[0].count}%` }} />
      </View>)}
    </Card>}
    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Spotting</Text>
      <Text style={local.metricValue}>{spotting}<Text style={local.unit}> {spotting > 1 ? 'jours' : 'jour'}</Text></Text>
      <Text style={styles.muted}>Les petites pertes sont comptées séparément des règles.</Text>
    </Card>
    <FertilityChart snapshot={active} />
    <Library />
    <Text style={styles.muted}>Ces informations décrivent vos saisies et ne constituent pas un diagnostic.</Text>
  </ScrollView>;
}

const makeStyles = ({ colors, styles }: Theme) => StyleSheet.create({
  unit: { fontSize: 16, color: colors.muted },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flexGrow: 1, flexBasis: 86, gap: 4 },
  metricValue: { fontSize: 24, fontWeight: '600', color: colors.accent },
});

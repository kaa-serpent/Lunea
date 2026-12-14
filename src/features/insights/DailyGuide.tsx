import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { localToday, type RepositorySnapshot } from '../../contracts';
import { Card, Choice, symptomLabels, useTheme } from '../../ui';
import { analyzeCycles, cycleSegments } from './analysis';
import { premenstrualPatterns } from './personal';
import { phaseNames } from './ringGeometry';

const guidance = [
  'Si votre flux vous gêne, notez les changements de protection et l’impact sur vos activités.',
  'Après les règles, comparez votre énergie à celle des derniers jours. Adaptez votre activité à votre ressenti.',
  'Si vous observez la glaire cervicale, notez son aspect. Le calendrier seul ne confirme pas une ovulation.',
  'Notez les changements de sommeil et d’humeur pour pouvoir les comparer au prochain cycle.',
];

export function DailyGuide({ snapshot }: { snapshot: RepositorySnapshot }) {
  const { styles } = useTheme();
  const today = localToday();
  const { phase, tip, upcoming } = React.useMemo(() => {
    const entries = snapshot.entries.filter(entry => entry.date <= today);
    const paused = snapshot.settings.predictionsPaused || snapshot.settings.periodFree;
    const analysis = analyzeCycles(entries, paused);
    const segments = cycleSegments(entries, analysis, today);
    const phase = segments && analysis.prediction && today < analysis.prediction.estimated
      ? segments.filter(segment => segment.date <= today).length - 1 : -1;
    const current = entries.find(entry => entry.date === today);
    const upcoming = analysis.prediction ? premenstrualPatterns(entries, analysis, today)
      .filter(item => item.estimated && item.estimated <= today).map(item => symptomLabels[item.symptom]) : [];
    const tip = current?.symptoms.pain === 3 ? 'Une douleur forte mérite un avis médical. Notez sa localisation et son impact pour en parler en consultation.'
      : (current?.symptoms.fatigue ?? 0) >= 2 ? 'Vous avez noté de la fatigue. Prévoyez une pause et adaptez votre activité à votre énergie.'
      : guidance[phase] ?? 'Notez votre sommeil et votre énergie le même jour pour suivre leur évolution.';
    return { phase, tip, upcoming };
  }, [snapshot, today]);
  return <View style={{ gap: 5 }}>
    <Text style={styles.label}>Aujourd’hui{phase >= 0 ? ' · ' + phaseNames[phase] + ' (estimation)' : ''}</Text>
    <Text style={styles.muted}>{tip}</Text>
    {upcoming.length > 0 && <Text style={styles.muted}>Souvent signalé avant vos règles et à surveiller ces jours-ci — {upcoming.join(', ')}. Le calendrier reste approximatif.</Text>}
  </View>;
}

const topics = [
  ['Cycle', 'Le premier jour des règles commence un cycle. Le suivant commence aux règles suivantes. Consignez séparément les petites pertes entre les règles et les jours sans flux.'],
  ['Sommeil', 'Des horaires de sommeil réguliers peuvent aider à se reposer. Notez les heures dormies et votre fatigue au réveil pour repérer les variations.'],
  ['Activité', 'Choisissez une activité confortable. Si une douleur vous oblige à arrêter régulièrement, parlez-en à un professionnel de santé.'],
  ['Alimentation', 'Privilégiez des repas variés et buvez régulièrement. En cas de règles abondantes et de fatigue persistante, demandez un avis médical avant toute supplémentation en fer.'],
  ['Douleurs', 'Une douleur qui perturbe les activités mérite une consultation. En cas de douleur brutale et intense, de malaise ou de saignement très abondant, contactez les urgences.'],
  ['Humeur', 'Pour suivre les changements d’humeur, notez aussi les jours sans gêne. Si ces changements perturbent votre quotidien, parlez-en à un professionnel de santé.'],
  ['Fertilité', 'La date réelle de l’ovulation peut varier, même quand les cycles sont réguliers. Les estimations de cette application ne doivent pas servir de contraception.'],
];

export function Library() {
  const { styles } = useTheme();
  const [selected, setSelected] = useState<number | null>(null);
  return <Card>
    <Text accessibilityRole="header" style={styles.subtitle}>Bibliothèque</Text>
    <View style={styles.row}>{topics.map(([title], index) =>
      <Choice key={title} title={title} selected={selected === index} onPress={() => setSelected(index === selected ? null : index)} />
    )}</View>
    {selected !== null && <Text accessibilityLiveRegion="polite" style={styles.text}>{topics[selected][1]}</Text>}
  </Card>;
}

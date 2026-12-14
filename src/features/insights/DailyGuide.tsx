import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { localToday, type RepositorySnapshot } from '../../contracts';
import { Card, Choice, symptomLabels, useTheme } from '../../ui';
import { analyzeCycles, cycleSegments } from './analysis';
import { habitTip, premenstrualPatterns } from './personal';
import { topics } from './topics';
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
      : habitTip(entries, snapshot.customFields, today) ?? guidance[phase] ?? 'Notez votre sommeil et votre énergie le même jour pour suivre leur évolution.';
    return { phase, tip, upcoming };
  }, [snapshot, today]);
  return <View style={{ gap: 5 }}>
    <Text style={styles.label}>Aujourd’hui{phase >= 0 ? ' · ' + phaseNames[phase] + ' (estimation)' : ''}</Text>
    <Text style={styles.muted}>{tip}</Text>
    {upcoming.length > 0 && <Text style={styles.muted}>Souvent signalé avant vos règles et à surveiller ces jours-ci — {upcoming.join(', ')}. Le calendrier reste approximatif.</Text>}
  </View>;
}

export function Library() {
  const { styles } = useTheme();
  const [selected, setSelected] = useState<number | null>(null);
  const topic = selected === null ? null : topics[selected];
  return <Card>
    <Text accessibilityRole="header" style={styles.subtitle}>Bibliothèque</Text>
    <View style={styles.row}>{topics.map(({ title }, index) =>
      <Choice key={title} title={title} selected={selected === index} onPress={() => setSelected(index === selected ? null : index)} />
    )}</View>
    {topic && <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.subtitle}>{topic.title}</Text>
      <Text style={styles.text}>{topic.overview}</Text>
      <Text style={styles.label}>Dans votre journal</Text>
      <Text style={styles.text}>{topic.journal}</Text>
      <Text style={styles.label}>Quand demander conseil</Text>
      <Text style={styles.text}>{topic.advice}</Text>
      <Text style={styles.label}>{topic.source}</Text>
      <Text selectable style={styles.muted}>{topic.url}</Text>
    </View>}
  </Card>;
}

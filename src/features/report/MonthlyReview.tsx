import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { JournalEntry } from '../../contracts';
import { Button, Card, Choice, useTheme } from '../../ui';
import { monthlyLegend, monthlyReview, previousMonth } from './monthly';
import { monthlyHtml } from './reportHtml';
import { sharePdf } from './sharePdf';

export function MonthlyReview({ entries, today, periodFree = false, demo }: {
  entries: JournalEntry[]; today: string; periodFree?: boolean; demo: boolean;
}) {
  const { styles } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [offset, setOffset] = useState(0);
  const [symptoms, setSymptoms] = useState(true);
  const [busy, setBusy] = useState(false);
  let month = previousMonth(today);
  for (let i = 0; i < offset; i++) month = previousMonth(month);
  const review = React.useMemo(() => monthlyReview(entries, month, symptoms, periodFree),
    [entries, month, symptoms, periodFree]);
  return <Card>
    <Button title={expanded ? 'Masquer le bilan mensuel' : 'Voir le bilan mensuel'} variant="secondary" onPress={() => setExpanded(!expanded)} />
    {!expanded && <Text style={styles.muted}>{review.headings[0]} · {review.rows[0][1]} jours renseignés, contre {review.rows[0][2]} le mois précédent.</Text>}
    {expanded && <>
      <View style={styles.row}>
        <Choice title="Mois précédent" selected={false} disabled={offset >= 11} onPress={() => setOffset(offset + 1)} />
        <Choice title="Mois suivant" selected={false} disabled={!offset} onPress={() => setOffset(offset - 1)} />
      </View>
      <Choice title="Inclure les symptômes" selected={symptoms} onPress={() => setSymptoms(!symptoms)} />
      {[['Observation', ...review.headings], ...review.rows].map(([label, ...values], i) =>
        <View key={label} accessible style={{ flexDirection: 'row', gap: 5 }}>
          <Text style={[styles.label, { flex: 2 }]}>{label}</Text>
          {values.map((value, j) => <Text key={j} style={[i ? styles.muted : styles.label, { flex: 1, textAlign: 'right' }]}>{value}</Text>)}
        </View>)}
      <Text style={styles.muted}>{monthlyLegend}</Text>
      {!demo && <>
        <Text style={styles.muted}>Le PDF contient uniquement ce tableau et reste lisible hors de Lunea. Vérifiez le destinataire.</Text>
        <Button title={busy ? 'Préparation…' : 'Partager le bilan en PDF'} disabled={busy} onPress={async () => {
          setBusy(true);
          try { await sharePdf(monthlyHtml(review)); } finally { setBusy(false); }
        }} />
      </>}
    </>}
  </Card>;
}

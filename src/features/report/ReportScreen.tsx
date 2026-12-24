import React, { useState } from 'react';
import { ScrollView, Switch, Text } from 'react-native';
import { showDialog } from '../../platform/dialog';
import { Button, Card, Input, useTheme } from '../../ui';
import { sharePdf } from './sharePdf';
import { addDays, isCivilDate, localToday, type RepositorySnapshot } from '../../contracts';
import { reportHtml } from './reportHtml';

export function ReportScreen({ snapshot }: { snapshot: RepositorySnapshot }) {
  const { colors, styles } = useTheme();
  const [start, setStart] = useState(addDays(localToday(), -90));
  const [end, setEnd] = useState(localToday());
  const [notes, setNotes] = useState(false);
  const [symptoms, setSymptoms] = useState(true);
  const [busy, setBusy] = useState(false);
  const generate = async () => {
    if (!isCivilDate(start) || !isCivilDate(end) || start > end) { showDialog('Période invalide', 'Saisissez deux dates valides au format AAAA-MM-JJ, dans l’ordre.'); return; }
    setBusy(true);
    try {
      await sharePdf(reportHtml(snapshot.entries, start, end, notes, symptoms));
    } finally {
      setBusy(false);
    }
  };
  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={styles.title}>Votre rapport</Text>
    <Text style={styles.muted}>Le PDF est lisible en dehors de Lunea. Toute copie ou tout partage peut exposer vos données personnelles.</Text>
    <Card><Text accessibilityRole="header" style={styles.subtitle}>Choisir une période</Text>
      <Input label="Début (AAAA-MM-JJ)" value={start} onChangeText={setStart} />
      <Input label="Fin (AAAA-MM-JJ)" value={end} onChangeText={setEnd} />
    </Card>
    <Card><Text accessibilityRole="header" style={styles.subtitle}>Contenu du rapport</Text>
      <Text style={styles.label}>Inclure les symptômes</Text><Switch accessibilityLabel="Inclure les symptômes" trackColor={{true:colors.accent}} value={symptoms} onValueChange={setSymptoms} />
      <Text style={styles.label}>Inclure les notes</Text><Switch accessibilityLabel="Inclure les notes" trackColor={{true:colors.accent}} value={notes} onValueChange={setNotes} />
    </Card>
    <Button title={busy ? 'Préparation…' : 'Créer et partager le PDF'} disabled={busy} onPress={() => void generate()} />
  </ScrollView>;
}

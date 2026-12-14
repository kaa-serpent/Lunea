import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { isCivilDate, localToday, type PortableSettings, type RepositorySnapshot } from '../../contracts';
import { Button, Card, Choice, Input, useTheme } from '../../ui';
import { alertLabels, planReminders, type AlertKey } from './plan';

export function AlertSettings({ snapshot, save, busy }: {
  snapshot: RepositorySnapshot; save: (alerts: PortableSettings['alerts'], enable: boolean) => void; busy: boolean;
}) {
  const { styles } = useTheme();
  const { settings, entries } = snapshot;
  const alerts = settings.alerts ?? {};
  const [selected, setSelected] = useState<AlertKey | null>(null);
  const [hour, setHour] = useState('');
  const [day, setDay] = useState('');
  const plan = planReminders(settings, entries);
  function open(key: AlertKey) {
    setSelected(key === selected ? null : key);
    setHour(alerts[key]?.slice(-5) ?? '09:00');
    setDay(alerts.appointment?.slice(0, 10) ?? localToday());
  }
  function change(key: AlertKey, enable: boolean) {
    const next = { ...alerts };
    if (!enable) delete next[key];
    else {
      if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hour)) return Alert.alert('Heure attendue au format HH:MM');
      if (key === 'appointment') {
        if (!isCivilDate(day)) return Alert.alert('Date invalide');
        next[key] = day + 'T' + hour;
        if (!planReminders({ ...settings, alerts: next }, entries).some(item => item.key === key))
          return Alert.alert('Choisissez une date et une heure futures valides.');
      } else next[key] = hour;
    }
    save(next, enable);
  }
  return <Card>
    <Text style={styles.subtitle}>Rappels personnels</Text>
    <Text style={styles.muted}>Les notifications affichent « Votre rappel personnel. » sans précision de santé. Leur livraison dépend du téléphone. Pour un traitement, gardez une alarme de secours.</Text>
    <View style={styles.row}>{(Object.keys(alertLabels) as AlertKey[]).map(key =>
      <Choice key={key} title={alertLabels[key] + (alerts[key] ? ' ✓' : '')} selected={selected === key} disabled={busy} onPress={() => open(key)} />
    )}</View>
    {selected && <>
      {selected === 'appointment' && <Input label="Date (AAAA-MM-JJ)" value={day} onChangeText={setDay} />}
      {selected === 'period' && <Text style={styles.muted}>La veille du début de la prochaine fenêtre estimée.</Text>}
      {selected === 'symptoms' && <Text style={styles.muted}>Trois jours avant les règles estimées si un symptôme revient régulièrement.</Text>}
      {alerts[selected] && <Text style={styles.label}>{plan.find(item => item.key === selected)?.date?.toLocaleString('fr-FR') ??
        (selected === 'pill' || selected === 'medicine' ? 'Tous les jours à ' + alerts[selected] : 'Aucune date à venir pour le moment.')}</Text>}
      <Input label="Heure locale (HH:MM)" value={hour} onChangeText={setHour} />
      <Button title={alerts[selected] ? 'Modifier le rappel' : 'Activer le rappel'} disabled={busy} onPress={() => change(selected, true)} />
      {alerts[selected] && <Button title="Supprimer ce rappel" disabled={busy} variant="secondary" onPress={() => change(selected, false)} />}
    </>}
  </Card>;
}

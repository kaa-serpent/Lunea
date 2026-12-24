import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { showDialog } from '../../platform/dialog';
import { isCivilDate, localToday, type PortableSettings, type RepositorySnapshot } from '../../contracts';
import { Button, Card, Choice, Input, useTheme } from '../../ui';
import type { Routine } from '../../contracts';
import { ReminderDelivery } from './ReminderDelivery';
import { alertLabels, planReminders, type AlertKey } from './plan';

const days = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const everyDay = [2, 3, 4, 5, 6, 7, 1];

export function AlertSettings({ snapshot, save, busy }: {
  snapshot: RepositorySnapshot; save: (changes: Partial<PortableSettings>, enable: boolean) => void; busy: boolean;
}) {
  const { styles } = useTheme();
  const { settings, entries } = snapshot;
  const alerts = settings.alerts ?? {};
  const routines = settings.routines ?? [];
  const [weekdays, setWeekdays] = useState(everyDay);
  const [selected, setSelected] = useState<AlertKey | null>(null);
  const [hour, setHour] = useState('');
  const [day, setDay] = useState('');
  const plan = planReminders(settings, entries);
  function open(key: AlertKey) {
    setWeekdays(everyDay);
    setSelected(key === selected ? null : key);
    setHour(alerts[key]?.slice(-5) ?? '09:00');
    setDay(alerts.appointment?.slice(0, 10) ?? localToday());
  }
  function change(key: AlertKey, enable: boolean) {
    const next = { ...alerts };
    if (!enable) delete next[key];
    else {
      if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hour)) return showDialog('Heure attendue au format HH:MM');
      if (key === 'appointment') {
        if (!isCivilDate(day)) return showDialog('Date invalide');
        next[key] = day + 'T' + hour;
        if (!planReminders({ ...settings, alerts: next }, entries).some(item => item.key === key))
          return showDialog('Choisissez une date et une heure futures valides.');
      } else next[key] = hour;
    }
    save({ alerts: next }, enable);
  }
  function addRoutine(kind: Routine['kind']) {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hour)) return showDialog('Heure attendue au format HH:MM');
    if (alerts[kind] === hour || routines.some(r => r.kind === kind && r.time === hour && r.weekdays.some(day => weekdays.includes(day))))
      return showDialog('Un rappel existe déjà à cette heure pour au moins un des jours choisis.');
    save({ routines: [...routines, { kind, time: hour, weekdays }] }, true);
  }
  return <Card>
    <Text accessibilityRole="header" style={styles.subtitle}>Rappels personnels</Text>
    <Text style={styles.muted}>Lunea les affiche quand vous l’ouvrez, sans préciser leur sujet. Fermée, elle ne peut pas vous alerter à l’heure : pour cela, ajoutez-les au calendrier du téléphone.</Text>
    <View style={styles.row}>{(Object.keys(alertLabels) as AlertKey[]).map(key =>
      <Choice key={key} title={alertLabels[key] + (alerts[key] || routines.some(r => r.kind === key) ? ' ✓' : '')} selected={selected === key} disabled={busy} onPress={() => open(key)} />
    )}</View>
    {selected && <>
      {selected === 'monthly' && <Text style={styles.muted}>Le premier jour de chaque mois, ou à l’ouverture suivante, un rappel sans détail s’affiche. Votre bilan se trouve dans Analyses.</Text>}
      {selected === 'appointment' && <Input label="Date (AAAA-MM-JJ)" value={day} onChangeText={setDay} />}
      {selected === 'period' && <Text style={styles.muted}>La veille du début de la prochaine fenêtre estimée.</Text>}
      {selected === 'symptoms' && <Text style={styles.muted}>Trois jours avant les règles estimées si un symptôme revient régulièrement.</Text>}
      {alerts[selected] && <Text style={styles.label}>{plan.find(item => item.key === selected)?.date?.toLocaleString('fr-FR') ??
        (selected === 'monthly' ? 'Le 1er du mois à ' + alerts[selected] : selected === 'pill' || selected === 'medicine' ? 'Tous les jours à ' + alerts[selected] : 'Aucune date à venir pour le moment.')}</Text>}
      <Input label="Heure locale (HH:MM)" value={hour} onChangeText={setHour} />
      {selected === 'medicine' || selected === 'pill' ? <>
        <Text style={styles.label}>Jours de la semaine</Text>
        <View style={styles.row}>{everyDay.map(day =>
          <Choice key={day} title={days[day - 1]} disabled={busy} selected={weekdays.includes(day)}
            onPress={() => setWeekdays(weekdays.includes(day) ? weekdays.filter(d => d !== day) : [...weekdays, day])} />
        )}</View>
        <Button title="Ajouter cet horaire" disabled={busy || !weekdays.length || routines.length >= 7} onPress={() => addRoutine(selected)} />
        {routines.length >= 7 && <Text style={styles.muted}>Sept horaires enregistrés. Retirez-en un pour pouvoir en ajouter un autre.</Text>}
        {routines.map((item, index) => item.kind === selected && <Button key={index}
          variant="secondary" disabled={busy} title={'Retirer · ' + item.time + ' · ' + (item.weekdays.length === 7 ? 'Tous les jours' : everyDay.filter(d => item.weekdays.includes(d)).map(d => days[d - 1]).join(', '))}
          onPress={() => save({ routines: routines.filter((_, i) => i !== index) }, false)} />)}
      </> : <Button title={alerts[selected] ? 'Modifier le rappel' : 'Activer le rappel'} disabled={busy} onPress={() => change(selected, true)} />}
      {alerts[selected] && <Button title="Supprimer ce rappel" disabled={busy} variant="secondary" onPress={() => change(selected, false)} />}
    </>}
    <ReminderDelivery snapshot={snapshot} busy={busy} />
  </Card>;
}

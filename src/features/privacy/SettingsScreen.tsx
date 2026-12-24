import React, { useEffect, useState } from 'react';
import { ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { showDialog } from '../../platform/dialog';
import { Button, Card, Choice, useTheme } from '../../ui';
import { JournalRepository, PortableSettings, RepositorySnapshot } from '../../contracts';
import { AlertSettings } from '../reminders/AlertSettings';
import { requestReminderPermission } from '../reminders';
import { LockSettings } from './LockSettings';
import { messageOf } from './messages';

export function SettingsScreen({ snapshot, repository, onChanged, onErased, onBackup, onBusy }: {
  /** `lockEnabled` is the real state of the lock, not the stored field. */
  snapshot: RepositorySnapshot; repository: JournalRepository; onChanged: () => Promise<void>; onErased: () => Promise<void>;
  onBackup: () => void; onBusy: (busy: boolean) => void;
}) {
  const { colors, styles } = useTheme();
  const settings = snapshot.settings;
  const [hour, setHour] = useState(String(settings.reminderHour));
  const [minute, setMinute] = useState(String(settings.reminderMinute).padStart(2, '0'));
  const [busy, setBusy] = useState(false);
  useEffect(() => { onBusy(busy); return () => onBusy(false); }, [busy, onBusy]);
  useEffect(() => { setHour(String(settings.reminderHour)); setMinute(String(settings.reminderMinute).padStart(2, '0')); }, [settings.reminderHour, settings.reminderMinute]);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await action(); } catch (error) { showDialog('Une erreur est survenue', messageOf(error)); } finally { setBusy(false); }
  };
  const update = async (changes: Partial<PortableSettings>) => {
    await repository.updateSettings(changes);
    await onChanged();
  };
  const saveAlerts = async (changes: Partial<PortableSettings>, enable: boolean) => {
    if (enable && !(await requestReminderPermission(changes.encouragementsEnabled))) {
      showDialog('Rappel indisponible', 'Ce navigateur ne permet pas d’activer ce rappel, ou l’autorisation a été refusée.');
      return;
    }
    await update(changes);
  };
  const saveReminder = (enabled: boolean) => { void run(async () => {
    if (!enabled) {
      await update({ reminderEnabled: false });
      return;
    }
    if (!/^\d{1,2}$/.test(hour) || !/^\d{1,2}$/.test(minute) || Number(hour) > 23 || Number(minute) > 59) {
      showDialog('Heure invalide', 'Saisissez une heure de 0 à 23 et des minutes de 0 à 59.'); return;
    }
    await saveAlerts({ reminderEnabled: true, reminderHour: Number(hour), reminderMinute: Number(minute) }, true);
  }); };
  const confirmErase = () => showDialog('Effacer toutes les données ?', 'Le journal, les réglages et le verrouillage sur cet appareil seront supprimés. Les sauvegardes et documents déjà exportés ne seront pas effacés.', [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Tout effacer', style: 'destructive', onPress: () => { void run(async () => {
      await repository.erase();
      await onErased();
    }); } },
  ]);
  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={styles.title}>Réglages</Text>
    <LockSettings enabled={settings.lockEnabled} busy={busy} setBusy={setBusy} onChanged={onChanged} onBackup={onBackup} />
    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Apparence</Text>
      <View style={styles.row}>{([['light', 'Clair'], ['plum', 'Prune'], ['dark', 'Sombre'], ['system', 'Comme l’appareil']] as const).map(([theme, title]) =>
        <Choice key={theme} title={title} selected={(settings.theme ?? 'light') === theme} disabled={busy} onPress={() => void run(() => update({ theme }))} />
      )}</View>
      <Text style={styles.label}>Mode discret</Text>
      <Text style={styles.muted}>Masque le journal au démarrage et au retour dans Lunea, jusqu’à ce que vous touchiez « Afficher ». Il ne le protège pas : pour exiger une phrase, activez le verrouillage.</Text>
      <Switch accessibilityLabel="Mode discret" disabled={busy} value={!!settings.discreet} onValueChange={discreet => void run(() => update({ discreet }))} />
      <Text style={styles.muted}>Avec ou sans ce mode, un écran neutre remplace le journal quand Lunea passe en arrière-plan. Le navigateur ne garantit pas qu’il apparaisse à temps dans l’aperçu des applications ouvertes.</Text>
      <Text style={styles.label}>Suivi sans règles</Text>
      <Text style={styles.muted}>Masque le cycle et suspend les prévisions et rappels associés. Votre historique est conservé.</Text>
      <Switch accessibilityLabel="Suivi sans règles" disabled={busy} value={!!settings.periodFree} onValueChange={periodFree => void run(() => update({ periodFree }))} />
    </Card>
    <Card><Text style={styles.label}>Mettre les prévisions en pause</Text><Switch trackColor={{true:colors.accent}} accessibilityLabel="Mettre les prévisions en pause" disabled={busy || settings.periodFree} value={!!settings.periodFree || settings.predictionsPaused} onValueChange={value => { void run(() => update({ predictionsPaused: value })); }} /></Card>
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text accessibilityRole="header" style={[styles.subtitle, { flex: 1 }]}>Petits mots doux</Text>
        <Switch accessibilityLabel="Petits mots doux" trackColor={{ true: colors.accent }} disabled={busy}
          value={!!settings.encouragementsEnabled}
          onValueChange={enabled => void run(() => saveAlerts({ encouragementsEnabled: enabled }, enabled))} />
      </View>
      <Text style={styles.muted}>Un encouragement discret le mercredi et le dimanche après-midi, selon votre ressenti du jour ou la phase estimée du cycle. En mode discret ou verrouillé, les mots restent généraux.</Text>
      <Text style={styles.text}>« Vous avez le droit d’aller à votre rythme. »</Text>
    </Card>
    <Card><Text accessibilityRole="header" style={styles.subtitle}>Un moment pour vous</Text><Text style={styles.label}>Rappel quotidien</Text><Switch trackColor={{true:colors.accent}} accessibilityLabel="Rappel quotidien" disabled={busy} value={settings.reminderEnabled} onValueChange={saveReminder} />
    <View style={{gap:8}}><Text style={styles.label}>Heure (0 à 23)</Text><TextInput accessibilityLabel="Heure du rappel" keyboardType="number-pad" value={hour} onChangeText={setHour} maxLength={2} editable={!busy} style={styles.input} /></View>
    <View style={{gap:8}}><Text style={styles.label}>Minutes (0 à 59)</Text><TextInput accessibilityLabel="Minutes du rappel" keyboardType="number-pad" value={minute} onChangeText={setMinute} maxLength={2} editable={!busy} style={styles.input} /></View>
    {settings.reminderEnabled && <Button title="Enregistrer l’heure du rappel" disabled={busy} onPress={() => saveReminder(true)} />}
    </Card>
    <AlertSettings snapshot={snapshot} busy={busy} save={(changes, enable) => void run(() => saveAlerts(changes, enable))} />
    <Card><Text accessibilityRole="header" style={styles.subtitle}>Effacement du journal</Text><Text style={styles.muted}>Cette action supprime les données présentes sur cet appareil.</Text><Button title="Effacer toutes les données" variant="secondary" disabled={busy} onPress={confirmErase} /></Card>
  </ScrollView>;
}

import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { Button, Card, Choice, useTheme } from '../../ui';
import { JournalRepository, PortableSettings, RepositorySnapshot } from '../../contracts';
import { AlertSettings } from '../reminders/AlertSettings';
import { requestReminderPermission } from '../reminders';
import { widgetAvailable } from '../widget';
import { authenticate } from './authenticate';

export function SettingsScreen({ snapshot, repository, onChanged }: { snapshot: RepositorySnapshot; repository: JournalRepository; onChanged: () => Promise<void> }) {
  const { colors, styles } = useTheme();
  const settings = snapshot.settings;
  const [hour, setHour] = useState(String(settings.reminderHour));
  const [minute, setMinute] = useState(String(settings.reminderMinute).padStart(2, '0'));
  const [busy, setBusy] = useState(false);
  useEffect(() => { setHour(String(settings.reminderHour)); setMinute(String(settings.reminderMinute).padStart(2, '0')); }, [settings.reminderHour, settings.reminderMinute]);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await action(); } catch { Alert.alert('Une erreur est survenue', 'Veuillez réessayer.'); } finally { setBusy(false); }
  };
  const widgetBlocked = !!(settings.lockEnabled || settings.periodFree || settings.discreet);
  const update = async (changes: Partial<PortableSettings>) => {
    if (changes.lockEnabled || changes.periodFree || changes.discreet) changes.widgetEnabled = false;
    await repository.updateSettings(changes);
    await onChanged();
  };
  const setLock = (value: boolean) => { void run(async () => {
    if (value && !(await authenticate())) { Alert.alert('Verrouillage non activé', 'Validez avec la biométrie ou le code de votre téléphone. Si aucun verrouillage n’est configuré, ajoutez un code dans les réglages du téléphone puis réessayez.'); return; }
    await update({ lockEnabled: value });
  }); };
  const saveAlerts = async (changes: Partial<PortableSettings>, enable: boolean) => {
    if (enable && !(await requestReminderPermission(changes.encouragementsEnabled))) {
      Alert.alert('Rappel indisponible', 'Autorisez les notifications dans les réglages du téléphone.');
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
      Alert.alert('Heure invalide', 'Saisissez une heure de 0 à 23 et des minutes de 0 à 59.'); return;
    }
    const next = { ...settings, reminderEnabled: true, reminderHour: Number(hour), reminderMinute: Number(minute) };
    await saveAlerts(next, true);
  }); };
  const confirmErase = () => Alert.alert('Effacer toutes les données ?', 'Le journal et les réglages sur cet appareil seront supprimés. Les sauvegardes et documents déjà exportés ne seront pas effacés.', [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Tout effacer', style: 'destructive', onPress: () => { void run(async () => {
      await repository.erase();
      await onChanged();
    }); } },
  ]);
  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={styles.title}>Réglages</Text>
    <Card><Text accessibilityRole="header" style={styles.subtitle}>Votre confidentialité</Text><Text style={styles.label}>Verrouillage par code ou biométrie</Text><Text style={styles.muted}>Utilise le code PIN, le schéma, le mot de passe ou la biométrie de votre téléphone.</Text><Switch trackColor={{true:colors.accent}} accessibilityLabel="Verrouillage par code ou biométrie" disabled={busy} value={settings.lockEnabled} onValueChange={setLock} /></Card>
    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Apparence</Text>
      <View style={styles.row}>{([['light', 'Clair'], ['plum', 'Prune'], ['dark', 'Sombre'], ['system', 'Téléphone']] as const).map(([theme, title]) =>
        <Choice key={theme} title={title} selected={(settings.theme ?? 'light') === theme} disabled={busy} onPress={() => void run(() => update({ theme }))} />
      )}</View>
      {widgetAvailable && <>
      <Text style={styles.label}>Jour du cycle sur le widget</Text>
      <Text style={styles.muted}>{widgetBlocked ? 'Désactivé avec le verrouillage, le mode discret ou le suivi sans règles.' : 'Toute personne qui voit votre écran d’accueil pourra lire le jour du cycle. Ajoutez le widget Lunea depuis le téléphone.'}</Text>
      <Switch accessibilityLabel="Jour du cycle sur le widget" disabled={busy || widgetBlocked}
        value={!widgetBlocked && !!settings.widgetEnabled} onValueChange={widgetEnabled => void run(() => update({ widgetEnabled }))} />
      </>}
      <Text style={styles.label}>Mode discret</Text>
      <Text style={styles.muted}>Masque le journal au démarrage et au retour dans l’application. Activez aussi le verrouillage pour exiger une authentification.</Text>
      <Switch accessibilityLabel="Mode discret" disabled={busy} value={!!settings.discreet} onValueChange={discreet => void run(() => update({ discreet }))} />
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
      <Text style={styles.muted}>Un encouragement silencieux le mercredi et le dimanche à 14 h, selon votre ressenti du jour ou la phase estimée du cycle. En mode discret ou verrouillé, les mots restent généraux.</Text>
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

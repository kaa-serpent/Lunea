import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Linking, StatusBar, useColorScheme, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { JournalRepository, RepositorySnapshot } from './src/contracts';
import { openRepository } from './src/storage';
import { JournalScreen } from './src/features/journal/JournalScreen';
import { CalendarScreen } from './src/features/calendar/CalendarScreen';
import { BackupScreen } from './src/features/backup/BackupScreen';
import { InsightsScreen } from './src/features/insights/InsightsScreen';
import { ContraceptionScreen } from './src/features/contraception/ContraceptionScreen';
import { ReportScreen } from './src/features/report/ReportScreen';
import { PrivacyGate, SettingsScreen } from './src/features/privacy';
import { clearWidget, syncWidget } from './src/features/widget';
import { KindnessBanner } from './src/features/reminders/KindnessBanner';
import { syncReminders } from './src/features/reminders';
import { Button, Icon, themes, ThemeContext, type Theme } from './src/ui';

type Tab = 'journal' | 'calendar' | 'insights' | 'contraception' | 'more' | 'backup' | 'report' | 'settings';
const tabs = [
  ['journal', 'Journal', 'book-outline'], ['calendar', 'Calendrier', 'calendar-outline'],
  ['insights', 'Analyses', 'stats-chart-outline'], ['contraception', 'Contraception', 'medical-outline'],
  ['more', 'Plus', 'ellipsis-horizontal'],
] as const;
const tools = [
  ['settings', 'Réglages et confidentialité', 'Rappels, verrouillage et prévisions', 'options-outline'],
  ['backup', 'Sauvegardes', 'Exporter ou restaurer une copie chiffrée', 'shield-checkmark-outline'],
  ['report', 'Rapport PDF', 'Choisir la période et les données à inclure', 'document-text-outline'],
] as const;

function backTarget(tab: Tab): Tab | null {
  if (tab === 'backup' || tab === 'report' || tab === 'settings') return 'more';
  return tab === 'journal' ? null : 'journal';
}

export default function App() {
  const [repository, setRepository] = useState<JournalRepository | null>(null);
  const [saved, setSnapshot] = useState<RepositorySnapshot | null>(null);
  const snapshot = React.useMemo(() => saved?.settings.periodFree
    ? { ...saved, settings: { ...saved.settings, predictionsPaused: true } } : saved, [saved]);
  const device = useColorScheme();
  const preference = saved?.settings.theme ?? 'light';
  const theme = themes[preference === 'system' ? (device === 'dark' ? 'dark' : 'light') : preference];
  const { colors, styles } = theme;
  const shell = React.useMemo(() => makeShell(theme), [theme]);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('journal');
  useEffect(() => {
    const listener = Linking.addEventListener('url', ({ url }) => {
      if (url === 'lunea://journal') setTab('journal');
    });
    return () => listener.remove();
  }, []);
  useEffect(() => {
    // Android back: a tool returns to "Mon espace", a main tab to the journal,
    // and only the journal lets the system leave the app.
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      const previous = backTarget(tab);
      if (!previous) return false;
      setTab(previous);
      return true;
    });
    return () => listener.remove();
  }, [tab]);
  const [date, setDate] = useState<string | undefined>();
  const [journalVersion, setJournalVersion] = useState(0);
  const [draftState, setDraftState] = useState({ dirty: false, busy: false });
  const [notice, setNotice] = useState('');
  const [widgetError, setWidgetError] = useState(false);
  useEffect(() => {
    if (!saved) return;
    let active = true;
    const sync = () => void syncWidget(saved).then(() => {
      if (active) setWidgetError(false);
    }).catch(() => { if (active) setWidgetError(true); });
    sync();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') sync(); });
    return () => { active = false; listener.remove(); };
  }, [saved]);
  const load = useCallback(async () => {
    setError('');
    try {
      const repo = await openRepository();
      const data = await repo.snapshot();
      setRepository(repo); setSnapshot(data);
      await syncReminders(data.settings, data.entries).then(ok => setNotice(ok ? '' : 'Notifications non autorisées.')).catch(() => setNotice('Rappels indisponibles. Vérifiez les réglages.'));
    } catch (e) {
      await clearWidget().catch(() => setWidgetError(true));
      if (__DEV__) console.warn('Lunea : ouverture du journal impossible.', e);
      setError('Impossible d’ouvrir votre journal pour le moment.');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const refresh = async () => {
    if (repository) {
      // The write already succeeded: a failed re-read must not be reported as a failed save.
      let data: RepositorySnapshot;
      try { data = await repository.snapshot(); } catch { setNotice('Données enregistrées, mais l’affichage n’a pas pu être actualisé. Relancez l’application.'); return; }
      setSnapshot(data);
      await syncReminders(data.settings, data.entries).then(ok => setNotice(ok ? '' : 'Notifications non autorisées.')).catch(() => setNotice('Rappels indisponibles. Vérifiez les réglages.'));
    }
  };
  const refreshFromTools = async () => {
    await refresh();
    // Discard the cached draft after an external restore, erase or settings change.
    setJournalVersion(version => version + 1);
  };
  const moreSelected = ['more', 'backup', 'report', 'settings'].includes(tab);
  const replaceDraft = (action: () => void) => {
    if (draftState.busy) {
      Alert.alert('Enregistrement en cours', 'Patientez avant d’ouvrir une autre journée ou un outil.');
      return;
    }
    if (draftState.dirty) {
      Alert.alert('Modifications non enregistrées', 'Cette action remplacera votre brouillon. Enregistrez-le dans le journal pour le conserver.', [
        { text: 'Annuler', style: 'cancel' }, { text: 'Continuer sans enregistrer', style: 'destructive', onPress: action },
      ]);
    } else action();
  };
  const openTool = (next: Tab) => replaceDraft(() => { setJournalVersion(version => version + 1); setTab(next); });
  return <ThemeContext.Provider value={theme}><StatusBar barStyle={theme === themes.dark ? "light-content" : "dark-content"} /><SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    {!snapshot || !repository ? <View style={[styles.page, { flex: 1, justifyContent: 'center' }]}>
      <Text accessibilityRole="header" style={styles.title}>Lunea</Text>
      {error ? <><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Text style={styles.text}>Vos données sont conservées. Vous pouvez réessayer sans les effacer.</Text><Button title="Réessayer" onPress={() => void load()} /></>
        : <><ActivityIndicator color={colors.accent} /><Text style={styles.text}>Ouverture de votre journal…</Text></>}
    </View> : <PrivacyGate discreet={!!snapshot.settings.discreet} enabled={snapshot.settings.lockEnabled}>
      <View style={shell.brand}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Image source={require('./assets/lunea-logo.png')} style={{ width: 36, height: 36, borderRadius: 12 }} accessible={false} /><Text style={shell.wordmark}>lunea</Text></View><Text style={styles.label}>{tabs.find(([key]) => key === tab)?.[1] ?? ''}</Text></View>
      {snapshot.settings.encouragementsEnabled && <KindnessBanner />}
      {widgetError && <Text accessibilityRole="alert" style={styles.error}>Widget indisponible. Retirez-le de l’écran d’accueil et vérifiez la version de l’application.</Text>}
      {!!notice && <Text accessibilityRole="alert" style={[styles.muted, { paddingHorizontal: 20 }]}>{notice}</Text>}
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1, display: tab === 'journal' ? 'flex' : 'none' }}
          pointerEvents={tab === 'journal' ? 'auto' : 'none'} accessibilityElementsHidden={tab !== 'journal'}
          importantForAccessibility={tab === 'journal' ? 'auto' : 'no-hide-descendants'}>
          <JournalScreen key={`${date ?? 'today'}:${journalVersion}`} snapshot={snapshot} repository={repository} onChanged={refresh} initialDate={date} onDraftStateChange={setDraftState} />
        </View>
        {tab === 'calendar' && <CalendarScreen snapshot={snapshot} saveEvents={async events => { await repository.updateSettings({ events }); await refresh(); }} onSelect={d => replaceDraft(() => { setDate(d); setJournalVersion(version => version + 1); setTab('journal'); })} />}
        {tab === 'insights' && <InsightsScreen snapshot={snapshot} />}
        {tab === 'contraception' && <ContraceptionScreen />}
        {tab === 'more' && <ScrollView contentContainerStyle={styles.page}>
          <Text accessibilityRole="header" style={styles.title}>Mon espace</Text>
          {tools.map(([key, title, detail, icon]) =>
            <Pressable key={key} accessibilityRole="button" onPress={() => key === 'report' ? setTab(key) : openTool(key)}
              style={({ pressed }) => [shell.tool, pressed && { opacity: 0.65 }]}>
              <Icon name={icon} size={24} color={colors.accent} />
              <View style={{ flex: 1, gap: 5 }}><Text style={styles.label}>{title}</Text><Text style={styles.muted}>{detail}</Text></View>
              <Icon name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>)}
        </ScrollView>}
        {['backup', 'report', 'settings'].includes(tab) && <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}><Button variant="secondary" title="‹ Retour à mon espace" onPress={() => setTab('more')} /></View>}
        {tab === 'backup' && <BackupScreen snapshot={snapshot} repository={repository} onChanged={refreshFromTools} />}
        {tab === 'report' && <ReportScreen snapshot={snapshot} />}
        {tab === 'settings' && <SettingsScreen snapshot={saved!} repository={repository} onChanged={refreshFromTools} />}
      </View>
      <View accessibilityRole="tablist" style={shell.navigation}>{tabs.map(([key, label, icon]) => {
        const selected = key === 'more' ? moreSelected : tab === key;
        return <Pressable key={key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }} onPress={() => setTab(key)}
          style={({ pressed }) => [shell.tab, selected && { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.7 }]}>
          <Icon name={icon} size={23} color={selected ? colors.accent : colors.muted} />
          <Text maxFontSizeMultiplier={1.3} style={[shell.tabLabel, selected && { color: colors.accent, fontWeight: '700' }]}>{key === 'contraception' ? 'Contra­ception' : label}</Text>
        </Pressable>;
      })}</View>
    </PrivacyGate>}
  </SafeAreaView></SafeAreaProvider></ThemeContext.Provider>;
}

const makeShell = ({ colors }: Theme) => StyleSheet.create({
  brand: { paddingHorizontal: 22, paddingVertical: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  wordmark: { color: colors.accent, fontSize: 28, fontWeight: '600', letterSpacing: -1.5 },
  navigation: { flexDirection: 'row', paddingHorizontal: 8, paddingVertical: 3, gap: 4, backgroundColor: colors.paper, borderTopWidth: 1, borderTopColor: colors.line },
  tab: { flex: 1, minHeight: 56, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, paddingVertical: 8, gap: 3 },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  tabLabel: { fontSize: 12, color: colors.muted, textAlign: 'center' },
});

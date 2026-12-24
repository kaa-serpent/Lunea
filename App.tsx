import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StatusBar, useColorScheme, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DialogHost, showDialog } from './src/platform/dialog';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { JournalScreen } from './src/features/journal/JournalScreen';
import { useToday } from './src/features/journal/useToday';
import { CalendarScreen } from './src/features/calendar/CalendarScreen';
import { BackupReminder } from './src/features/backup/BackupReminder';
import { BackupScreen } from './src/features/backup/BackupScreen';
import { InsightsScreen } from './src/features/insights/InsightsScreen';
import { ContraceptionScreen } from './src/features/contraception/ContraceptionScreen';
import { ReportScreen } from './src/features/report/ReportScreen';
import { Cover, FailedScreen, LockScreen, SettingsScreen, UnreadableScreen, useJournal } from './src/features/privacy';
import { rememberedTheme, rememberTheme } from './src/features/privacy/device';
import { KindnessBanner } from './src/features/reminders/KindnessBanner';
import { backTarget, isTool, type Tab } from './src/navigation';
import { useBackStep } from './src/platform/back';
import { useKeyboardArea } from './src/platform/viewport';
import { UpdateBanner } from './src/pwa/UpdateBanner';
import { Button, Icon, themes, ThemeContext, type Theme } from './src/ui';

const tabs = [
  ['journal', 'Journal', 'book-outline'], ['calendar', 'Calendrier', 'calendar-outline'],
  ['insights', 'Analyses', 'stats-chart-outline'], ['contraception', 'Contraception', 'medical-outline'],
  ['more', 'Plus', 'ellipsis-horizontal'],
] as const;
const tools = [
  ['settings', 'Réglages et confidentialité', 'Verrouillage, rappels et prévisions', 'options-outline'],
  ['backup', 'Sauvegardes', 'Exporter ou restaurer une copie chiffrée', 'shield-checkmark-outline'],
  ['report', 'Rapport', 'Choisir la période et les données à inclure', 'document-text-outline'],
] as const;

export default function App() {
  const [tab, setTab] = useState<Tab>('journal');
  const [date, setDate] = useState<string | undefined>();
  const [journalVersion, setJournalVersion] = useState(0);
  const [draftState, setDraftState] = useState({ dirty: false, busy: false });
  const [toolBusy, setToolBusy] = useState(false);
  const unsaved = draftState.dirty || draftState.busy;
  // A chosen backup file or a report being prepared survives the lock too: Android hides the page behind its file picker.
  const journal = useJournal({ busy: draftState.busy, keep: unsaved || tab === 'backup' || tab === 'report' });
  const { gate, content, visible, notice } = journal;
  const today = useToday();
  const [day, setDay] = useState(today);
  // A new day starts on a new page; a draft in progress keeps its own date until it is saved or given up.
  if (day !== today && !unsaved) { setDay(today); setDate(undefined); setJournalVersion(version => version + 1); }
  const saved = React.useMemo(() => content && { ...content.snapshot, settings: { ...content.snapshot.settings, lockEnabled: journal.protectedByPhrase } },
    [content, journal.protectedByPhrase]);
  const snapshot = React.useMemo(() => saved?.settings.periodFree
    ? { ...saved, settings: { ...saved.settings, predictionsPaused: true } } : saved, [saved]);

  const device = useColorScheme();
  const preference = saved ? saved.settings.theme ?? 'light' : rememberedTheme();
  const theme = themes[preference === 'system' ? (device === 'dark' ? 'dark' : 'light') : preference];
  const { colors, styles } = theme;
  const shell = React.useMemo(() => makeShell(theme), [theme]);
  useEffect(() => { if (saved) rememberTheme(preference); }, [saved, preference]);
  useEffect(() => {
    // Around the page: system bar, overscroll, scrollbars.
    document.documentElement.style.background = colors.background;
    document.documentElement.style.colorScheme = theme === themes.dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.background);
  }, [theme, colors]);

  const keyboard = useKeyboardArea();
  const [bannerHeight, setBannerHeight] = useState(0);
  const open = gate.step === 'open' && !!content;
  const concealed = !visible || (open && journal.covered);

  useBackStep(unsaved, 'draft', () => {
    if (draftState.busy) return;
    showDialog('Abandonner votre saisie ?', 'La journée n’est pas enregistrée. Si vous l’abandonnez, un nouveau retour quittera Lunea.', [
      { text: 'Rester', style: 'cancel' }, { text: 'Abandonner la saisie', style: 'destructive', onPress: () => setJournalVersion(version => version + 1) },
    ]);
  });
  const goBack = () => setTab(current => backTarget(current) ?? current);
  useBackStep(open && tab !== 'journal', 'tab', goBack);
  useBackStep(open && isTool(tab), 'tool', goBack);
  useEffect(() => {
    if (!unsaved) return;
    // Closing or reloading a browser tab. Phones often skip this question.
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  // The pressed button may have gone with its screen: keyboards and screen readers continue from the new one.
  const main = useRef<View>(null), previousTab = useRef(tab);
  useEffect(() => {
    if (previousTab.current === tab) return;
    previousTab.current = tab;
    if (!document.activeElement || document.activeElement === document.body) main.current?.focus();
  }, [tab]);

  const replaceDraft = (action: () => void) => {
    if (draftState.busy) {
      showDialog('Enregistrement en cours', 'Patientez avant d’ouvrir une autre journée ou un outil.');
      return;
    }
    if (draftState.dirty) {
      showDialog('Modifications non enregistrées', 'Cette action remplacera votre brouillon. Enregistrez-le dans le journal pour le conserver.', [
        { text: 'Annuler', style: 'cancel' }, { text: 'Continuer sans enregistrer', style: 'destructive', onPress: action },
      ]);
    } else action();
  };
  const openTool = useCallback((next: Tab) => { setJournalVersion(version => version + 1); setTab(next); }, []);
  const openBackup = () => replaceDraft(() => openTool('backup'));

  return <ThemeContext.Provider value={theme}><StatusBar barStyle={theme === themes.dark ? 'light-content' : 'dark-content'} /><SafeAreaProvider>
    <View style={[{ backgroundColor: colors.background }, keyboard ? { height: keyboard.height, marginTop: keyboard.top } : { flex: 1 }]}>
    {/* The banner fills the top safe area by itself. */}
    <View onLayout={event => setBannerHeight(event.nativeEvent.layout.height)}><UpdateBanner blocked={unsaved || toolBusy} /></View>
    <SafeAreaView edges={bannerHeight > 0 ? ['left', 'right', 'bottom'] : ['top', 'left', 'right', 'bottom']} style={{ flex: 1 }}>
    {/* Hidden rather than removed, so that drafts and file choices survive. Once locked, only those remain in the page. */}
    {content && snapshot && saved && <View style={[shell.content, (!open || concealed) && { display: 'none' }]} aria-hidden={!open || concealed}>
      <View style={shell.brand}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Image source={require('./assets/lunea-logo.png')} style={{ width: 36, height: 36, borderRadius: 12 }} accessible={false} /><Text style={shell.wordmark}>lunea</Text></View><Text style={styles.label}>{tabs.find(([key]) => key === tab)?.[1] ?? ''}</Text></View>
      {open && !concealed && <KindnessBanner />}
      {!!notice && <View style={{ paddingHorizontal: 20, paddingBottom: 8, gap: 8 }}>
        <Text accessibilityRole="alert" style={styles.muted}>{notice.text}</Text>
        {notice.retry && <Button title="Réessayer" variant="secondary" onPress={journal.retry} />}
      </View>}
      <View ref={main} tabIndex={-1} style={[{ flex: 1 }, { outlineStyle: 'none' } as object]}>
        {(open || unsaved) && <View style={{ flex: 1, display: tab === 'journal' ? 'flex' : 'none' }}
          pointerEvents={tab === 'journal' ? 'auto' : 'none'} aria-hidden={tab !== 'journal'}>
          <JournalScreen key={`${date ?? 'today'}:${journalVersion}:${journal.erasures}`} snapshot={snapshot} repository={content.repository} onChanged={journal.refresh} initialDate={date} onDraftStateChange={setDraftState}
            takeDraft={journal.takeDraft} previousDay={day !== today ? day : undefined}
            footer={<BackupReminder entries={snapshot.entries} onOpen={openBackup} />} />
        </View>}
        {open && tab === 'calendar' && <CalendarScreen snapshot={snapshot} saveEvents={async events => { await content.repository.updateSettings({ events }); await journal.refresh(); }} onSelect={d => replaceDraft(() => { setDate(d); setJournalVersion(version => version + 1); setTab('journal'); })} />}
        {open && tab === 'insights' && <InsightsScreen snapshot={snapshot} />}
        {open && tab === 'contraception' && <ContraceptionScreen />}
        {open && tab === 'more' && <ScrollView contentContainerStyle={styles.page}>
          <Text accessibilityRole="header" style={styles.title}>Mon espace</Text>
          {tools.map(([key, title, detail, icon]) =>
            <Pressable key={key} accessibilityRole="button" onPress={() => key === 'report' ? setTab(key) : replaceDraft(() => openTool(key))}
              style={({ pressed }) => [shell.tool, pressed && { opacity: 0.65 }]}>
              <Icon name={icon} size={24} color={colors.accent} />
              <View style={{ flex: 1, gap: 5 }}><Text style={styles.label}>{title}</Text><Text style={styles.muted}>{detail}</Text></View>
              <Icon name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>)}
          <BackupReminder entries={snapshot.entries} onOpen={openBackup} />
        </ScrollView>}
        {isTool(tab) && <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}><Button variant="secondary" title="‹ Retour à mon espace" onPress={() => setTab('more')} /></View>}
        {tab === 'backup' && <BackupScreen snapshot={snapshot} repository={content.repository} onChanged={journal.refresh} onBusy={setToolBusy} />}
        {tab === 'report' && <ReportScreen snapshot={snapshot} />}
        {open && tab === 'settings' && <SettingsScreen snapshot={saved} repository={content.repository} onChanged={journal.check} onErased={journal.erased} onBackup={openBackup} onBusy={setToolBusy} />}
      </View>
      <View accessibilityRole="tablist" style={shell.navigation}>{tabs.map(([key, label, icon]) => {
        const selected = key === 'more' ? tab === 'more' || isTool(tab) : tab === key;
        return <Pressable key={key} accessibilityRole="tab" accessibilityLabel={label} aria-selected={selected} onPress={() => setTab(key)}
          style={({ pressed }) => [shell.tab, selected && { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.7 }]}>
          <Icon name={icon} size={23} color={selected ? colors.accent : colors.muted} />
          <Text maxFontSizeMultiplier={1.3} style={[shell.tabLabel, selected && { color: colors.accent, fontWeight: '700' }]}>{key === 'contraception' ? 'Contra­ception' : label}</Text>
        </Pressable>;
      })}</View>
    </View>}
    {concealed ? <Cover onReveal={visible ? journal.reveal : undefined} />
      : gate.step === 'failed' ? <FailedScreen message={gate.message} onRetry={journal.retry} />
      : gate.step === 'locked' ? <LockScreen onUnlock={journal.unlock} onErase={journal.eraseForgotten} />
      : gate.step === 'unreadable' ? <UnreadableScreen recoverable={gate.recoverable} onRecover={journal.recover} onErase={journal.eraseForgotten} onRetry={journal.retry} />
      : !open && <View role="status" style={[styles.page, { flex: 1, justifyContent: 'center' }]}>
        <Text accessibilityRole="header" style={styles.title}>Lunea</Text>
        <ActivityIndicator color={colors.accent} /><Text style={styles.text}>Ouverture de votre journal…</Text>
      </View>}
    </SafeAreaView></View>
    <DialogHost concealed={concealed} />
  </SafeAreaProvider></ThemeContext.Provider>;
}

const makeShell = ({ colors }: Theme) => StyleSheet.create({
  // Lines stay readable on a wide screen.
  content: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  brand: { paddingHorizontal: 22, paddingVertical: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  wordmark: { color: colors.accent, fontSize: 28, fontWeight: '600', letterSpacing: -1.5 },
  navigation: { flexDirection: 'row', paddingHorizontal: 8, paddingVertical: 3, gap: 4, backgroundColor: colors.paper, borderTopWidth: 1, borderTopColor: colors.line },
  tab: { flex: 1, minHeight: 56, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, paddingVertical: 8, gap: 3 },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  tabLabel: { fontSize: 12, color: colors.muted, textAlign: 'center' },
});

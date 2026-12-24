import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { showDialog } from '../../platform/dialog';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { CustomField, Flow, JournalEntry, JournalRepository, RepositorySnapshot, Symptom, addDays, isCivilDate, localToday } from '../../contracts';
import { CycleRing } from '../insights/CycleRing';
import { DailyGuide } from '../insights/DailyGuide';
import { HealthPanel } from './HealthPanel';
import { matchesMeasure, measureId, measureKeys, prepareObservations } from './health';
import { analyzeCycles } from '../insights/analysis';
import { messageOf } from '../privacy/messages';
import { alone } from './alone';
import { differences, sameVersion } from './draft';
import { discardDraft, keepDraft, type KeptDraft } from './keptDraft';
import { Button, Card, Icon, Choice, Input, symptomLabels as labels, intensityLabels, pressedState, useTheme, type Theme } from '../../ui';

const flowLabels: Record<Flow, string> = { none: 'Absent', light: 'Léger', medium: 'Moyen', heavy: 'Abondant' };

function SectionToggle({ title, summary, expanded, onPress }: { title: string; summary: string; expanded: boolean; onPress: () => void }) {
  const theme = useTheme();
  const { styles } = theme;
  const local = React.useMemo(() => makeStyles(theme), [theme]);
  return <Pressable accessibilityRole="button" aria-expanded={expanded} onPress={onPress} style={({ pressed }) => [local.sectionToggle, pressed && { opacity: 0.65 }]}>
    <View style={{ flex: 1, gap: 4 }}><Text accessibilityRole="header" style={styles.subtitle}>{title}</Text><Text style={styles.muted}>{summary}</Text></View>
    <Text style={local.toggleLabel}>{expanded ? '−' : '+'}</Text>
  </Pressable>;
}

function parseNumberText(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function JournalScreen({ snapshot, repository, onChanged, initialDate, onDraftStateChange, footer, takeDraft, previousDay }: { footer?: React.ReactNode;
  /** Hands over, once, the draft found at opening. */
  takeDraft?: () => KeptDraft | null;
  /** Set when midnight passed during a draft: the day that was current when it started. */
  previousDay?: string; snapshot: RepositorySnapshot; repository: JournalRepository; onChanged: () => Promise<void>; initialDate?: string; onDraftStateChange?: (state: { dirty: boolean; busy: boolean }) => void }) {
  const theme = useTheme();
  const { colors, styles } = theme;
  const local = React.useMemo(() => makeStyles(theme), [theme]);
  const [found] = useState(() => takeDraft?.() ?? null);
  const [date, setDate] = useState(found?.date ?? initialDate ?? localToday());
  const [dateInput, setDateInput] = useState(date);
  const [draft, setDraft] = useState<Partial<JournalEntry>>(() => found?.draft ?? snapshot.entries.find(e => e.date === date) ?? {});
  /** Version of the day the draft started from. */
  const [base, setBase] = useState<Pick<JournalEntry, 'id' | 'updatedAt'> | undefined>(() => found ? found.base : snapshot.entries.find(e => e.date === date));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(!!found);
  const [restored, setRestored] = useState(!!found);
  const keyboardHost = useRef<View>(null);
  const insets = useSafeAreaInsets();
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  // Known before anything else can happen: the lock drops a journal without a draft.
  useLayoutEffect(() => { onDraftStateChange?.({ dirty, busy }); }, [dirty, busy, onDraftStateChange]);
  const [editingDate, setEditingDate] = useState(false);
  const [showSymptoms, setShowSymptoms] = useState(false);
  const [showHealth, setShowHealth] = useState(false);
  const [showFlow, setShowFlow] = useState(false);
  const [showFields, setShowFields] = useState(false);
  const [showFieldCreator, setShowFieldCreator] = useState(false);
  const [fieldLabel, setFieldLabel] = useState('');
  const [numberText, setNumberText] = useState<Record<string, string>>(found?.numberText ?? {});
  const [fieldType, setFieldType] = useState<CustomField['type']>('text');
  const keep = useRef<() => void>(() => undefined);
  keep.current = () => { if (dirty) keepDraft({ date, base: base && { id: base.id, updatedAt: base.updatedAt }, draft, numberText }); };
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => keep.current(), 400);
    return () => clearTimeout(timer);
  }, [dirty, date, base, draft, numberText]);
  useEffect(() => {
    if (!dirty) return;
    const hide = () => { if (document.visibilityState === 'hidden') keep.current(); };
    // Captured on the window, to come before the lock, which listens on the document.
    window.addEventListener('visibilitychange', hide, true);
    // Saved, given up or replaced. A page closed by the phone never gets here.
    return () => { window.removeEventListener('visibilitychange', hide, true); discardDraft(); };
  }, [dirty]);
  const existing = snapshot.entries.find(e => e.date === date);
  const conflict = dirty && !busy && !sameVersion(base, existing);
  // Without a draft to protect, simply follow what is saved. Only on a new reading: after a save that could not be read again, the previous one is stale.
  useEffect(() => { if (!dirty && !sameVersion(base, existing)) adopt(existing); }, [existing]);
  const activeFields = snapshot.customFields.filter(f => !f.archived && !matchesMeasure(f));
  const healthCount = measureKeys.filter(key => draft.customValues?.[measureId(key)] !== undefined).length;
  const symptomCount = Object.values(draft.symptoms ?? {}).filter(value => value !== undefined).length;
  const fieldCount = activeFields.filter(field => draft.customValues?.[field.id] !== undefined).length;
  const today = localToday();
  const analysis = React.useMemo(() => analyzeCycles(snapshot.entries.filter(entry => entry.date <= today), snapshot.settings.predictionsPaused), [snapshot, today]);
  const displayDate = new Date(`${date}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  function adopt(entry: JournalEntry | undefined) { setBase(entry); setDraft(entry ?? {}); setNumberText({}); setError(''); setDirty(false); setRestored(false); }
  function changeDraft(next: Partial<JournalEntry>) { if (busy) return; setDraft(next); setDirty(true); }
  function chooseDate(next: string) {
    if (busy) return;
    if (!isCivilDate(next)) { setError('Choisissez une date valide au format AAAA-MM-JJ.'); return; }
    if (next === date) { setEditingDate(false); return; }
    const apply = () => { setDate(next); setDateInput(next); adopt(snapshot.entries.find(e => e.date === next)); setEditingDate(false); };
    if (dirty) showDialog('Changer de journée ?', 'Les modifications de cette journée ne sont pas encore enregistrées.', [{ text: 'Rester', style: 'cancel' }, { text: 'Changer sans enregistrer', style: 'destructive', onPress: apply }]);
    else apply();
  }
  function moveDate(offset: number) {
    try { chooseDate(addDays(date, offset)); }
    catch { setError('Cette date est hors de la période prise en charge.'); }
  }
  function numberShown(id: string, value: unknown): string {
    const text = numberText[id];
    if (text !== undefined) {
      const parsed = parseNumberText(text);
      if (parsed === null ? value === undefined : parsed === value) return text;
    }
    return String(value ?? '');
  }
  async function save() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      if (!isCivilDate(date)) throw new Error('Choisissez une date valide au format AAAA-MM-JJ.');
      for (const field of activeFields) {
        const text = numberText[field.id]?.trim();
        if (field.type === 'number' && text && parseNumberText(text) === null) throw new Error(`Valeur numérique invalide pour « ${field.label} ».`);
      }
      const saved = await alone(async () => {
        const current = await repository.snapshot(), old = current.entries.find(e => e.date === date);
        if (!sameVersion(base, old)) return false;
        const now = new Date().toISOString();
        const { customValues, newFields } = prepareObservations(draft.customValues ?? {}, current.customFields, now);
        const entry: JournalEntry = { symptoms: {}, notes: '', ...draft, id: old?.id ?? crypto.randomUUID(), date, customValues, createdAt: old?.createdAt ?? now, updatedAt: now };
        await repository.saveEntry(entry, newFields);
        setBase(entry); setDraft(entry); setDirty(false); setRestored(false);
        return true;
      });
      await onChanged();
      // Otherwise the screen, now up to date, asks which version to keep.
      if (saved) showDialog('Journal enregistré', 'Votre saisie a été enregistrée sur cet appareil.');
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }
  async function addField() {
    if (busy || !fieldLabel.trim()) return;
    setBusy(true); setError('');
    try {
      const now = new Date().toISOString();
      await repository.upsertField({ id: crypto.randomUUID(), label: fieldLabel.trim(), type: fieldType, archived: false, createdAt: now, updatedAt: now });
      setFieldLabel(''); await onChanged(); setShowFieldCreator(false);
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }
  function deleteDay() {
    showDialog('Supprimer la journée ?', date, [{ text: 'Annuler', style: 'cancel' }, { text: 'Supprimer', style: 'destructive', onPress: () => {
      if (!existing) return;
      setBusy(true); setError('');
      void alone(async () => {
        const current = (await repository.snapshot()).entries.find(e => e.date === date);
        if (!sameVersion(base, current)) return false;
        await repository.deleteEntry(existing.id);
        adopt(undefined);
        return true;
      }).then(async deleted => {
        await onChanged();
        if (!deleted) showDialog('Journée non supprimée', 'Elle vient de changer dans une autre fenêtre. Vérifiez-la avant de la supprimer.');
      }).catch(e => setError(messageOf(e))).finally(() => setBusy(false));
    } }]);
  }

  return <View ref={keyboardHost} style={{ flex: 1 }} onLayout={event => {
    if (event.nativeEvent.layout.height > 0) keyboardHost.current?.measureInWindow((_x, y) => setKeyboardOffset(y));
  }}><KeyboardAvoidingView style={{ flex: 1 }} keyboardVerticalOffset={keyboardOffset + (Platform.OS === 'android' ? insets.top : 0)} behavior="padding">
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <View style={local.daySummary}>
        <View style={local.dateRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Jour précédent" disabled={busy} style={local.arrow} onPress={() => moveDate(-1)}>
            <Icon name="chevron-back" size={23} color={colors.accent} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Choisir une date. ${displayDate}`} aria-disabled={busy} aria-expanded={editingDate} disabled={busy}
            style={local.date} onPress={() => { setDateInput(date); setEditingDate(!editingDate); }}>
            <Text style={[styles.label, { flexShrink: 1, textAlign: 'center' }]}>{displayDate}</Text>
            <Icon name="chevron-down" size={16} color={colors.accent} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Jour suivant" disabled={busy} style={local.arrow} onPress={() => moveDate(1)}>
            <Icon name="chevron-forward" size={23} color={colors.accent} />
          </Pressable>
        </View>
        {date === today && !editingDate && <>
          {!snapshot.settings.periodFree && <CycleRing analysis={analysis} entries={snapshot.entries} today={today} />}
          <DailyGuide snapshot={snapshot} />
        </>}
        {date !== today && <Button title="Aujourd’hui" variant="secondary" disabled={busy} onPress={() => chooseDate(localToday())} />}
        {editingDate && <View style={{ gap: 12 }}><Input label="Date (AAAA-MM-JJ)" value={dateInput} onChangeText={setDateInput} /><Button title="Ouvrir cette date" disabled={busy} onPress={() => chooseDate(dateInput)} /></View>}
      </View>

      {snapshot.settings.periodFree && <SectionToggle title="Flux et spotting"
        summary={draft.flow !== undefined || draft.spotting !== undefined ? 'Observations présentes' : 'Facultatif en mode sans règles'}
        expanded={showFlow} onPress={() => setShowFlow(!showFlow)} />}
      {(!snapshot.settings.periodFree || showFlow) && <View style={{ gap: 12 }}>
        <View style={local.heading}>
          <Text accessibilityRole="header" style={styles.subtitle}>Flux</Text>
          {draft.flow === undefined ? <Text style={styles.muted}>Non renseigné</Text> :
            <Pressable accessibilityRole="button" disabled={busy} hitSlop={10} onPress={() => changeDraft({ ...draft, flow: undefined })}><Text style={local.toggleLabel}>Effacer le choix</Text></Pressable>}
        </View>
        <View style={styles.row}>{(Object.keys(flowLabels) as Flow[]).map((value, i) => {
          const selected = draft.flow === value;
          return <Pressable key={value} accessibilityRole="button" {...pressedState(selected)} aria-disabled={busy} disabled={busy}
            onPress={() => changeDraft({ ...draft, flow: value })}
            style={({ pressed }) => [local.level, selected && local.selected, pressed && { opacity: 0.65 }]}>
            <View style={{ height: 32, justifyContent: 'center' }}><Icon name={i ? 'water' : 'water-outline'} size={18 + i * 4}
              color={selected ? colors.onAccent : [colors.muted, '#ED97A6', '#DD547A', colors.accent][i]} /></View>
            <Text style={[local.levelLabel, selected && { color: colors.onAccent }]}>{flowLabels[value]}</Text>
          </Pressable>;
        })}</View>
        <Text style={styles.label}>Spotting · petites pertes</Text>
        <View style={styles.row}>{([true, false, undefined] as const).map((value, i) => <Choice key={i} title={['Oui', 'Non', 'Non renseigné'][i]} selected={draft.spotting === value} disabled={busy} onPress={() => changeDraft({ ...draft, spotting: value })} />)}</View>
      </View>}

      <Card><SectionToggle title="Votre ressenti" summary={`${symptomCount} sur 5 observations renseignées`} expanded={showSymptoms} onPress={() => setShowSymptoms(!showSymptoms)} />
        {showSymptoms && (Object.keys(labels) as Symptom[]).map(key => <View key={key} style={local.observation}>
          <Text style={styles.label}>{labels[key]}</Text>
          <View style={styles.row}>{[0, 1, 2, 3].map(value => <Choice key={value} title={intensityLabels[value]} selected={draft.symptoms?.[key] === value} disabled={busy} onPress={() => changeDraft({ ...draft, symptoms: { ...draft.symptoms, [key]: value } })} />)}</View>
          <Choice title="Non renseigné" selected={draft.symptoms?.[key] === undefined} disabled={busy} onPress={() => { const symptoms = { ...draft.symptoms }; delete symptoms[key]; changeDraft({ ...draft, symptoms }); }} />
        </View>)}
      </Card>

      <Card><SectionToggle title="Santé et habitudes"
        summary={healthCount ? `${healthCount} mesure${healthCount > 1 ? 's' : ''} du jour` : 'Sommeil, douleurs, fertilité et suivis spécifiques'}
        expanded={showHealth} onPress={() => setShowHealth(!showHealth)} />
        {showHealth && <HealthPanel values={draft.customValues ?? {}} fields={snapshot.customFields}
          disabled={busy} onChange={customValues => changeDraft({ ...draft, customValues })} />}
      </Card>

      <Card><Input label="Notes et impact sur le quotidien" value={draft.notes ?? ''} onChangeText={notes => changeDraft({ ...draft, notes })} multiline /></Card>

      <Card><SectionToggle title="Mes observations" summary={activeFields.length ? `${fieldCount} sur ${activeFields.length} champs personnels renseignés` : 'Ajoutez les observations qui comptent pour vous'} expanded={showFields} onPress={() => setShowFields(!showFields)} />
        {showFields && <>
          {activeFields.map(field => <View key={field.id} style={{ gap: 8 }}>{field.type === 'boolean' ? <>
            <Text style={styles.label}>{field.label}</Text><View style={styles.row}>{([true, false, undefined] as const).map((value, i) => <Choice key={i} title={['Oui', 'Non', 'Non renseigné'][i]} selected={draft.customValues?.[field.id] === value} disabled={busy} onPress={() => { const customValues = { ...draft.customValues }; if (value === undefined) delete customValues[field.id]; else customValues[field.id] = value; changeDraft({ ...draft, customValues }); }} />)}</View>
          </> : <Input label={field.label} keyboardType={field.type === 'number' ? 'decimal-pad' : 'default'} value={field.type === 'number' ? numberShown(field.id, draft.customValues?.[field.id]) : String(draft.customValues?.[field.id] ?? '')} onChangeText={value => {
            const customValues = { ...draft.customValues };
            if (field.type === 'number') {
              setNumberText(texts => ({ ...texts, [field.id]: value }));
              const parsed = parseNumberText(value);
              if (parsed === null) delete customValues[field.id]; else customValues[field.id] = parsed;
            } else if (!value) delete customValues[field.id]; else customValues[field.id] = value;
            changeDraft({ ...draft, customValues });
          }} />}</View>)}
          <Button title={showFieldCreator ? 'Fermer l’ajout de champ' : 'Ajouter un champ personnel'} variant="secondary" disabled={busy} onPress={() => setShowFieldCreator(!showFieldCreator)} />
          {showFieldCreator && <View style={{ gap: 12 }}><Input label="Nom du champ" value={fieldLabel} onChangeText={setFieldLabel} /><View style={styles.row}>{(['text', 'number', 'boolean'] as const).map((type, i) => <Choice key={type} title={['Texte', 'Nombre', 'Oui / Non'][i]} selected={fieldType === type} disabled={busy} onPress={() => setFieldType(type)} />)}</View><Button title="Créer le champ" disabled={busy || !fieldLabel.trim()} onPress={() => void addField()} /></View>}
        </>}
      </Card>
      {existing && <Button title="Supprimer cette journée" variant="secondary" disabled={busy} onPress={deleteDay} />}
      {footer}
    </ScrollView>
    <View style={local.footer}>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {dirty && !conflict && (restored || previousDay === date) && <Text role="status" style={styles.muted}>{restored
        ? `Saisie non enregistrée retrouvée pour le ${displayDate}. Vérifiez-la, puis enregistrez-la.`
        : `Le jour a changé : cette saisie concerne le ${displayDate}.`}</Text>}
      {conflict ? <>
        <View role="alert" style={{ gap: 4 }}>
          <Text style={styles.label}>{existing ? 'Cette journée a changé dans une autre fenêtre' : 'Cette journée a été supprimée dans une autre fenêtre'}</Text>
          <Text style={styles.muted}>{existing ? `Différences avec votre saisie : ${differences(draft, existing).join(', ') || 'aucune'}. Quelle version garder ?` : 'Votre saisie n’est pas enregistrée. Voulez-vous la garder ?'}</Text>
        </View>
        <Button title="Garder ma saisie" onPress={() => setBase(existing)} />
        <Button title={existing ? 'Prendre la version enregistrée' : 'Abandonner ma saisie'} variant="secondary" onPress={() => adopt(existing)} />
      </> : <Button title={busy ? 'Enregistrement…' : dirty ? 'Enregistrer les modifications' : existing ? 'Enregistrer à nouveau' : 'Enregistrer la journée'} disabled={busy} onPress={() => void save()} />}
    </View>
  </KeyboardAvoidingView></View>;
}

const makeStyles = ({ colors, styles }: Theme) => StyleSheet.create({
  daySummary: { gap: 2 },
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  date: { flexShrink: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5 },
  arrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' },
  level: { flexGrow: 1, flexBasis: 62, minWidth: '20%', paddingVertical: 11, gap: 5, alignItems: 'center', borderRadius: 20, backgroundColor: colors.accentSoft },
  levelLabel: { textAlign: 'center', fontSize: 13, fontWeight: '500', color: colors.ink },
  selected: { backgroundColor: colors.accent },
  sectionToggle: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center', minHeight: 52 },
  toggleLabel: { fontSize: 14, fontWeight: '600', color: colors.accent },
  observation: { gap: 10, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line },
  footer: { paddingHorizontal: 20, paddingVertical: 8, gap: 10, backgroundColor: colors.background },
});

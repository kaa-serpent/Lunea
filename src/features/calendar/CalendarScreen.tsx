import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { isCivilDate, localToday, type CalendarEvent, type Flow, type RepositorySnapshot } from '../../contracts';
import { calendarPhases, earlyEstimateNote } from '../insights/analysis';
import { phaseColors, phaseNames, phaseTints } from '../insights/ringGeometry';
import { Button, Card, Icon, Input, useTheme, type Theme } from '../../ui';
import { annualPlan } from './planning';
import { Planner } from './Planner';

const flowLabels: Record<Flow, string> = { none: 'Flux absent', light: 'Flux léger', medium: 'Flux moyen', heavy: 'Flux abondant' };
const flowMarks: Record<Flow, string> = { none: '○', light: '•', medium: '••', heavy: '•••' };
const weekdays = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const monthNames = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function dateLabel(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${monthNames[month - 1]} ${year}`;
}

export function CalendarScreen({ snapshot, onSelect, saveEvents }: { saveEvents: (events: CalendarEvent[]) => Promise<void>; snapshot: RepositorySnapshot; onSelect: (date: string) => void }) {
  const theme = useTheme();
  const { colors, styles, phaseInks } = theme;
  const calendar = React.useMemo(() => makeStyles(theme), [theme]);
  const today = localToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const [showHistory, setShowHistory] = useState(false);
  const valid = isCivilDate(`${month}-01`);
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const days = valid ? Array.from({ length: 31 }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`).filter(isCivilDate) : [];
  const offset = valid ? (new Date(`${month}-01T12:00:00Z`).getUTCDay() + 6) % 7 : 0;
  const slots: (string | null)[] = [...Array<null>(offset).fill(null), ...days];
  while (slots.length % 7) slots.push(null);
  const weeks = Array.from({ length: slots.length / 7 }, (_, i) => slots.slice(i * 7, i * 7 + 7));
  const byDate = new Map(snapshot.entries.map(entry => [entry.date, entry]));
  const entry = byDate.get(selected);
  const { periodFree, predictionsPaused } = snapshot.settings;
  const plan = React.useMemo(() => periodFree ? null : annualPlan(snapshot.entries, today, predictionsPaused),
    [snapshot.entries, periodFree, predictionsPaused, today]);
  const phases = React.useMemo(() => calendarPhases(snapshot.entries, today, !!plan?.reason || !plan),
    [snapshot.entries, plan, today]);
  const early = plan?.earlyEstimate;
  function possiblePeriod(date: string) {
    if (early) return !byDate.get(date)?.flow && date >= today && date >= early.start && date <= early.end;
    return !byDate.get(date)?.flow && plan?.windows.some(window => date >= window.start && date <= window.end);
  }
  function estimate(date: string) {
    const flow = byDate.get(date)?.flow;
    const phase = phases.get(date);
    // Recorded bleeding wins, and an explicit "none" rules out projected bleeding.
    if ((flow && flow !== 'none') || (flow === 'none' && phase === 0)) return undefined;
    return phase;
  }
  const selectedPhase = estimate(selected);
  const hasEstimates = days.some(date => estimate(date) !== undefined);
  function move(delta: number) {
    if (!valid) return;
    const index = (year - 1) * 12 + monthNumber - 1 + delta;
    if (index < 0 || index >= 9999 * 12) return;
    const next = `${String(Math.floor(index / 12) + 1).padStart(4, '0')}-${String(index % 12 + 1).padStart(2, '0')}`;
    setMonth(next);
    setSelected(`${next}-01`);
  }
  function changeMonth(value: string) {
    setMonth(value);
    if (isCivilDate(`${value}-01`)) setSelected(`${value}-01`);
  }
  function goToday() { setMonth(today.slice(0, 7)); setSelected(today); }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.page, { paddingHorizontal: 12 }]}>
    <View style={calendar.panel}>
      <View style={[calendar.navigation, calendar.inset]}>
        <Pressable accessibilityLabel="Mois précédent" accessibilityRole="button" style={calendar.arrow} disabled={!valid || month === '0001-01'} onPress={() => move(-1)}><Icon name="chevron-back" size={22} color={colors.accent} /></Pressable>
        <Text accessibilityRole="header" style={[styles.subtitle, { flex: 1, textAlign: 'center' }]}>{valid ? `${monthNames[monthNumber - 1]} ${year}` : 'Choisir un mois'}</Text>
        <Pressable accessibilityLabel="Mois suivant" accessibilityRole="button" style={calendar.arrow} disabled={!valid || month === '9999-12'} onPress={() => move(1)}><Icon name="chevron-forward" size={22} color={colors.accent} /></Pressable>
      </View>
      {valid && <View>
        <View style={calendar.week}>{weekdays.map((day, i) => <Text key={i} style={calendar.weekday} accessibilityElementsHidden importantForAccessibility="no">{day}</Text>)}</View>
        {weeks.map((week, row) => <View key={row} style={calendar.week}>{week.map((date, column) => {
          if (!date) return <View key={`empty-${column}`} style={calendar.empty} />;
          const observation = byDate.get(date);
          const phase = estimate(date);
          const backgroundColor = observation?.flow && observation.flow !== 'none' ? phaseColors[0] + '42'
            : phase !== undefined ? phaseTints[phase] : 'transparent';
          const hasEvent = snapshot.settings.events?.some(item => item.from <= date && date <= item.to);
          const active = selected === date;
          const current = date === today;
          return <Pressable key={date} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={`${dateLabel(date)}${hasEvent ? ', événement' : ''}${current ? ', aujourd’hui' : ''}. ${possiblePeriod(date) ? (early ? 'Début des règles très approximatif. ' : 'Règles possibles. ') : ''}${phase !== undefined ? `Estimation, ${phaseNames[phase]}. ` : ''}${observation ? `${observation.flow ? flowLabels[observation.flow] : 'Flux non renseigné'}. ${observation.spotting === true ? 'Spotting' : observation.spotting === false ? 'Pas de spotting' : 'Spotting non renseigné'}.` : 'Aucune saisie.'}`} onPress={() => setSelected(date)} style={({ pressed }) => [calendar.day, { backgroundColor }, active && calendar.selected, current && !active && calendar.today, pressed && { opacity: 0.65 }]}>
            <Text style={[calendar.number, active && { color: colors.accent, fontWeight: '700' }]}>{Number(date.slice(8))}</Text>
            <View style={calendar.marks}>{hasEvent && <Text style={calendar.other}>◆</Text>}<Text style={calendar.flow}>{observation?.flow ? flowMarks[observation.flow] : possiblePeriod(date) ? '≈' : ''}</Text>{observation?.spotting === true && <Text style={calendar.spotting}>S</Text>}{observation && !observation.flow && observation.spotting !== true && <Text style={calendar.other}>·</Text>}</View>
          </Pressable>;
        })}</View>)}
      </View>}
      {!valid && <Text style={styles.error}>Mois invalide. Utilisez AAAA-MM, entre 0001-01 et 9999-12.</Text>}
      {hasEstimates && <View style={[calendar.inset, calendar.legend]}>
        <Text style={styles.label}>Phases estimées</Text>
        <View style={calendar.keys}>{phaseNames.map((name, i) =>
          <View key={name} style={calendar.key}>
            <View style={[calendar.swatch, { backgroundColor: phaseColors[i] }]} />
            <Text style={[styles.muted, { color: phaseInks[i], fontWeight: '600' }]}>{name}</Text>
          </View>)}</View>
      </View>}
      {early ? <View style={[calendar.inset, calendar.legend]}>
        <Text style={[styles.label, { color: colors.accent }]}>≈ Début très approximatif des prochaines règles</Text>
        <Text style={styles.text}>Du {dateLabel(early.start)} au {dateLabel(early.end)}</Text>
        <Text style={styles.muted}>{earlyEstimateNote(early.cyclesUsed)}</Text>
      </View> : days.some(possiblePeriod) && <Text style={[styles.muted, calendar.inset]}>≈ Règles possibles, marge d’incertitude comprise</Text>}
      <View style={calendar.inset}><Button title="Aujourd’hui" variant="secondary" onPress={goToday} /></View>
      <Text style={[styles.muted, calendar.inset]}>○ Flux absent · • léger · •• moyen · ••• abondant{ '\n' }S Spotting     · Autre saisie{ '\n' }◆ Événement · Sans marque : aucune saisie</Text>
    </View>
    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>{dateLabel(selected)}{selected === today ? ' · aujourd’hui' : ''}</Text>
      {snapshot.settings.events?.filter(event => event.from <= selected && selected <= event.to).map(event =>
        <Text key={JSON.stringify(event)} style={styles.label}>{event.name}</Text>)}
      {possiblePeriod(selected) && <Text style={styles.muted}>{early ? 'Début des règles possible à cette date. Repère très approximatif.' : 'Règles possibles à cette date, même si la phase estimée diffère.'}</Text>}
      {selectedPhase !== undefined && <View style={calendar.key}>
        <View style={[calendar.swatch, { backgroundColor: phaseColors[selectedPhase] }]} />
        <Text style={[styles.label, { color: phaseInks[selectedPhase] }]}>{phaseNames[selectedPhase]} · estimation</Text>
      </View>}
      <Text style={styles.text}>{entry ? entry.flow ? flowLabels[entry.flow] : 'Flux non renseigné' : 'Aucune saisie pour cette date.'}</Text>
      {entry && <><Text style={styles.text}>{entry.spotting === true ? 'Spotting consigné' : entry.spotting === false ? 'Pas de spotting' : 'Spotting non renseigné'}</Text><Text style={styles.muted}>{Object.keys(entry.symptoms).length} symptôme(s) renseigné(s) · {Object.keys(entry.customValues).length} champ(s) personnalisé(s)</Text>{entry.notes ? <Text style={styles.text}>{entry.notes}</Text> : null}</>}
      <Button title={entry ? 'Consulter ou modifier ce jour' : 'Renseigner ce jour'} onPress={() => onSelect(selected)} />
    </Card>
    <Planner plan={plan} selected={selected} events={snapshot.settings.events ?? []} saveEvents={saveEvents} />
    <Button title={showHistory ? 'Masquer la recherche par mois' : 'Rechercher un ancien mois'} variant="secondary" onPress={() => setShowHistory(value => !value)} />
    {showHistory && <Input label="Mois (AAAA-MM)" value={month} onChangeText={changeMonth} />}
    <Text style={styles.muted}>{hasEstimates ? 'Les couleurs indiquent des phases approximatives. Ne pas utiliser comme contraception.' : 'Un jour sans saisie ne signifie pas une absence de symptômes.'}</Text>
  </ScrollView>;
}

const makeStyles = ({ colors, styles }: Theme) => StyleSheet.create({
  panel: { backgroundColor: colors.paper, borderRadius: 24, paddingVertical: 8, gap: 8 }, inset: { paddingHorizontal: 12 },
  navigation: { flexDirection: 'row', alignItems: 'center' }, arrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row' }, weekday: { flex: 1, textAlign: 'center', paddingVertical: 8, color: colors.muted, fontSize: 13, fontWeight: '600' },
  empty: { flex: 1, borderWidth: 1, borderColor: 'transparent' }, day: { flex: 1, minHeight: 52, borderWidth: 1, borderColor: 'transparent', borderRadius: 26, paddingVertical: 5, justifyContent: 'center', alignItems: 'center' },
  legend: { gap: 6, paddingVertical: 6 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  selected: { borderColor: colors.accent, borderWidth: 2 }, today: { borderColor: colors.muted }, number: { color: colors.ink, fontSize: 16 },
  marks: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 15 }, flow: { color: colors.accent, fontSize: 11, letterSpacing: -1 }, spotting: { color: colors.green, fontWeight: '700', fontSize: 10, marginLeft: 2 }, other: { color: colors.muted, fontWeight: '700', fontSize: 12 },
});


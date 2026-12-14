import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { addDays, daysBetween, type JournalEntry, type Symptom } from '../../contracts';
import { Icon, intensityLabels, useTheme, type Theme } from '../../ui';
import { phaseFrequency, type completedPeriods } from './analysis';
import { phaseColors, phaseNames, phaseTints } from './ringGeometry';

const dateLabel = (date: string) => date.slice(5).split('-').reverse().join('/');
const fullDate = (date: string) => new Date(date + 'T12:00:00Z').toLocaleDateString('fr-FR', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const daysLabel = (count: number) => count + (count === 1 ? ' jour' : ' jours');

// Large controls let users inspect adjacent readings even when the marks are close together.
function Selection({ unit, offset, limit, select, children }: {
  unit: 'Cycle' | 'Jour'; offset: number; limit: number; select: (offset: number) => void; children: React.ReactNode;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const chart = React.useMemo(() => makeStyles(theme), [theme]);
  function arrow(older: boolean) {
    const next = offset + (older ? 1 : -1);
    const disabled = next < 0 || next > limit;
    return <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
      accessibilityLabel={unit + (older ? ' précédent' : ' suivant')} onPress={() => select(next)}
      style={({ pressed }) => [chart.arrow, disabled && { opacity: 0.3 }, pressed && { backgroundColor: colors.accentSoft }]}>
      <Icon name={older ? 'chevron-back' : 'chevron-forward'} size={21} color={colors.accent} />
    </Pressable>;
  }
  return <View style={chart.row}>
    {arrow(true)}
    <View accessible accessibilityLiveRegion="polite" style={chart.selection}>{children}</View>
    {arrow(false)}
  </View>;
}

type Periods = ReturnType<typeof completedPeriods>;

export function PhaseComparison({ entries, periods, symptom }: {
  entries: JournalEntry[]; periods: Periods; symptom: Symptom;
}) {
  const theme = useTheme();
  const { styles, phaseInks } = theme;
  const chart = React.useMemo(() => makeStyles(theme), [theme]);
  const { counts, cycles } = React.useMemo(() => phaseFrequency(entries, periods, symptom), [entries, periods, symptom]);
  if (!cycles) return <Text style={styles.muted}>Pour comparer les phases, renseignez ce symptôme et le flux de chaque jour sur un cycle terminé.</Text>;
  return <>
    <Text style={styles.label}>Fréquence par phase · {cycles} {cycles === 1 ? 'cycle' : 'cycles'}</Text>
    {counts.map(({ recorded, present }, i) => {
      const percent = recorded ? Math.round(100 * present / recorded) : null;
      return <View key={i} style={{ gap: 6 }} accessible accessibilityLabel={phaseNames[i] + (recorded
        ? `: ${present} jours avec symptôme sur ${recorded} jours renseignés, ${percent} %` : ' : aucune saisie')}>
        <View style={chart.frequency}>
          <Text style={[styles.label, { color: phaseInks[i] }]}>{phaseNames[i]}</Text>
          <Text style={styles.muted}>{recorded ? `${present} / ${recorded} j · ${percent} %` : 'Aucune saisie'}</Text>
        </View>
        <View style={[chart.distribution, { backgroundColor: phaseTints[i] }]}>
          <View style={{ width: `${percent ?? 0}%`, backgroundColor: phaseColors[i], borderRadius: 6 }} />
        </View>
      </View>;
    })}
    <Text style={styles.muted}>Jours avec symptôme sur les jours renseignés. Les phases après les règles sont théoriques, avec une ovulation supposée 14 jours avant les règles suivantes. Seuls les cycles terminés avec flux complet et quatre phases distinctes sont comparés.</Text>
  </>;
}

export function CycleBars({ data, duration }: { data: { start: string; length: number; missingFlowDays?: number }[]; duration: 'cycles' | 'periods' }) {
  const theme = useTheme();
  const { colors, styles } = theme;
  const chart = React.useMemo(() => makeStyles(theme), [theme]);
  const [offset, setOffset] = useState(0);
  const { fontScale, width } = useWindowDimensions();
  const periods = duration === 'periods';
  if (!data.length) return <Text style={styles.muted}>Aucun cycle à comparer sur cette période.</Text>;
  const count = Math.max(1, Math.min(5, Math.floor((width - 40) / (52 * fontScale))));
  const last = data.length - 1;
  const selected = Math.min(last, offset);
  const cycle = data[last - selected];
  const end = data.length - Math.floor(selected / count) * count;
  const start = Math.max(0, end - count);
  const visible = data.slice(start, end);
  const max = data.reduce((longest, item) => Math.max(longest, item.length), 1);

  return <>
    <Selection unit="Cycle" select={setOffset} offset={selected} limit={last}>
      <Text style={chart.value}>{daysLabel(cycle.length)}</Text>
      <Text style={chart.detail}>{fullDate(cycle.start)} – {fullDate(addDays(cycle.start, cycle.length - 1))}</Text>
      {!!cycle.missingFlowDays && <Text style={chart.detail}>Flux inconnu · {daysLabel(cycle.missingFlowDays ?? 0)}</Text>}
    </Selection>
    <View style={chart.columns}>
      {visible.map((item, index) => {
        const active = item === cycle;
        const missing = !!item.missingFlowDays;
        const fill = missing ? colors.muted : active ? colors.accent : phaseColors[0] + '80';
        return <Pressable key={item.start} accessibilityRole="button" accessibilityState={{ selected: active }}
          accessibilityLabel={`${periods ? 'Règles' : 'Cycle'} du ${fullDate(item.start)}, ${daysLabel(item.length)}${missing ? ', flux incomplet' : ''}`}
          onPress={() => setOffset(last - start - index)}
          style={({ pressed }) => [chart.column, active && chart.activeColumn, pressed && { opacity: 0.7 }]}>
          <Text style={[styles.label, active && chart.accent]}>{item.length}{missing ? '*' : ''}</Text>
          <View style={chart.barArea}>
            <View style={[chart.bar, { height: item.length / max * 112, backgroundColor: fill }]} />
          </View>
          <Text style={[chart.caption, active && chart.accent]}>{dateLabel(item.start)}</Text>
        </Pressable>;
      })}
    </View>
    <Text style={chart.caption}>{periods ? 'Début des règles' : 'Début de chaque cycle'} · Durée en jours{visible.some(item => item.missingFlowDays) ? '\n* Flux non renseigné certains jours' : ''}</Text>
  </>;
}


const tones = ['#A8E7DD', phaseColors[2], '#116A64', '#624278'];
const span = 30;
const top = 14;
const step = 38;
const height = top * 2 + step * 3;

export function SymptomChart({ entries, today, symptom }: { entries: JournalEntry[]; today: string; symptom: Symptom }) {
  const theme = useTheme();
  const { colors, styles } = theme;
  const chart = React.useMemo(() => makeStyles(theme), [theme]);
  const [width, setWidth] = useState(0);
  const byDate = new Map<string, number>();
  const counts = [0, 0, 0, 0];
  let first = today;
  let latest = '';
  for (const { date, symptoms } of entries) {
    const intensity = symptoms[symptom];
    if (intensity === undefined || !Number.isInteger(intensity) || intensity < 0 || intensity > 3) continue;
    first = date < first ? date : first;
    latest = date > latest ? date : latest;
    byDate.set(date, intensity);
    counts[intensity]++;
  }
  const [selection, setSelection] = useState<number | null>(null);
  if (!latest) return <Text style={styles.muted}>Aucune intensité renseignée sur cette période.</Text>;

  // Every date in the oldest visible 30-day window remains inspectable.
  const limit = (Math.floor(daysBetween(first, today) / span) + 1) * span - 1;
  const offset = Math.min(selection ?? daysBetween(latest, today), limit);
  const page = Math.floor(offset / span) * span;
  const active = span - 1 - (offset - page);
  const dates = Array.from({ length: span }, (_, i) => addDays(today, i - span + 1 - page));
  const value = byDate.get(dates[active]);
  const dx = width / span;
  const x = (i: number) => (i + 0.5) * dx;
  const y = (level: number) => top + (3 - level) * step;

  return <>
    <Selection unit="Jour" select={setSelection} offset={offset} limit={limit}>
      <Text style={[chart.value, { color: colors.green }]}>{value === undefined ? 'Non renseignée' : intensityLabels[value]}</Text>
      <Text style={chart.detail}>{fullDate(dates[active])}</Text>
    </Selection>
    <View style={chart.row}>
      <View style={chart.scale}>{intensityLabels.map((_, level) =>
        <Text key={level} maxFontSizeMultiplier={1.5} style={[chart.tick, { top: y(level) - 11 }]}>{level}</Text>)}</View>
      <View style={{ flex: 1 }}>
        <Pressable onLayout={event => setWidth(event.nativeEvent.layout.width)}
          accessible accessibilityRole="image" accessibilityLabel={dates.flatMap(date => {
            const level = byDate.get(date);
            return level === undefined ? [] : [dateLabel(date) + ' ' + intensityLabels[level]];
          }).join('. ') || 'Aucune intensité renseignée sur ces 30 jours'}
          onPress={event => {
            if (!width) return;
            const index = Math.min(span - 1, Math.max(0, Math.floor(event.nativeEvent.locationX / dx)));
            const next = page + span - 1 - index;
            if (next >= 0 && next <= limit) setSelection(next);
          }} style={{ height }}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {intensityLabels.map((label, level) => <View key={label} style={[chart.grid, { top: y(level) }]} />)}
            {width > 0 && <>
              <View style={[chart.cursor, { left: x(active) - 7 }]} />
              {dates.map((date, i) => {
                const level = byDate.get(date);
                const previous = byDate.get(dates[i - 1]);
                if (level === undefined || previous === undefined) return null;
                const dy = y(level) - y(previous);
                const length = Math.hypot(dx, dy);
                return <View key={date} style={[chart.line, { left: x(i) - (dx + length) / 2,
                  top: y(level) - dy / 2 - 1.25, width: length, transform: [{ rotate: Math.atan2(dy, dx) + 'rad' }] }]} />;
              })}
              {dates.map((date, i) => {
                const level = byDate.get(date);
                if (level === undefined) return null;
                const radius = i === active ? 6 : 3.5;
                return <View key={date} style={[chart.dot, { left: x(i) - radius, top: y(level) - radius,
                  width: radius * 2, height: radius * 2, backgroundColor: tones[level], borderWidth: i === active ? 2 : 1 }]} />;
              })}
            </>}
          </View>
        </Pressable>
        <View style={chart.axis}>
          {[0, 14, span - 1].map(i => <Text style={chart.caption} key={i}>{dateLabel(dates[i])}</Text>)}
        </View>
      </View>
    </View>
    <Text style={chart.caption}>30 jours · Les interruptions indiquent les jours sans saisie.</Text>
    <View style={{ gap: 10 }}>
      <Text style={styles.label}>Sur la période choisie</Text>
      <Text style={styles.muted}>{daysLabel(byDate.size - counts[0])} avec symptôme · {daysLabel(byDate.size)} de suivi</Text>
      <View style={chart.distribution}>{counts.map((count, i) => count > 0 &&
        <View key={i} style={{ flex: count, backgroundColor: tones[i] }} />)}</View>
      <View style={chart.legend}>{intensityLabels.map((label, i) =>
        <View key={label} style={chart.key}>
          <View style={[chart.swatch, { backgroundColor: tones[i] }]} />
          <Text style={[chart.caption, { flexShrink: 1 }]}>{i} · {label}</Text>
          <Text style={styles.label}>{counts[i]} j</Text>
        </View>)}</View>
    </View>
  </>;
}

const makeStyles = ({ colors, styles }: Theme) => StyleSheet.create({
  frequency: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  arrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  selection: { flex: 1, alignItems: 'center', gap: 3 },
  value: { fontSize: 23, letterSpacing: -0.5, fontWeight: '600', color: colors.accent, textAlign: 'center' },
  detail: { ...styles.muted, textAlign: 'center' },
  caption: { fontSize: 13, lineHeight: 19, color: colors.muted },
  columns: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' },
  column: { flex: 1, maxWidth: 92, alignItems: 'center', gap: 7, paddingVertical: 9, borderRadius: 18 },
  activeColumn: { backgroundColor: colors.accentSoft },
  accent: { color: colors.accent, fontWeight: '700' },
  barArea: { height: 112, justifyContent: 'flex-end' },
  bar: { width: 24, borderRadius: 12 },
  scale: { width: 22, height },
  tick: { position: 'absolute', fontSize: 13, lineHeight: 22, color: colors.muted },
  grid: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.line },
  cursor: { position: 'absolute', width: 14, height, backgroundColor: colors.greenSoft, borderRadius: 8 },
  dot: { position: 'absolute', borderRadius: 6, borderColor: colors.background },
  line: { position: 'absolute', height: 2.5, backgroundColor: colors.green, borderRadius: 2 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  distribution: { height: 12, borderRadius: 6, overflow: 'hidden', flexDirection: 'row' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6, flexBasis: 142, flexGrow: 1 },
  swatch: { width: 10, height: 10, borderRadius: 4 },
});

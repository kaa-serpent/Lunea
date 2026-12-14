import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { localToday, type RepositorySnapshot } from '../../contracts';
import { Card, Icon, useTheme } from '../../ui';
import { fertilityPages, temperatureScale, type FertilityDay } from './fertility';

const shortDate = (date: string) => date.slice(5).split('-').reverse().join('/');
const fullDate = (date: string) => date.split('-').reverse().join('/');
const degrees = (value: number) => value.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 3 });
const graphHeight = 120;
const observed = (day: FertilityDay) => day.temperature !== undefined || !!day.lh || !!day.mucus;

function TemperaturePlot({ days, selected }: { days: FertilityDay[]; selected: number }) {
  const { colors, styles } = useTheme();
  const [width, setWidth] = useState(0);
  const scale = temperatureScale(days);
  if (!scale) return <Text style={styles.muted}>Aucune température sur cette période.</Text>;
  const x = (index: number) => (index + 0.5) * width / days.length;
  const y = (value: number) => (scale.max - value) * graphHeight / (scale.max - scale.min) + 10;

  // The text list below provides the exact value and date of every point.
  return <View style={chart.plot} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <View style={chart.axis}>
      <Text style={styles.muted}>{degrees(scale.max)}</Text>
      <Text style={styles.muted}>°C</Text>
      <Text style={styles.muted}>{degrees(scale.min)}</Text>
    </View>
    <View style={{ flex: 1 }}>
      <View style={{ height: graphHeight + 20 }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        {[0, 0.5, 1].map(tick => <View key={tick} style={[chart.grid, { top: 10 + tick * graphHeight, backgroundColor: colors.line }]} />)}
        {width > 0 && <>
          <View style={[chart.cursor, { left: x(selected) - 6, backgroundColor: colors.accentSoft }]} />
          {days.map(({ date, temperature }, index) => {
            const previous = days[index - 1]?.temperature;
            if (temperature === undefined || previous === undefined) return null;
            const dx = x(index) - x(index - 1);
            const dy = y(temperature) - y(previous);
            const length = Math.hypot(dx, dy);
            return <View key={date} style={[chart.line, { backgroundColor: colors.green, width: length,
              left: x(index) - (length + dx) / 2, top: y(temperature) - dy / 2 - 1,
              transform: [{ rotate: Math.atan2(dy, dx) + 'rad' }] }]} />;
          })}
          {days.map(({ date, temperature }, i) => {
            if (temperature === undefined) return null;
            const radius = selected === i ? 6 : 4;
            return <View key={date} style={[chart.dot, {
              backgroundColor: selected === i ? colors.accent : colors.green, borderColor: colors.background,
              top: y(temperature) - radius, left: x(i) - radius, width: radius * 2, height: radius * 2,
            }]} />;
          })}
        </>}
      </View>
      <View style={chart.dates}>
        <Text style={styles.muted}>{shortDate(days[0].date)}</Text>
        <Text style={styles.muted}>{shortDate(days[days.length - 1].date)}</Text>
      </View>
    </View>
  </View>;
}

export function FertilityChart({ snapshot }: { snapshot: RepositorySnapshot }) {
  const { colors, styles } = useTheme();
  const today = localToday();
  const pages = useMemo(() => fertilityPages(snapshot, today), [snapshot, today]);
  const [offset, setOffset] = useState(0);
  const [selection, setSelection] = useState('');
  const page = Math.min(offset, pages.length - 1);
  const days = pages[page];
  if (!days) return null;
  const readings = days.filter(observed);
  const active = readings.find(day => day.date === selection) ?? readings[readings.length - 1];
  const navigate = (older: boolean) => {
    const next = page + (older ? 1 : -1);
    const disabled = next < 0 || next >= pages.length;
    return <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
      accessibilityLabel={older ? 'Période précédente avec observations' : 'Période suivante avec observations'}
      style={({ pressed }) => [chart.arrow, { opacity: disabled ? 0.3 : pressed ? 0.6 : 1 }]}
      onPress={() => { setOffset(next); setSelection(''); }}>
      <Icon name={older ? 'chevron-back' : 'chevron-forward'} size={22} color={colors.accent} />
    </Pressable>;
  };
  return <Card>
    <Text style={styles.subtitle} accessibilityRole="header">Signes de fertilité</Text>
    <View style={chart.navigation}>
      {navigate(true)}
      <Text style={[styles.label, { flex: 1, textAlign: 'center' }]} accessibilityLiveRegion="polite">
        {fullDate(days[0].date)} – {fullDate(days[days.length - 1].date)}
      </Text>
      {navigate(false)}
    </View>
    <Text style={styles.label}>Température basale</Text>
    <TemperaturePlot days={days} selected={days.indexOf(active)} />
    <Text style={styles.muted}>{days.some(day => day.temperature !== undefined) && 'Sélectionnez une date pour la situer sur la courbe. '}Un tiret indique une observation manquante.</Text>
    <View style={{ gap: 4 }}>
      {readings.map(day => {
        const selected = day === active;
        const temperature = day.temperature === undefined ? '—' : degrees(day.temperature) + ' °C';
        return <Pressable key={day.date} accessibilityRole="button" accessibilityState={{ selected }}
          accessibilityLabel={`${fullDate(day.date)}, température ${day.temperature === undefined ? 'non renseignée' : temperature}, test LH ${day.lh ?? 'non renseigné'}, glaire cervicale ${day.mucus ?? 'non renseignée'}`}
          onPress={() => setSelection(day.date)}
          style={({ pressed }) => [chart.reading, { backgroundColor: selected ? colors.accentSoft : colors.paper, opacity: pressed ? 0.65 : 1 }]}>
          <Text style={[styles.label, { color: selected ? colors.accent : colors.ink }]}>{shortDate(day.date)} · {temperature}</Text>
          <Text style={styles.text}>LH {day.lh ?? '—'} · Glaire {day.mucus ?? '—'}</Text>
        </Pressable>;
      })}
    </View>
    <Text style={styles.muted}>Ces relevés ne confirment pas une ovulation. Ne les utilisez pas comme moyen de contraception.</Text>
  </Card>;
}

const chart = StyleSheet.create({
  navigation: { flexDirection: 'row', alignItems: 'center' },
  arrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  reading: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, minHeight: 48, gap: 2 },
  plot: { flexDirection: 'row', gap: 8 },
  axis: { height: graphHeight + 20, justifyContent: 'space-between' },
  grid: { position: 'absolute', height: 1, left: 0, right: 0 },
  line: { position: 'absolute', height: 2, borderRadius: 2 },
  dot: { position: 'absolute', borderRadius: 6, borderWidth: 1 },
  cursor: { position: 'absolute', width: 12, borderRadius: 6, top: 0, bottom: 0 },
  dates: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
});

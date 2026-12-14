import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { addDays, daysBetween, type JournalEntry } from '../../contracts';
import { Icon, useTheme, type Theme } from '../../ui';
import { bandColor, datePositions, phaseColors, phaseTints, phaseNames, polar, type Segments } from './ringGeometry';
import { earlyEstimateNote, cycleSegments, phaseDates, type CycleAnalysis } from './analysis';

const phases = {
  Règles: 'Le premier jour des règles marque le début du cycle et de la phase folliculaire.',
  Folliculaire: 'Pendant la phase folliculaire, un follicule mûrit dans l’ovaire. Le décompte en orange commence au premier jour sans flux, réel ou estimé, pour éviter de compter les règles deux fois.',
  Ovulation: 'L’ovaire libère un ovule. Le repère théorique se situe 14 jours avant les prochaines règles estimées. L’ovulation réelle peut varier.',
  Lutéale: 'La phase lutéale suit l’ovulation et se termine au début des règles suivantes.',
} as const;
type Phase = keyof typeof phases;

function shortDate(date: string) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

// Native views support linear and radial gradients, but not angular gradients.
// A clipped, memoized band keeps the sweep smooth without a new native module.
const Band = React.memo(function Band({ segments, size }: { segments: Segments; size: number }) {
  const { colors } = useTheme();
  const radius = size / 2;
  const thickness = Math.round(size * 0.125);
  const count = 240;
  const strip = Math.ceil(Math.PI * size / count) + 1;
  return <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} accessible={false}>
    {Array.from({ length: count }, (_, i) => {
      const turn = i / count;
      return <View key={i} style={{ position: 'absolute', top: -1, left: radius - strip / 2,
        width: strip, height: thickness + 4, backgroundColor: bandColor(segments, turn),
        transformOrigin: [strip / 2, radius + 1, 0], transform: [{ rotate: `${turn * 360}deg` }] }} />;
    })}
    {segments.map(segment => <View key={segment.date} style={{
      position: 'absolute', width: 1.5, height: thickness + 2, left: radius - 0.75, top: 0,
      backgroundColor: colors.background, transformOrigin: [0.75, radius, 0],
      transform: [{ rotate: `${segment.offset * 360}deg` }],
    }} />)}
    <View style={{ position: 'absolute', inset: thickness, borderRadius: radius, backgroundColor: colors.background }} />
  </View>;
});


export function CycleRing({ analysis, entries, today, detailed = false }: {
  analysis: CycleAnalysis; entries: JournalEntry[]; today: string; detailed?: boolean;
}) {
  const theme = useTheme();
  const { colors, styles, phaseInks } = theme;
  const ring = React.useMemo(() => makeStyles(theme), [theme]);
  const [selected, setSelected] = useState<Phase | null>(null);
  const { fontScale, width } = useWindowDimensions();
  const size = Math.max(168, Math.min(detailed ? 248 : 220, width - 120));
  const start = analysis.starts.at(-1);
  const day = start ? daysBetween(start, today) + 1 : 0;
  const { prediction, predictionReason } = analysis;
  const next = prediction ?? analysis.earlyEstimate;
  const current = next && next.end >= today && day <= 90 ? next : null;
  const early = current && analysis.earlyEstimate;
  const segments = React.useMemo(() => cycleSegments(entries, analysis, today), [entries, analysis, today]);
  const dates = !segments && start && day <= 90 ? phaseDates(entries, start, today) : null;
  const large = fontScale > 1.05 || size < 210;
  const estimate = current && <View style={ring.center}>
    <Text style={styles.muted}>{early ? 'Règles possibles' : current.estimated < today ? 'Date prévue' : 'Règles estimées'}</Text>
    <Text style={ring.date}>{early ? '≈ ' : ''}{shortDate(current.estimated)}</Text>
  </View>;
  const positions = segments ? datePositions(segments, size, width - 40) : [];
  function label(name: Phase, index: number) {
    const color = phaseInks[index];
    const expanded = name === selected;
    const days = segments?.[index].days;
    return <Pressable key={name} accessibilityRole="button" accessibilityState={{ expanded }}
      onPress={() => setSelected(expanded ? null : name)} style={[ring.phase, fontScale > 1.3 && { width: '100%' }, { backgroundColor: phaseTints[index], borderColor: expanded ? color : 'transparent' }]}>
      <View style={[ring.swatch, { backgroundColor: phaseColors[index] }]} />
      <Text style={{ color, fontSize: 14, fontWeight: expanded ? '800' : '600', flexShrink: 1 }}>
        {name}{days ? `${large ? '\n' : ' · '}${days} j` : ''}
      </Text>
    </Pressable>;
  }
  return <View style={ring.center}>
    <View style={[ring.center, { width: size, height: size, marginVertical: segments ? 30 : 12 }]} pointerEvents="none">
      {segments ? <Band size={size} segments={segments} /> :
        <Image source={require('../../../assets/cycle.png')} style={{ width: size, height: size, position: 'absolute', opacity: 0.35 }} accessible={false} />}
      {segments?.map((segment, i) => {
        const pos = positions[i];
        const mid = polar(segment.offset + segment.fraction / 2, size * 0.4375);
        const title = i === 1 ? 'Fin du flux' : phaseNames[i];
        return <React.Fragment key={segment.date}>
          <Text style={[ring.marker, { left: size / 2 + pos.x - 27, top: size / 2 + pos.y - 10 }, i === 0 && ring.start]}
            maxFontSizeMultiplier={1.1} accessibilityLabel={`${title}, ${segment.estimated ? 'date théorique, ' : ''}${shortDate(segment.date)}`}>
            {segment.estimated ? '≈' : ''}{segment.date.slice(5).split('-').reverse().join('/')}
          </Text>
          {segment.fraction * Math.PI * size * 0.875 >= (segment.days < 10 ? 18 : 32) &&
            <Text accessible={false} importantForAccessibility="no" maxFontSizeMultiplier={1.05}
              style={[ring.duration, { left: size / 2 + mid.x - 20, top: size / 2 + mid.y - 9, color: i === 0 ? 'white' : '#302337' }]}>
              {segment.days} j
            </Text>}
        </React.Fragment>;
      })}
      {(!start || day > 90 || (detailed && !segments && !current)) &&
        <><Icon name="moon-outline" color={colors.accent} size={26} /><Text style={styles.label} maxFontSizeMultiplier={1.4}>Mon cycle</Text></>}
      {!large && estimate}
      {!detailed && day > 0 && day <= 90 && <Text style={styles.muted} maxFontSizeMultiplier={1.2}>Jour {day} du cycle</Text>}
      {detailed && segments && <Text style={styles.muted} maxFontSizeMultiplier={1.1}>Cycle estimé · {segments.reduce((sum, s) => sum + s.days, 0)} j</Text>}
      {!large && !current && dates && <Text style={styles.muted}>depuis le {shortDate(dates.start)}</Text>}
    </View>
    <View style={ring.labels}>{phaseNames.map(label)}</View>
    {large && estimate}
    {dates?.afterPeriod && <Text style={ring.caption}>Règles · {shortDate(dates.start)} au {shortDate(addDays(dates.afterPeriod, -1))} · {daysBetween(dates.start, dates.afterPeriod)} j</Text>}
    {selected && <Text style={[ring.caption, { color: phaseInks[phaseNames.indexOf(selected)] }]}>{phases[selected]}</Text>}
    {!early && <Text style={ring.caption}>{segments ? '≈ Dates théoriques · Ne pas utiliser comme contraception' : 'Schéma indicatif · Durées indisponibles'}</Text>}
    {early ? <>
      <Text style={[ring.caption, { color: colors.accent, fontWeight: '700' }]}>Début très approximatif · du {shortDate(early.start)} au {shortDate(early.end)}</Text>
      <Text style={ring.caption}>{earlyEstimateNote(early.cyclesUsed)}</Text>
    </> : current ? <Text style={ring.caption}>Du {shortDate(current.start)} au {shortDate(current.end)} · {current.cyclesUsed} cycles</Text> :
      <Text style={ring.caption}>{next ? (next.end < today ? 'La période estimée est passée.' : 'Estimation indisponible.') :
        predictionReason === 'paused' ? 'Prévisions en pause' :
        'Notez le premier jour de vos règles pour obtenir une première estimation.'}</Text>}
    {detailed && start && day <= 90 && <Observations entries={entries} start={start} days={day} />}
    {day > 90 && <Text style={ring.caption}>Dernier début de règles il y a plus de 90 jours.</Text>}
  </View>;
}

function Observations({ entries, start, days }: { entries: JournalEntry[]; start: string; days: number }) {
  const theme = useTheme();
  const ring = React.useMemo(() => makeStyles(theme), [theme]);
  const byDate = new Map(entries.map(entry => [entry.date, entry]));
  const records = Array.from({ length: days }, (_, i) => byDate.get(addDays(start, i)));
  const missing = records.filter(entry => entry?.flow === undefined).length;
  const absent = records.filter(entry => entry?.flow === 'none').length;
  const spotting = records.flatMap((entry, i) => entry?.spotting ? ['J' + (i + 1)] : []);
  return <View style={{ gap: 6, marginTop: 10 }}>
    <Text style={ring.caption}>Depuis le {shortDate(start)} · Règles {days - missing - absent} j · Flux absent {absent} j</Text>
    {!!missing && <Text style={ring.caption}>Flux inconnu · {missing} j</Text>}
    {!!spotting.length && <Text style={ring.caption}>Spotting · {spotting.join(', ')}</Text>}
    {byDate.get(addDays(start, -1))?.flow === undefined && <Text style={ring.caption}>Début incertain, le flux de la veille est inconnu.</Text>}
  </View>;
}

const makeStyles = ({ colors, styles }: Theme) => StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: 3 },
  labels: { width: '100%', maxWidth: 400, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4 },
  phase: { width: '49%', minHeight: 48, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 6, borderRadius: 24, borderWidth: 1 },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  marker: { position: 'absolute', textAlign: 'center', width: 54, lineHeight: 20, fontSize: 12, fontWeight: '600', color: colors.ink, fontVariant: ['tabular-nums'] },
  start: { color: colors.accent, fontWeight: '800' },
  duration: { position: 'absolute', width: 40, lineHeight: 18, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  date: { fontSize: 21, fontWeight: '600', color: colors.accent },
  caption: { ...styles.muted, textAlign: 'center' },
});

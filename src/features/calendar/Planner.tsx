import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { addDays, isCivilDate } from '../../contracts';
import { Button, Card, Choice, Input, useTheme } from '../../ui';
import { checkEvent, type annualPlan } from './planning';

type Plan = ReturnType<typeof annualPlan>;
const short = (date: string) => date.split('-').reverse().join('/');
const range = ({ start, end }: Plan['windows'][number]) =>
  start === end ? short(start) : short(start) + ' – ' + short(end);
const unavailable = {
  paused: 'Prévisions en pause dans les réglages.',
  insufficient: 'Le calendrier sur 12 mois et le simulateur de séjour nécessitent trois cycles complets.',
  incomplete: 'Des jours de flux manquent. Complétez le journal pour retrouver les projections sur 12 mois.',
  expired: 'La dernière estimation est dépassée. Vérifiez le dernier début de règles dans votre journal.',
};

function EventCheck({ plan, selected }: { plan: Plan; selected: string }) {
  const { styles } = useTheme();
  const [from, setFrom] = useState(selected);
  const [to, setTo] = useState(selected);
  const windows = checkEvent(plan, from, to);
  return <View style={{ gap: 12 }}>
    <Text style={styles.label}>Vacances ou événement</Text>
    <Text style={styles.muted}>Du {short(plan.today)} au {short(plan.limit)}. Simulation temporaire, sans enregistrement.</Text>
    <Text style={styles.label}>Utiliser le {short(selected)}</Text>
    <View style={styles.row}>
      <Choice title="Comme début" selected={from === selected} onPress={() => setFrom(selected)} />
      <Choice title="Comme fin" selected={to === selected} onPress={() => setTo(selected)} />
    </View>
    <Input label="Début (AAAA-MM-JJ)" value={from} onChangeText={setFrom} />
    <View style={styles.row}>{[1, 3, 7, 14].map(days => {
      const end = isCivilDate(from) && from >= plan.today && from <= plan.limit ? addDays(from, days - 1) : '';
      return <Choice key={days} title={days + (days === 1 ? ' jour' : ' jours')} selected={!!end && to === end}
        disabled={!end || end > plan.limit} onPress={() => setTo(end)} />;
    })}</View>
    <Input label="Fin incluse (AAAA-MM-JJ)" value={to} onChangeText={setTo} />
    <Text accessibilityLiveRegion="polite" style={windows ? styles.text : styles.error}>
      {!windows ? 'Vérifiez les dates et leur ordre dans les 12 mois proposés.'
        : windows.length ? 'Règles possibles sur cette période. Fenêtres concernées :\n' + windows.map(range).join('\n')
        : 'Aucun chevauchement estimé. Les dates réelles peuvent varier.'}
    </Text>
  </View>;
}

export function Planner({ plan, selected }: { plan: Plan; selected: string }) {
  const { colors, styles } = useTheme();
  const [showYear, setShowYear] = useState(false);
  const [showEvent, setShowEvent] = useState(false);
  const { lengths, reason } = plan;
  const recent = lengths.slice(-3);
  const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
  const date = selected >= plan.today && selected <= plan.limit ? selected : plan.today;
  return <Card>
    <Text accessibilityRole="header" style={styles.subtitle}>Mes 12 prochains mois</Text>
    {reason ? <Text style={styles.muted}>{unavailable[reason]}</Text> : <>
      <Text style={styles.muted}>Règles possibles, durée comprise. La marge augmente avec le temps. Les fenêtres qui se touchent sont regroupées. Ne pas utiliser comme contraception.</Text>
      <Button title={showEvent ? 'Fermer le simulateur' : 'Préparer un séjour ou un événement'} onPress={() => setShowEvent(!showEvent)} />
      {showEvent && <EventCheck plan={plan} selected={date} />}
      <Button variant="secondary" title={showYear ? 'Masquer les estimations' : 'Voir les périodes estimées'} onPress={() => setShowYear(!showYear)} />
      {showYear && <View style={{ gap: 8 }}>
        <Text style={styles.muted}>Jusqu’au {short(plan.limit)} · {lengths.length} cycles complets</Text>
        {plan.windows.map(window => <View key={window.start} style={[styles.row, { alignItems: 'center' }]}>
          <View style={{ backgroundColor: colors.accent, width: 10, height: 10, borderRadius: 5 }} />
          <Text style={[styles.label, { flexShrink: 1 }]}>{range(window)}</Text>
        </View>)}
      </View>}
    </>}
    {lengths.length >= 3 && <>
      <Text accessibilityRole="header" style={styles.label}>Variations de durée</Text>
      <Text style={styles.text}>Trois derniers cycles complets : {recent.join(' · ')} jours.</Text>
      <Text style={styles.muted}>Écart entre le plus court et le plus long : {spread(recent)} j
        {lengths.length >= 6 ? ' contre ' + spread(lengths.slice(-6, -3)) + ' j pour les trois précédents' : ''}. Les cycles incomplets sont exclus. Ces écarts ne constituent pas un diagnostic.</Text>
    </>}
  </Card>;
}

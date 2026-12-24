import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { showDialog } from '../../platform/dialog';
import { addDays, isCivilDate, localToday, type CalendarEvent } from '../../contracts';
import { Button, Card, Choice, Input, useTheme } from '../../ui';
import { checkEvent, type annualPlan } from './planning';

type Plan = ReturnType<typeof annualPlan>;
const short = (date: string) => date.split('-').reverse().join('/');
const range = ({ start, end }: Plan['windows'][number]) =>
  start === end ? short(start) : short(start) + ' – ' + short(end);
const unavailable = {
  paused: 'Prévisions en pause dans les réglages.',
  insufficient: 'Pour estimer les règles sur douze mois, renseignez trois cycles complets.',
  incomplete: 'Des jours de flux manquent. Complétez le journal pour retrouver les projections sur 12 mois.',
  expired: 'La dernière estimation est dépassée. Vérifiez le dernier début de règles dans votre journal.',
};

type EventProps = {
  plan: Plan | null;
  selected: string;
  events: CalendarEvent[];
  saveEvents: (events: CalendarEvent[]) => Promise<void>;
};

function EventCheck({ plan, selected, events, saveEvents }: EventProps) {
  const { styles } = useTheme();
  const [from, setFrom] = useState(selected);
  const [to, setTo] = useState(selected);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const windows = plan && checkEvent(plan, from, to);
  const valid = isCivilDate(from) && isCivilDate(to) && to >= from;
  async function add() {
    const title = name.trim();
    if (!title || !valid || busy) return;
    if (events.some(e => e.name === title && e.from === from && e.to === to))
      return showDialog('Cet événement existe déjà.');
    setBusy(true);
    try {
      await saveEvents([...events, { name: title, from, to }]);
      setName('');
      showDialog('Événement enregistré');
    } catch { showDialog('Impossible d’enregistrer cet événement.'); }
    finally { setBusy(false); }
  }
  return <View style={{ gap: 12 }}>
    <Text style={styles.label}>Vacances ou événement</Text>
    <Text style={styles.muted}>Vous pouvez tester les dates sans les enregistrer. Les événements enregistrés restent dans votre journal chiffré.</Text>
    <Text style={styles.label}>Utiliser le {short(selected)}</Text>
    <View style={styles.row}>
      <Choice title="Comme début" selected={from === selected} onPress={() => setFrom(selected)} />
      <Choice title="Comme fin" selected={to === selected} onPress={() => setTo(selected)} />
    </View>
    <Input label="Début (AAAA-MM-JJ)" value={from} onChangeText={setFrom} />
    <View style={styles.row}>{[1, 3, 7, 14].map(days => {
      const end = isCivilDate(from) && from <= '9999-12-18' ? addDays(from, days - 1) : '';
      return <Choice key={days} title={days + (days === 1 ? ' jour' : ' jours')} selected={!!end && to === end}
        disabled={!end} onPress={() => setTo(end)} />;
    })}</View>
    <Input label="Fin incluse (AAAA-MM-JJ)" value={to} onChangeText={setTo} />
    <Text accessibilityLiveRegion="polite" style={valid ? styles.text : styles.error}>
      {!valid ? 'Vérifiez les dates et leur ordre.' : !windows ? 'Aucune projection disponible pour ces dates.'
        : windows.length ? 'Règles possibles sur cette période. Fenêtres concernées :\n' + windows.map(range).join('\n')
        : 'Aucun chevauchement estimé. Les dates réelles peuvent varier.'}
    </Text>
    <Input label="Nom de l’événement (80 caractères maximum)" value={name} onChangeText={value => setName(value.slice(0, 80))} />
    <Button title="Enregistrer dans le calendrier" disabled={busy || !valid || !name.trim()} onPress={() => void add()} />
  </View>;
}

export function Planner({ plan, selected, events, saveEvents }: EventProps) {
  const { colors, styles } = useTheme();
  const [showYear, setShowYear] = useState(false);
  const [showEvent, setShowEvent] = useState(false);
  const { lengths, reason } = plan ?? { lengths: [], reason: null };
  const recent = lengths.slice(-3);
  const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
  const [busy, setBusy] = useState(false);
  const remove = (event: CalendarEvent) => showDialog('Supprimer cet événement ?', event.name, [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Supprimer', style: 'destructive', onPress: () => {
      setBusy(true);
      void saveEvents(events.filter(item => item !== event))
        .catch(() => showDialog('Suppression impossible')).finally(() => setBusy(false));
    } },
  ]);
  return <>
    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Mes événements</Text>
      <Button title={showEvent ? 'Fermer' : 'Préparer un séjour ou un événement'} onPress={() => setShowEvent(!showEvent)} />
      {showEvent && <EventCheck plan={plan} selected={selected || localToday()} events={events} saveEvents={saveEvents} />}
      {!showEvent && [...events].sort((a, b) => a.from.localeCompare(b.from)).map(event => {
        const overlaps = plan && checkEvent(plan, event.from, event.to);
        return <View style={{ gap: 6 }} key={JSON.stringify(event)}>
          <Text style={styles.label}>{event.name}</Text>
          <Text style={styles.muted}>{short(event.from)} – {short(event.to)}</Text>
          {!!overlaps?.length && <Text style={styles.muted}>Règles possibles sur cette période</Text>}
          <Button title="Supprimer" accessibilityLabel={'Supprimer ' + event.name} disabled={busy} variant="secondary" onPress={() => remove(event)} />
        </View>;
      })}
    </Card>
    {plan && <Card>
    <Text accessibilityRole="header" style={styles.subtitle}>Mes 12 prochains mois</Text>
    {reason ? <Text style={styles.muted}>{unavailable[reason]}</Text> : <>
      <Text style={styles.muted}>Règles possibles, durée comprise. La marge augmente avec le temps. Les fenêtres qui se touchent sont regroupées. Ne pas utiliser comme contraception.</Text>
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
    </Card>}
  </>;
}

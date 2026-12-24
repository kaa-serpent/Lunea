import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import type { RepositorySnapshot } from '../../contracts';
import { showDialog } from '../../platform/dialog';
import { files } from '../../platform/files';
import { Button, useTheme } from '../../ui';
import { remindersCalendar } from './calendar';
import { SCHEDULE_DAYS } from './due';
import { disableNotifications, enableNotifications } from './index';
import { notificationState, type NotificationState } from './notifications';

/** How reminders reach the person outside Lunea: the calendar everywhere, notifications where the browser can. */
export function ReminderDelivery({ snapshot: { settings, entries }, busy }: { snapshot: RepositorySnapshot; busy: boolean }) {
  const { styles } = useTheme();
  const [state, setState] = useState<NotificationState>('unsupported');
  const [working, setWorking] = useState(false);
  useEffect(() => {
    let mounted = true;
    void notificationState().then(next => { if (mounted) setState(next); });
    return () => { mounted = false; };
  }, []);
  const run = async (action: () => Promise<void>) => {
    setWorking(true);
    try { await action(); } catch { showDialog('Une erreur est survenue', 'Veuillez réessayer.'); } finally { setWorking(false); }
  };
  const exportCalendar = () => run(async () => {
    const content = remindersCalendar(settings, entries);
    if (!content) { showDialog('Aucun rappel à ajouter', 'Activez d’abord un rappel. Les petits mots doux ne vont pas dans le calendrier.'); return; }
    if (await files.save('rappels.ics', 'text/calendar', content) === 'downloaded')
      showDialog('Fichier préparé', 'Ouvrez « rappels.ics » dans vos téléchargements, puis ajoutez les événements à votre calendrier.');
  });
  const enable = () => run(async () => {
    const result = await enableNotifications();
    setState(await notificationState());
    if (result === 'denied') showDialog('Notifications non autorisées', 'Vos rappels s’afficheront à l’ouverture de Lunea.');
    if (result === 'refused') showDialog('Notifications indisponibles', 'Votre navigateur les réserve en général aux apps installées sur l’écran d’accueil. Vos rappels s’afficheront à l’ouverture de Lunea.');
  });
  const disable = () => run(async () => {
    try { await disableNotifications(); } finally { setState(await notificationState()); }
  });
  return <>
    <Text accessibilityRole="header" style={styles.label}>Dans le calendrier du téléphone</Text>
    <Text style={styles.muted}>Pour une pilule ou un traitement, c’est le moyen à privilégier : votre calendrier vous alerte même si Lunea est fermée. Chaque événement s’appelle simplement « Rappel ».</Text>
    <Text style={styles.muted}>Le calendrier garde une copie. Si vous modifiez ou supprimez un rappel dans Lunea, ou si une prévision change, rien ne change dans le calendrier : supprimez-y l’ancien événement, puis ajoutez le nouveau.</Text>
    <Button title="Ajouter au calendrier" variant="secondary" disabled={busy || working} onPress={() => void exportCalendar()} />
    {state !== 'unsupported' && <>
      <Text accessibilityRole="header" style={styles.label}>Notifications approximatives</Text>
      <Text style={styles.muted}>Le navigateur choisit l’heure : un rappel peut arriver avec plusieurs heures de retard ou ne pas arriver du tout. Ne comptez pas dessus pour une pilule ou un traitement. Elles s’arrêtent si vous n’ouvrez pas Lunea pendant {SCHEDULE_DAYS} jours.</Text>
      {state === 'denied' ? <Text style={styles.muted}>Les notifications de Lunea sont bloquées dans les réglages du navigateur.</Text>
        : <Button variant="secondary" disabled={busy || working} title={state === 'on' ? 'Arrêter les notifications' : 'Essayer les notifications'}
          onPress={() => void (state === 'on' ? disable() : enable())} />}
    </>}
  </>;
}

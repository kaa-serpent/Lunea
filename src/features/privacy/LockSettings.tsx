import React, { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useBackStep } from '../../platform/back';
import { vault } from '../../storage';
import { Button, Card, Choice, Input, useTheme } from '../../ui';
import { relockDelay, relockDelays, setRelockDelay } from './device';
import { messageOf } from './messages';

type Panel = 'enable' | 'change' | 'disable';
const done: Record<Panel, string> = { enable: 'Verrouillage activé.', change: 'Phrase changée. L’ancienne n’ouvre plus le journal.', disable: 'Verrouillage retiré.' };

export function LockSettings({ enabled, busy, setBusy, onChanged, onBackup }: {
  enabled: boolean; busy: boolean; setBusy: (busy: boolean) => void; onChanged: () => Promise<void>; onBackup: () => void;
}) {
  const { colors, styles } = useTheme();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const [delay, setDelay] = useState(relockDelay);
  const open = (value: Panel | null) => { setPanel(value); setCurrent(''); setNext(''); setConfirm(''); setError(''); setMessage(''); };
  useBackStep(!!panel, 'panel', () => { if (!working) open(null); });

  const submit = async () => {
    if (busy || !panel) return;
    if (panel !== 'disable' && next.normalize('NFC') !== confirm.normalize('NFC')) { setError('Les deux phrases sont différentes.'); return; }
    setBusy(true); setWorking(true); setError('');
    let result = '';
    try {
      if (panel === 'enable') await vault.enableLock(next);
      else if (panel === 'change') await vault.changePhrase(current, next);
      else await vault.disableLock(current);
      result = done[panel];
    } catch (failure) { setError(messageOf(failure)); }
    // Read again even after a failure: another window may have changed the lock.
    finally { await onChanged(); setWorking(false); setBusy(false); }
    if (result) { open(null); setMessage(result); }
  };
  const secret = (label: string, value: string, change: (value: string) => void, isNew = false) =>
    <Input label={label} value={value} onChangeText={change} secureTextEntry autoComplete={isNew ? 'new-password' : 'current-password'} disabled={working} onSubmit={() => void submit()} />;

  return <Card>
    <Text accessibilityRole="header" style={styles.subtitle}>Verrouillage par phrase</Text>
    <Text style={styles.label}>{enabled ? 'Activé' : 'Désactivé'}</Text>
    <Text style={styles.text}>{enabled
      ? 'Le journal est chiffré avec votre phrase. Lunea la demande à chaque ouverture et ne la conserve pas.'
      : 'Sans phrase, une personne qui utilise ce navigateur peut ouvrir votre journal.'}</Text>
    <Text style={styles.muted}>Ce que le verrouillage ne protège pas : le journal pendant qu’il est ouvert, une saisie en cours tant que Lunea n’est pas fermée, les captures d’écran, un appareil surveillé par un logiciel espion et les fichiers que vous exportez. La date de votre dernière sauvegarde, l’apparence et les échéances de rappel restent lisibles dans le navigateur.</Text>
    {!!message && <Text role="status" style={[styles.label, { color: colors.green }]}>{message}</Text>}

    {enabled && !panel && <>
      <Text style={styles.label}>Redemander la phrase au retour dans Lunea</Text>
      <View style={styles.row}>{relockDelays.map(value => <Choice key={value} title={value ? `Après ${value} min` : 'Tout de suite'} selected={delay === value} disabled={busy}
        onPress={() => { setRelockDelay(value); setDelay(relockDelay()); }} />)}</View>
      <Text style={styles.muted}>Fermer ou recharger Lunea la verrouille toujours.</Text>
      <Button title="Changer la phrase" variant="secondary" disabled={busy} onPress={() => open('change')} />
      <Button title="Retirer le verrouillage" variant="secondary" disabled={busy} onPress={() => open('disable')} />
    </>}
    {!enabled && !panel && <Button title="Activer le verrouillage" disabled={busy} onPress={() => open('enable')} />}

    {panel && <>
      {panel !== 'disable' && <>
        <Text style={styles.label}>Une phrase oubliée est irrécupérable</Text>
        <Text style={styles.text}>Personne ne pourra ouvrir le journal à votre place. Il faudra l’effacer, puis restaurer une sauvegarde si vous en avez une.</Text>
      </>}
      {panel === 'enable' && <Button title="Faire d’abord une sauvegarde" variant="secondary" disabled={working} onPress={onBackup} />}
      {panel === 'disable' && <Text style={styles.text}>Le journal restera enregistré, mais s’ouvrira sans phrase dans ce navigateur.</Text>}
      {panel !== 'enable' && secret('Phrase actuelle', current, setCurrent)}
      {panel !== 'disable' && <>
        {secret('Nouvelle phrase (8 caractères minimum)', next, setNext, true)}
        {secret('Confirmer la nouvelle phrase', confirm, setConfirm, true)}
        <Text style={styles.muted}>Préférez plusieurs mots sans lien entre eux. Une phrase courte ou facile à deviner protège mal.</Text>
      </>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {working && <View role="status" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><ActivityIndicator color={colors.accent} /><Text style={[styles.text, { flex: 1 }]}>Chiffrement du journal… Gardez Lunea ouverte.</Text></View>}
      <Button title={{ enable: 'Activer', change: 'Enregistrer la nouvelle phrase', disable: 'Retirer' }[panel]}
        disabled={busy || (panel !== 'enable' && !current) || (panel !== 'disable' && (!next || !confirm))} onPress={() => void submit()} />
      <Button title="Annuler" variant="secondary" disabled={working} onPress={() => open(null)} />
    </>}
  </Card>;
}

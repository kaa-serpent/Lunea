import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useBackStep } from '../../platform/back';
import { showDialog } from '../../platform/dialog';
import { Button, Card, Input, useTheme } from '../../ui';
import { messageOf } from './messages';

/** Neutral screen: in the background, and in discreet mode until the person asks to see. */
export function Cover({ onReveal }: { onReveal?: () => void }) {
  const { colors, styles } = useTheme();
  return <View style={[styles.page, { flex: 1, alignItems: 'center', justifyContent: 'center' }]}>
    <Text style={[styles.title, { color: colors.accent }]}>Lunea</Text>
    {onReveal && <Button title="Afficher" onPress={onReveal} />}
  </View>;
}

function Frame({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors, styles } = useTheme();
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.page, { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 520, alignSelf: 'center' }]}>
    <Text style={[styles.label, { color: colors.accent }]}>Lunea</Text>
    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    {children}
  </ScrollView>;
}
function Waiting({ text }: { text: string }) {
  const { colors, styles } = useTheme();
  return <View role="status" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><ActivityIndicator color={colors.accent} /><Text style={[styles.text, { flex: 1 }]}>{text}</Text></View>;
}

export function FailedScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { styles } = useTheme();
  return <Frame title="Journal inaccessible pour le moment">
    <Text accessibilityRole="alert" style={styles.error}>{message}</Text>
    <Button title="Réessayer" onPress={onRetry} />
  </Frame>;
}

/** Two deliberate steps, a typed word then a dialog, before destroying what nobody could bring back. */
function EraseJournal({ onErase }: { onErase: () => Promise<void> }) {
  const { styles } = useTheme();
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const erase = async () => {
    setBusy(true); setError('');
    try { await onErase(); } catch (failure) { setError(messageOf(failure)); setBusy(false); }
  };
  const confirm = () => showDialog('Effacer définitivement le journal ?', 'Toutes les journées et tous les réglages enregistrés sur cet appareil seront détruits. Personne ne pourra les récupérer.', [
    { text: 'Annuler', style: 'cancel' }, { text: 'Effacer définitivement', style: 'destructive', onPress: () => void erase() },
  ]);
  return <>
    <Input label="Pour continuer, écrivez EFFACER" value={word} onChangeText={setWord} autoComplete="off" disabled={busy} />
    <Button title={busy ? 'Effacement…' : 'Effacer le journal'} disabled={busy || word.trim().toUpperCase() !== 'EFFACER'} onPress={confirm} />
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
  </>;
}

export function LockScreen({ onUnlock, onErase }: { onUnlock: (phrase: string) => Promise<void>; onErase: () => Promise<void> }) {
  const { styles } = useTheme();
  const [phrase, setPhrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [forgotten, setForgotten] = useState(false);
  useBackStep(forgotten, 'panel', () => setForgotten(false));
  const unlock = async () => {
    if (busy || !phrase) return;
    setBusy(true); setError('');
    try { await onUnlock(phrase); setPhrase(''); } catch (failure) { setError(messageOf(failure)); }
    finally { setBusy(false); }
  };
  if (forgotten) return <Frame title="Phrase oubliée">
    <Text style={styles.text}>Personne ne peut retrouver votre phrase ni ouvrir le journal sans elle.</Text>
    <Text style={styles.text}>Si vous avez une sauvegarde .lunea et sa phrase secrète, effacez ce journal, puis restaurez le fichier dans Plus → Sauvegardes. Sans sauvegarde, son contenu est perdu.</Text>
    <Button title="Revenir à la saisie de la phrase" variant="secondary" onPress={() => setForgotten(false)} />
    <Card><Text accessibilityRole="header" style={styles.subtitle}>Effacer et repartir d’un journal vide</Text><EraseJournal onErase={onErase} /></Card>
  </Frame>;
  return <Frame title="Votre journal est verrouillé">
    <Input label="Phrase de verrouillage" value={phrase} onChangeText={setPhrase} secureTextEntry autoComplete="current-password" autoFocus onSubmit={() => void unlock()} disabled={busy} />
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {busy && <Waiting text="Vérification de la phrase… Cela peut prendre quelques secondes." />}
    <Button title="Déverrouiller" disabled={busy || !phrase} onPress={() => void unlock()} />
    <Button title="Phrase oubliée ?" variant="secondary" disabled={busy} onPress={() => { setError(''); setForgotten(true); }} />
  </Frame>;
}

export function UnreadableScreen({ recoverable, onRecover, onErase, onRetry }: {
  recoverable: boolean; onRecover: () => Promise<void>; onErase: () => Promise<void>; onRetry: () => void;
}) {
  const { styles } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [erasing, setErasing] = useState(false);
  useBackStep(erasing, 'panel', () => setErasing(false));
  const recover = async () => {
    setBusy(true); setError('');
    try { await onRecover(); } catch (failure) { setError(messageOf(failure)); } finally { setBusy(false); }
  };
  const confirm = () => showDialog('Récupérer la version précédente ?', 'Votre dernier enregistrement sera perdu. Le reste du journal sera de nouveau accessible.', [
    { text: 'Annuler', style: 'cancel' }, { text: 'Récupérer', onPress: () => void recover() },
  ]);
  return <Frame title="Journal illisible">
    <Text style={styles.text}>Les données enregistrées sont abîmées. Elles sont conservées telles quelles : rien n’est effacé sans votre accord.</Text>
    {recoverable && <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Une version précédente est lisible</Text>
      <Text style={styles.text}>Vous pouvez y revenir. Seul le dernier enregistrement sera perdu.</Text>
      <Button title={busy ? 'Récupération…' : 'Récupérer la version précédente'} disabled={busy} onPress={confirm} />
    </Card>}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <Button title="Réessayer" variant="secondary" disabled={busy} onPress={onRetry} />
    {!erasing ? <Button title="Effacer et repartir d’un journal vide" variant="secondary" disabled={busy} onPress={() => setErasing(true)} /> : <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Effacer et repartir d’un journal vide</Text>
      <Text style={styles.text}>{recoverable ? 'Essayez d’abord la récupération : l’effacement détruit aussi la version précédente.' : 'Si vous avez une sauvegarde .lunea, vous pourrez la restaurer ensuite dans Plus → Sauvegardes. Sinon, le contenu du journal est perdu.'}</Text>
      <EraseJournal onErase={onErase} />
      <Button title="Annuler" variant="secondary" onPress={() => setErasing(false)} />
    </Card>}
  </Frame>;
}

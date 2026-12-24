import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import type { DataSnapshot, ImportPreview, JournalRepository, RepositorySnapshot } from '../../contracts';
import type { PickedFile } from '../../contracts/platform';
import { decryptBackup, lastBackupDate, pickBackupFile, pickCsv, prepareBackup, recordBackup, saveBackup, type CsvImportReport, type PreparedBackup } from '../../backup';
import { Button, Card, Input, useTheme } from '../../ui';
import { StorageError } from '../../storage';
import { messageOf } from '../privacy/messages';
import { longDate } from './dates';
import { StorageStatus } from './StorageStatus';

type Zone = 'export' | 'restore' | 'import';
const formats: Record<CsvImportReport['format'], string> = {
  drip: 'format Drip', clue: 'format Clue', naturalcycles: 'format Natural Cycles', flo: 'format Flo', generic: 'colonnes courantes',
};

export function BackupScreen({ snapshot, repository, onChanged, onBusy }: { snapshot: RepositorySnapshot; repository: JournalRepository; onChanged: () => Promise<void>; onBusy: (busy: boolean) => void }) {
  const { colors, styles } = useTheme();
  const [last, setLast] = useState(() => lastBackupDate());
  const [phrase, setPhrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [prepared, setPrepared] = useState<PreparedBackup | null>(null);
  const [handedOver, setHandedOver] = useState(false);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [filePhrase, setFilePhrase] = useState('');
  const [preview, setPreview] = useState<{ zone: Zone; data: ImportPreview; report?: CsvImportReport } | null>(null);
  const [imported, setImported] = useState<{ snapshot: DataSnapshot; report: CsvImportReport } | null>(null);
  const [busy, setBusy] = useState<{ zone: Zone; text: string } | null>(null);
  const [message, setMessage] = useState<{ zone: Zone; text: string; error?: boolean } | null>(null);

  useEffect(() => { onBusy(!!busy); return () => onBusy(false); }, [busy, onBusy]);

  // `job` starts within the tap itself: the file picker and the share sheet both require it.
  async function run(zone: Zone, waiting: string, job: () => Promise<string | void>) {
    setMessage(null);
    if (waiting) setBusy({ zone, text: waiting });
    try { const text = await job(); if (text) setMessage({ zone, text }); }
    catch (error) { setMessage({ zone, text: error instanceof Error ? error.message : 'Opération impossible.', error: true }); }
    finally { if (waiting) setBusy(null); }
  }
  const prepare = () => void run('export', 'Chiffrement du fichier… Cela peut prendre plusieurs secondes.', async () => {
    if (Array.from(phrase.normalize('NFC')).length < 12) throw new Error('La phrase secrète doit contenir au moins 12 caractères.');
    if (phrase.normalize('NFC') !== confirm.normalize('NFC')) throw new Error('Les phrases secrètes diffèrent.');
    setPrepared(await prepareBackup(await repository.snapshot(), phrase));
    setHandedOver(false); setPhrase(''); setConfirm('');
  });
  const save = (backup: PreparedBackup) => void run('export', '', async () => {
    const result = await saveBackup(backup);
    if (result === 'cancelled') return 'Partage annulé. Le fichier est toujours prêt, vous pouvez réessayer.';
    setHandedOver(true);
    return result === 'shared'
      ? `${backup.name} a été confié à l’application choisie. Vérifiez qu’il s’y trouve bien.`
      : `Téléchargement de ${backup.name} demandé. Vérifiez qu’il apparaît dans vos téléchargements.`;
  });
  const confirmSaved = (backup: PreparedBackup) => {
    recordBackup(backup.date); setLast(lastBackupDate()); setPrepared(null); setHandedOver(false);
    setMessage({ zone: 'export', text: 'Sauvegarde notée. Gardez aussi votre phrase secrète en lieu sûr.' });
  };
  // Not marked busy while the picker is open: an old browser may never report that it was closed.
  const choose = () => void run('restore', '', async () => {
    const chosen = await pickBackupFile();
    if (chosen) { setPreview(null); setFile(chosen); }
  });
  const open = (chosen: PickedFile) => void run('restore', 'Déchiffrement du fichier… Cela peut prendre plusieurs secondes.', async () => {
    const data: DataSnapshot = await decryptBackup(chosen.text, filePhrase);
    setPreview({ zone: 'restore', data: await repository.previewImport(data) });
    setFile(null); setFilePhrase('');
  });
  const importOther = () => void run('import', '', async () => {
    const read = await pickCsv();
    if (read) { setFile(null); setPreview(null); setImported(read); }
  });
  // Android hides the page behind its file picker: the journal may be locked by now, and comes back with a new repository.
  useEffect(() => {
    if (!imported) return;
    let current = true;
    repository.previewImport(imported.snapshot).then(data => {
      if (current) { setPreview({ zone: 'import', data, report: imported.report }); setImported(null); }
    }, error => {
      if (!current || (error instanceof StorageError && error.code === 'locked')) return;
      setImported(null); setMessage({ zone: 'import', text: messageOf(error), error: true });
    });
    return () => { current = false; };
  }, [imported, repository]);
  const apply = ({ zone, data }: { zone: Zone; data: ImportPreview }) => void run(zone, 'Enregistrement dans le journal…', async () => {
    const result = await repository.applyImport(data);
    setPreview(null);
    await onChanged();
    return `Import terminé. Journées ajoutées : ${result.added}.`;
  });

  const status = (zone: Zone) => <>
    {busy?.zone === zone && <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <ActivityIndicator color={colors.accent} /><Text style={[styles.text, { flex: 1 }]}>{busy.text}</Text></View>}
    {message?.zone === zone && <Text accessibilityRole="alert" style={message.error ? styles.error : styles.text}>{message.text}</Text>}
  </>;
  const review = (zone: Zone) => {
    if (preview?.zone !== zone) return null;
    const { data, report } = preview;
    return <Card>
      {report && <><Text accessibilityRole="header" style={styles.subtitle}>Fichier lu ({formats[report.format]})</Text>
        <Text style={styles.text}>{report.imported} journées reconnues sur {report.rows} lignes · {report.skipped.empty} vides · {report.skipped.invalidDate} dates illisibles · {report.skipped.future} dates futures · {report.skipped.duplicate} doublons{report.ignoredColumns.length ? `\nColonnes ignorées : ${report.ignoredColumns.join(', ')}` : ''}</Text>
        {report.warnings.map(warning => <Text key={warning} style={styles.muted}>{warning}</Text>)}</>}
      <Text accessibilityRole="header" style={styles.subtitle}>Vérifier avant d’appliquer</Text>
      <Text style={styles.text}>{data.period ? `Du ${longDate(data.period.start)} au ${longDate(data.period.end)}` : 'Journal vide'}{'\n'}{data.added} ajouts · {data.duplicates} doublons · {data.conflicts.length} journées en conflit · {data.fieldConflicts.length} champs en conflit</Text>
      {data.conflicts.map(entry => <Text key={entry.id} style={styles.text}>Conservée sur cet appareil : {longDate(entry.date)}</Text>)}
      {data.fieldConflicts.map(field => <Text key={field.id} style={styles.text}>Champ conservé sur cet appareil : {field.label}</Text>)}
      <Button title="Appliquer" disabled={!!busy} onPress={() => apply(preview)} />
      <Button variant="secondary" title="Annuler" disabled={!!busy} onPress={() => { setPreview(null); setMessage(null); }} />
    </Card>;
  };

  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={styles.title}>Sauvegarde</Text>
    <Text style={styles.text}>Votre journal est enregistré dans ce navigateur. Effacer ses données, supprimer Lunea ou perdre l’appareil peut le faire disparaître. Un fichier de sauvegarde gardé ailleurs est votre seule protection.</Text>
    <Text style={styles.label}>{last ? `Dernière sauvegarde confirmée : ${longDate(last)}` : 'Aucune sauvegarde confirmée sur cet appareil.'}</Text>
    <StorageStatus />

    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Sauvegarder</Text>
      {!prepared ? <>
        <Text style={styles.text}>Choisissez une phrase secrète. Elle sera demandée pour relire le fichier et personne ne peut la retrouver à votre place.</Text>
        <Input label="Phrase secrète (12 caractères minimum)" value={phrase} onChangeText={setPhrase} secureTextEntry />
        <Input label="Confirmer la phrase secrète" value={confirm} onChangeText={setConfirm} secureTextEntry />
        <Button title="Préparer le fichier chiffré" disabled={!!busy} onPress={prepare} />
      </> : <>
        <Text style={styles.text}>Le fichier {prepared.name} est prêt, mais pas encore enregistré. Gardez-le hors de ce navigateur, par exemple dans l’app Fichiers, sur un ordinateur ou une clé USB.</Text>
        <Button title="Enregistrer ou partager" variant={handedOver ? 'secondary' : 'primary'} onPress={() => save(prepared)} />
        {handedOver && <Button title="J’ai vérifié, le fichier est bien là" onPress={() => confirmSaved(prepared)} />}
        <Button title="Abandonner ce fichier" variant="secondary" onPress={() => { setPrepared(null); setHandedOver(false); setMessage(null); }} />
      </>}
      {status('export')}
      <Text style={styles.muted}>Le fichier est chiffré : sans la phrase secrète, il est illisible. Lunea ne l’envoie nulle part. Si vous le confiez à un autre service, ses règles s’appliquent.</Text>
    </Card>

    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Restaurer</Text>
      <Text style={styles.text}>Choisissez un fichier .lunea, puis vérifiez l’aperçu avant d’appliquer. En cas de conflit, les données déjà présentes sur cet appareil sont conservées.</Text>
      <Button title={file ? 'Choisir un autre fichier' : 'Choisir un fichier .lunea'} variant={file ? 'secondary' : 'primary'} disabled={!!busy} onPress={choose} />
      {file && <>
        <Text style={styles.text}>Fichier choisi : {file.name}</Text>
        <Input label="Phrase secrète du fichier" value={filePhrase} onChangeText={setFilePhrase} secureTextEntry />
        <Button title="Ouvrir le fichier" disabled={!!busy || !filePhrase} onPress={() => open(file)} />
      </>}
      {status('restore')}
      <Text style={styles.muted}>Le verrouillage et les rappels ne sont pas activés par une restauration. Configurez-les à nouveau sur cet appareil.</Text>
    </Card>
    {review('restore')}

    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Changer d’appareil</Text>
      <Text style={styles.text}>1. Sur l’ancien appareil, préparez puis partagez une sauvegarde.{'\n'}2. Sur le nouveau, installez Lunea sur l’écran d’accueil et ouvrez-la depuis son icône.{'\n'}3. Dans Plus → Sauvegardes, choisissez le fichier et saisissez la même phrase secrète.{'\n'}4. Contrôlez le nouveau journal avant d’effacer l’ancien, puis supprimez les copies envoyées par messagerie.</Text>
      <Text style={styles.muted}>Lunea installée et Lunea ouverte dans un onglet peuvent avoir deux journaux séparés. Restaurez toujours dans l’application installée.</Text>
    </Card>

    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Importer depuis une autre application</Text>
      <Text style={styles.text}>Choisissez un fichier CSV ou JSON. Il est lu sur cet appareil et passe par le même aperçu que la restauration.</Text>
      <Text style={styles.muted}>CSV : Drip, Daily Entries.csv de Natural Cycles, ou un tableur avec des colonnes date, flux, douleur, fatigue, notes ou température. JSON : measurement.json de l’archive Clue, à décompresser d’abord, ou export Flo (jours de règles seulement).</Text>
      <Button title="Choisir un fichier CSV ou JSON" disabled={!!busy} onPress={importOther} />
      {status('import')}
    </Card>
    {review('import')}

    <Text style={styles.muted}>Journées enregistrées sur cet appareil : {snapshot.entries.length}. Effacer le journal ne supprime pas les fichiers de sauvegarde déjà copiés.</Text>
  </ScrollView>;
}

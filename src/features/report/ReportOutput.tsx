import React, { useState } from 'react';
import { Text } from 'react-native';
import { localToday } from '../../contracts';
import { showDialog } from '../../platform/dialog';
import { files } from '../../platform/files';
import { Button, useTheme } from '../../ui';
import { printReport } from './print';

/** `generate` returns the document, or null when it has already explained what is wrong. */
export function ReportOutput({ name, generate }: { name: 'rapport' | 'bilan'; generate: () => string | null }) {
  const { styles } = useTheme();
  const [busy, setBusy] = useState(false);
  // print() must run within the gesture: nothing is awaited before it.
  const print = () => {
    const html = generate();
    if (html && !printReport(html)) showDialog('Impression indisponible', 'Enregistrez plutôt le document en fichier HTML, puis ouvrez-le dans un navigateur pour l’imprimer.');
  };
  const write = async (html: string) => {
    setBusy(true);
    try {
      if (await files.save(`Lunea-${name}-${localToday()}.html`, 'text/html', html) === 'downloaded')
        showDialog('Fichier préparé', 'Vérifiez qu’il se trouve dans vos téléchargements.');
    } catch { showDialog('Une erreur est survenue', 'Veuillez réessayer.'); } finally { setBusy(false); }
  };
  const save = () => {
    const html = generate();
    if (html) showDialog('Fichier lisible par tous', 'Contrairement à une sauvegarde, ce fichier s’ouvre sans phrase secrète. Toute personne qui y a accès peut le lire.', [
      { text: 'Annuler', style: 'cancel' }, { text: 'Enregistrer le fichier', onPress: () => void write(html) },
    ]);
  };
  return <>
    <Button title="Imprimer ou enregistrer en PDF" disabled={busy} onPress={print} />
    <Text style={styles.muted}>La fenêtre d’impression permet en général d’enregistrer un PDF. Si elle ne s’ouvre pas, enregistrez un fichier HTML.</Text>
    <Button title="Enregistrer en fichier HTML" variant="secondary" disabled={busy} onPress={save} />
  </>;
}

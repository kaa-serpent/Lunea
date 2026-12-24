import React, { useState } from 'react';
import { Text } from 'react-native';
import { backupReminderDue, lastBackupDate, snoozeBackupReminder } from '../../backup';
import type { JournalEntry } from '../../contracts';
import { Button, Card, useTheme } from '../../ui';
import { longDate } from './dates';

/** Renders nothing unless a backup is due. The shell decides where it goes and what opening the backup screen means. */
export function BackupReminder({ entries, onOpen }: { entries: readonly Pick<JournalEntry, 'updatedAt'>[]; onOpen: () => void }) {
  const { styles } = useTheme();
  const [, refresh] = useState(0);
  if (!backupReminderDue(entries)) return null;
  const last = lastBackupDate();
  return <Card>
    <Text accessibilityRole="header" style={styles.label}>Pensez à votre sauvegarde</Text>
    <Text style={styles.muted}>{last ? `La dernière date du ${longDate(last)}.` : 'Vous n’en avez pas encore confirmé.'} Le navigateur peut effacer les données de Lunea : un fichier gardé ailleurs les protège.</Text>
    <Button title="Faire une sauvegarde" onPress={onOpen} />
    <Button variant="secondary" title="Plus tard" onPress={() => { snoozeBackupReminder(); refresh(n => n + 1); }} />
  </Card>;
}

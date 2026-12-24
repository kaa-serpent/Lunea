import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { persistenceState, type Persistence } from '../../pwa/persistence';
import { Card, useTheme } from '../../ui';

const states: Record<Persistence, string> = {
  persistent: 'Le navigateur s’est engagé à ne pas effacer Lunea de lui-même quand la place manque.',
  'best-effort': 'Le navigateur peut effacer Lunea de lui-même, par exemple quand la place manque.',
  unknown: 'Ce navigateur ne dit pas s’il peut effacer Lunea de lui-même.',
};

export function StorageStatus() {
  const { styles } = useTheme();
  const [state, setState] = useState<Persistence | null>(null);
  useEffect(() => { void persistenceState().then(setState); }, []);
  return <Card>
    <Text accessibilityRole="header" style={styles.subtitle}>Stockage sur cet appareil</Text>
    <Text style={styles.text}>{state ? states[state] : 'Vérification…'}</Text>
    <Text style={styles.muted}>N’utilisez pas la navigation privée : le journal y disparaît à la fermeture. Et gardez des sauvegardes : effacer les données du navigateur ou supprimer l’app efface le journal dans tous les cas.</Text>
  </Card>;
}

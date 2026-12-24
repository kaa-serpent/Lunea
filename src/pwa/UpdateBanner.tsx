import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, useTheme } from '../ui';
import { appliquer, useUpdateState } from './updates';
import { strip } from './strip';

/** `blocked`: unsaved draft or save in progress. The update then waits, nothing is lost. */
export function UpdateBanner({ blocked = false }: { blocked?: boolean }) {
  const state = useUpdateState(), { colors, styles } = useTheme();
  const [later, setLater] = useState(false);
  if (state === 'current' || later) return null;
  return <View role="status" style={[strip.box, { backgroundColor: colors.accentSoft, borderColor: colors.line }]}>
    <View style={strip.text}>
      <Text style={styles.label}>{state === 'reload' ? 'Lunea a été mise à jour dans une autre fenêtre' : 'Une nouvelle version de Lunea est prête'}</Text>
      <Text style={styles.muted}>{blocked ? 'Enregistrez votre saisie pour pouvoir l’appliquer.' : 'La page va se recharger. Enregistrez d’abord votre saisie en cours.'}</Text>
    </View>
    <View style={strip.actions}>
      <Button title={state === 'applying' ? 'Mise à jour…' : 'Mettre à jour'} disabled={blocked || state === 'applying'} onPress={appliquer} />
      <Button variant="secondary" title="Plus tard" onPress={() => setLater(true)} />
    </View>
  </View>;
}

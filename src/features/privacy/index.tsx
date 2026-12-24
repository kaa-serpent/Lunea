import React, { ReactNode, useEffect, useState } from 'react';
import { AppState, Button, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../ui';

// TODO(lot F): add the vault lock screen in front of the journal.
export function PrivacyGate({ discreet, children }: { discreet: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [hidden, setHidden] = useState(discreet);
  // Turning discreet mode on must not cover the screen at once; it applies at the next background event.
  useEffect(() => { if (!discreet) setHidden(false); }, [discreet]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => {
      setActive(next === 'active');
      if (next === 'background') setHidden(true);
    });
    return () => subscription.remove();
  }, []);
  const concealed = !active || (discreet && hidden);
  return <View style={styles.root}>
    {/* Keep drafts and file-picker operations mounted behind the privacy cover. */}
    <View
      style={[styles.content, concealed && styles.hidden]}
      pointerEvents={concealed ? 'none' : 'auto'}
      aria-hidden={concealed}
    >{children}</View>
    {concealed && <View style={[styles.cover, { backgroundColor: colors.background }]} aria-modal>
      <Text style={[styles.title, { color: colors.accent }]}>Lunea</Text>
      {active && <Button title="Afficher" onPress={() => setHidden(false)} />}
    </View>}
  </View>;
}
const styles = StyleSheet.create({ root: { flex: 1 }, content: { flex: 1 }, hidden: { display: 'none' }, cover: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 16 }, title: { fontSize: 24, fontWeight: '600' } });

export { SettingsScreen } from './SettingsScreen';

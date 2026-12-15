import React, { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, Button, StyleSheet, Text, View } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';
import { useTheme } from '../../ui';
import { authenticate } from './authenticate';
export { authenticate } from './authenticate';

export function PrivacyGate({ enabled, discreet, children }: { discreet: boolean; enabled: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [hidden, setHidden] = useState(discreet);
  // Turning discreet mode on must not cover the screen at once; it applies at the next background event.
  useEffect(() => { if (!discreet) setHidden(false); }, [discreet]);
  const [locked, setLocked] = useState(enabled);
  const authenticating = useRef(false);
  const state = useRef<AppStateStatus>(AppState.currentState);
  const unlock = useCallback(async () => {
    if (authenticating.current) return;
    authenticating.current = true;
    const success = await authenticate();
    authenticating.current = false;
    if (success && state.current === 'active') setLocked(false);
  }, []);
  useEffect(() => {
    void ScreenCapture.preventScreenCaptureAsync().catch(() => {});
    return () => { void ScreenCapture.allowScreenCaptureAsync().catch(() => {}); };
  }, []);
  useEffect(() => {
    // Enabling the lock from Settings follows an authentication: lock only at the next background event.
    if (!enabled) setLocked(false);
  }, [enabled]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => {
      state.current = next;
      setActive(next === 'active');
      if (next === 'background') setHidden(true);
      if (next === 'background' && enabled) setLocked(true);
    });
    return () => subscription.remove();
  }, [enabled]);
  const concealed = !active || (enabled ? locked : discreet && hidden);
  return <View style={styles.root}>
    {/* Keep drafts and file-picker operations mounted behind the privacy cover. */}
    <View
      style={[styles.content, concealed && styles.hidden]}
      pointerEvents={concealed ? 'none' : 'auto'}
      accessibilityElementsHidden={concealed}
      importantForAccessibility={concealed ? 'no-hide-descendants' : 'auto'}
    >{children}</View>
    {concealed && <View style={[styles.cover, { backgroundColor: colors.background }]} accessibilityViewIsModal>
      <Text style={[styles.title, { color: colors.accent }]}>Lunea</Text>
      {active && !enabled && <Button title="Afficher" onPress={() => setHidden(false)} />}
      {active && enabled && <><Text style={{ color: colors.ink }}>Votre journal est verrouillé.</Text><Button title="Déverrouiller" onPress={() => { void unlock(); }} /></>}
    </View>}
  </View>;
}
const styles = StyleSheet.create({ root: { flex: 1 }, content: { flex: 1 }, hidden: { display: 'none' }, cover: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 16 }, title: { fontSize: 24, fontWeight: '600' } });

export { SettingsScreen } from './SettingsScreen';

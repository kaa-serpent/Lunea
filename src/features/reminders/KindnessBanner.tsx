import React, { useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon, useTheme } from '../../ui';
import { currentMessages, dismissMessage, onMessages } from './index';

/** Reminders that came due, then the kind word. Each stays until closed: discreet mode may be covering the screen. */
export function KindnessBanner() {
  const { colors, styles } = useTheme();
  const messages = useSyncExternalStore(onMessages, currentMessages);
  return <>{([['personal', 'alarm-outline', 'Fermer le rappel'], ['kindness', 'heart-outline', 'Fermer le petit mot']] as const).map(([kind, icon, close]) =>
    !!messages[kind] && <View key={kind} role="status" style={{ marginHorizontal: 16, marginBottom: 8, paddingLeft: 14, borderRadius: 20,
      backgroundColor: colors.accentSoft, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Icon name={icon} size={20} color={colors.accent} />
      <Text style={[styles.text, { flex: 1, paddingVertical: 14 }]}>{messages[kind]}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={close} onPress={() => dismissMessage(kind)}
        style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="close-outline" size={20} color={colors.accent} />
      </Pressable>
    </View>)}</>;
}

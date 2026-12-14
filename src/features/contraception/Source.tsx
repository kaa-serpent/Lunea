import React from 'react';
import { Alert, Linking, Pressable, Text } from 'react-native';
import { Icon, useTheme } from '../../ui';

export function Source({ label, url }: { label: string; url: string }) {
  const { colors, styles } = useTheme();
  return <Pressable accessibilityRole="link" accessibilityLabel={label}
    onPress={() => Linking.openURL(url).catch(() => Alert.alert('Impossible d’ouvrir ce lien', url))}
    style={{ flexDirection: 'row', gap: 8, minHeight: 44, alignItems: 'center' }}>
    <Icon name="open-outline" color={colors.accent} size={18} />
    <Text style={[styles.label, { flex: 1, color: colors.accent }]}>{label}</Text>
  </Pressable>;
}

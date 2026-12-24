import React from 'react';
import { Linking, Pressable, Text } from 'react-native';
import { showDialog } from '../../platform/dialog';
import { Icon, useTheme } from '../../ui';

export function Source({ label, url }: { label: string; url: string }) {
  const { colors, styles } = useTheme();
  return <Pressable accessibilityRole="link" accessibilityLabel={label}
    onPress={() => Linking.openURL(url).catch(() => showDialog('Impossible d’ouvrir ce lien', url))}
    style={{ flexDirection: 'row', gap: 8, minHeight: 44, alignItems: 'center' }}>
    <Icon name="open-outline" color={colors.accent} size={18} />
    <Text style={[styles.label, { flex: 1, color: colors.accent }]}>{label}</Text>
  </Pressable>;
}

import React, { useEffect, useState } from 'react';
import { AppState, Pressable, Text } from 'react-native';
import { addNotificationReceivedListener } from 'expo-notifications';
import { Icon, useTheme } from '../../ui';

export function KindnessBanner() {
  const { colors, styles } = useTheme();
  const [message, setMessage] = useState('');
  useEffect(() => {
    const listener = addNotificationReceivedListener(({ request }) => {
      if (AppState.currentState === 'active' && request.identifier.startsWith('lunea-kindness-'))
        setMessage(request.content.body ?? '');
    });
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 10000);
    return () => clearTimeout(timer);
  }, [message]);
  if (!message) return null;
  return <Pressable accessibilityRole="button" accessibilityLiveRegion="polite" accessibilityHint="Fermer le message"
    onPress={() => setMessage('')} style={{ marginHorizontal: 16, marginBottom: 8, padding: 14, borderRadius: 20,
      backgroundColor: colors.accentSoft, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <Icon name="heart-outline" size={20} color={colors.accent} />
    <Text style={[styles.text, { flex: 1 }]}>{message}</Text>
    <Icon name="close-outline" size={20} color={colors.accent} />
  </Pressable>;
}

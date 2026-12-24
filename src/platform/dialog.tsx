import React, { useSyncExternalStore } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { DialogButton, ShowDialog } from '../contracts/platform';
import { Button, useTheme } from '../ui';
import { useBackStep } from './back';

// React Native Web ships an empty Alert.alert(): confirmations would silently never run.
interface Request { id: number; title: string; message?: string; buttons: DialogButton[] }
let queue: Request[] = [];
let nextId = 0;
const listeners = new Set<() => void>();
const publish = (next: Request[]) => { queue = next; listeners.forEach(listener => listener()); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const showDialog: ShowDialog = (title, message, buttons) => {
  publish([...queue, { id: nextId++, title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] }]);
};

/** Unanswered dialogs belong to a screen that has gone: nothing they offered is done. */
export const clearDialogs = () => { if (queue.length) publish([]); };

/** `concealed`: the dialog waits behind the privacy cover, which it would otherwise overlap. */
export function DialogHost({ concealed = false }: { concealed?: boolean }) {
  const { colors, styles } = useTheme();
  const request = useSyncExternalStore(subscribe, () => queue[0]);
  const close = (button?: DialogButton) => {
    if (!request || queue[0]?.id !== request.id) return;
    publish(queue.slice(1));
    button?.onPress?.();
  };
  const cancel = () => {
    const button = request?.buttons.find(item => item.style === 'cancel') ?? (request?.buttons.length === 1 ? request.buttons[0] : undefined);
    if (button) close(button);
  };
  useBackStep(!!request && !concealed, 'dialog', cancel);
  if (!request || concealed) return null;
  return <Modal key={request.id} transparent visible animationType="none" onRequestClose={cancel}>
    <View style={local.backdrop}>
      <View role="alertdialog" aria-label={request.title} style={[local.panel, { backgroundColor: colors.paper }]}>
        <ScrollView contentContainerStyle={{ gap: 12 }}>
          <Text accessibilityRole="header" style={styles.subtitle}>{request.title}</Text>
          {!!request.message && <Text style={styles.text}>{request.message}</Text>}
        </ScrollView>
        <View style={{ gap: 8 }}>{request.buttons.map(button =>
          <Button key={button.text} title={button.text} variant={button.style === 'cancel' ? 'secondary' : 'primary'} onPress={() => close(button)} />)}</View>
      </View>
    </View>
  </Modal>;
}

const local = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(28, 21, 33, 0.55)' },
  panel: { width: '100%', maxWidth: 420, maxHeight: '85%', borderRadius: 24, padding: 22, gap: 18 },
});

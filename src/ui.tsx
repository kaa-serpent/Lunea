import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import type { Symptom } from './contracts';

/** Hidden from assistive technology: the font character would be read as part of the button's name. */
export const Icon = (props: React.ComponentProps<typeof Ionicons>) => <Ionicons aria-hidden {...props} />;

export const symptomLabels: Record<Symptom, string> = { pain: 'Douleur', headache: 'Mal de tête', fatigue: 'Fatigue', bloating: 'Ballonnements', mood: 'Inconfort émotionnel' };
export const intensityLabels = ['Absent', 'Léger', 'Modéré', 'Fort'];

/** React Native Web ignores accessibilityState; React Native has no type for aria-pressed. */
export const pressedState = (pressed: boolean): object => ({ 'aria-pressed': pressed });

const light = {
  onAccent: '#FFFFFF', danger: '#9A2340',
  background: '#FFFAFB', paper: '#FFFFFF', ink: '#302337', muted: '#746776',
  accent: '#B81246', accentSoft: '#FFE1EA', line: '#EFE3E9', green: '#116A64', greenSoft: '#DDF6F1',
};

export function Button({ title, onPress, disabled = false, variant = 'primary', accessibilityLabel }: {
  title: string; onPress: () => void; disabled?: boolean; variant?: 'primary' | 'secondary'; accessibilityLabel?: string;
}) {
  const { colors, styles } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} aria-disabled={disabled} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, variant === 'secondary' && styles.secondaryButton, pressed && { opacity: 0.75 }, disabled && { opacity: 0.45 }]}>
    <Text style={[styles.buttonText, variant === 'secondary' && { color: colors.accent }]}>{title}</Text>
  </Pressable>;
}

export function Choice({ title, selected, onPress, disabled = false }: { title: string; selected: boolean; onPress: () => void; disabled?: boolean }) {
  const { styles } = useTheme();
  return <Pressable accessibilityRole="button" {...pressedState(selected)} aria-disabled={disabled} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.choice, selected && styles.choiceSelected, pressed && { opacity: 0.75 }, disabled && { opacity: 0.45 }]}>
    <Text style={[styles.choiceText, selected && styles.choiceSelectedText]}>{title}</Text>
  </Pressable>;
}

export function Card({ children }: { children: React.ReactNode }) {
  const { styles } = useTheme(); return <View style={styles.card}>{children}</View>; }

export function Input({ label, value, onChangeText, multiline = false, secureTextEntry = false, keyboardType = 'default', autoComplete, autoFocus, onSubmit, disabled = false }: {
  label: string; value: string; onChangeText: (v: string) => void; multiline?: boolean; secureTextEntry?: boolean; keyboardType?: 'default' | 'numeric' | 'decimal-pad';
  autoComplete?: TextInputProps['autoComplete']; autoFocus?: boolean; onSubmit?: () => void; disabled?: boolean;
}) {
  const { colors, styles } = useTheme();
  return <View style={{ gap: 8 }}><Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} multiline={multiline} secureTextEntry={secureTextEntry}
      autoComplete={autoComplete} autoFocus={autoFocus} onSubmitEditing={onSubmit} editable={!disabled}
      autoCapitalize="none" autoCorrect={!secureTextEntry} keyboardType={keyboardType} placeholderTextColor={colors.muted}
      style={[styles.input, multiline && { minHeight: 100, textAlignVertical: 'top' }]} />
  </View>;
}

function makeStyles(colors: typeof light) { return StyleSheet.create({
  page: { paddingHorizontal: 20, paddingTop: 10, gap: 22, paddingBottom: 32 },
  eyebrow: { fontSize: 12, fontWeight: '700', letterSpacing: 1.5, color: colors.accent },
  title: { fontSize: 30, fontWeight: '700', letterSpacing: -0.8, color: colors.ink },
  subtitle: { fontSize: 20, fontWeight: '600', letterSpacing: -0.3, color: colors.ink },
  text: { fontSize: 16, lineHeight: 24, color: colors.ink }, muted: { fontSize: 14, lineHeight: 21, color: colors.muted },
  card: { gap: 12, paddingTop: 18, borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 14, minHeight: 50, fontSize: 17, color: colors.ink, backgroundColor: colors.paper },
  button: { paddingVertical: 14, paddingHorizontal: 18, borderRadius: 28, backgroundColor: colors.accent, justifyContent: 'center', alignItems: 'center', minHeight: 52 },
  secondaryButton: { backgroundColor: colors.accentSoft }, buttonText: { color: colors.onAccent, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  choice: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 24, backgroundColor: colors.paper, borderColor: colors.line, borderWidth: 1, flexShrink: 1, minHeight: 48, justifyContent: 'center' },
  choiceSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  choiceText: { fontSize: 14, color: colors.ink, textAlign: 'center' }, choiceSelectedText: { color: colors.onAccent, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, error: { color: colors.danger, fontSize: 16, lineHeight: 23 },
});

}

const dark = {
  background: '#1C1521', paper: '#2C2133', ink: '#FFF3FA', muted: '#CDBDCE',
  accent: '#FF99B5', accentSoft: '#52263D', onAccent: '#341123', line: '#604E61',
  green: '#79DFCC', greenSoft: '#164640', danger: '#FFA6AC',
};
function makeTheme(colors: typeof light) {
  return { colors, styles: makeStyles(colors), phaseInks: colors === dark
    ? ['#FF99B5', '#FFC78D', '#79DFCC', '#D6B6FF'] : ['#B81246', '#91430C', '#116A64', '#694097'] };
}
export const themes = {
  light: makeTheme(light),
  dark: makeTheme(dark),
  plum: makeTheme({ ...light, background: '#FBF8FF', accent: '#694097', accentSoft: '#EEE3FB', line: '#E4D9EE' }),
};
export const ThemeContext = React.createContext(themes.light);
export const useTheme = () => React.useContext(ThemeContext);
export type Theme = typeof themes.light;

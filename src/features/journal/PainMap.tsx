import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Choice, Icon, useTheme } from '../../ui';

// Coordinates are centres in a 224 × 376 drawing. In front view the person's
// right is on the viewer's left. Targets are 48 units wide, including the hips.
const front = [
  ['Tête', 112, 28], ['Poitrine', 112, 90], ['Ventre', 112, 140],
  ['Bassin droit', 64, 190], ['Centre du bassin', 112, 190], ['Bassin gauche', 160, 190],
  ['Jambes', 86, 272],
] as const;
const back = [['Tête', 112, 28], ['Bas du dos', 112, 145], ['Jambes', 86, 272]] as const;

function Silhouette() {
  const { colors } = useTheme();
  const fill = { backgroundColor: colors.accentSoft };
  return <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false}>
    <View style={[map.shape, fill, { top: 3, left: 90, width: 44, height: 54 }]} />
    <View style={[map.shape, fill, { top: 45, left: 101, width: 22, height: 32 }]} />
    <View style={[map.shape, fill, { top: 63, left: 54, width: 116, height: 55 }]} />
    <View style={[map.shape, fill, { top: 70, left: 69, width: 86, height: 117 }]} />
    <View style={[map.shape, fill, { top: 148, left: 57, width: 110, height: 80 }]} />
    {[-1, 1].map(side => <View key={side} style={[StyleSheet.absoluteFill, { transform: [{ scaleX: side }] }]}>
      <View style={[map.shape, fill, { top: 70, left: 150, width: 24, height: 84, transform: [{ rotate: '-13deg' }] }]} />
      <View style={[map.shape, fill, { top: 131, left: 171, width: 19, height: 82, transform: [{ rotate: '-18deg' }] }]} />
      <View style={[map.shape, fill, { top: 197, left: 181, width: 19, height: 34, transform: [{ rotate: '-12deg' }] }]} />
      <View style={[map.shape, fill, { top: 168, left: 114, width: 52, height: 114, transform: [{ rotate: '4deg' }] }]} />
      <View style={[map.shape, fill, { top: 252, left: 119, width: 35, height: 88 }]} />
      <View style={[map.shape, fill, { top: 306, left: 126, width: 20, height: 60 }]} />
      <View style={[map.shape, fill, { top: 353, left: 126, width: 36, height: 17 }]} />
    </View>)}
  </View>;
}

export function PainMap({ selected, disabled, toggle }: {
  selected: string[]; disabled: boolean; toggle: (zone: string) => void;
}) {
  const { colors, styles } = useTheme();
  const [rear, setRear] = useState(false);
  return <>
    <View style={[styles.row, { justifyContent: 'center' }]}>
      <Choice title="De face" selected={!rear} disabled={disabled} onPress={() => setRear(false)} />
      <Choice title="De dos" selected={rear} disabled={disabled} onPress={() => setRear(true)} />
    </View>
    {!rear && <Text style={[styles.muted, { textAlign: 'center' }]}>Votre côté droit est à gauche de l’écran.</Text>}
    <View style={[map.drawing, { backgroundColor: colors.paper }]}>
      <Silhouette />
      {(rear ? back : front).map(([zone, x, y]) => {
        const checked = selected.includes(zone);
        return <Pressable key={zone} accessibilityRole="checkbox" accessibilityLabel={zone}
          aria-checked={checked} aria-disabled={disabled} disabled={disabled} onPress={() => toggle(zone)}
          style={({ pressed }) => [map.target, { left: x - 24, top: y - 24, opacity: pressed || disabled ? 0.6 : 1 }]}>
          <View style={[map.pin, { backgroundColor: checked ? colors.accent : colors.paper, borderColor: colors.accent }]}>
            <Icon name={checked ? 'checkmark' : 'add'} size={18} color={checked ? colors.onAccent : colors.accent} />
          </View>
        </Pressable>;
      })}
    </View>
    <Text accessibilityLiveRegion="polite" style={styles.muted}>{selected.length ? selected.join(' · ') : 'Aucune zone sélectionnée'}</Text>
  </>;
}

const map = StyleSheet.create({
  drawing: { width: 224, height: 376, alignSelf: 'center', borderRadius: 28 },
  shape: { position: 'absolute', borderRadius: 60 },
  target: { position: 'absolute', width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  pin: { width: 26, height: 26, borderWidth: 1.5, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});

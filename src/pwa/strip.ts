import { StyleSheet } from 'react-native';

/** Layout shared by the strips shown above the application. */
export const strip = StyleSheet.create({
  box: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingBottom: 10, paddingTop: 'calc(10px + env(safe-area-inset-top))' as unknown as number, borderBottomWidth: 1 },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 180, gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
});

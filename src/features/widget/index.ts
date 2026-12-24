import { NativeModules } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import type { RepositorySnapshot } from '../../contracts';
import { widgetState } from './model';

interface WidgetBridge {
  sync(day: number, total: number, expiry: number): Promise<void>;
}

// The sideloaded iPhone build has no widget extension or App Group, so its bridge cannot write.
export const widgetAvailable = process.env.EXPO_PUBLIC_LUNEA_WIDGET !== '0';

const bridge: WidgetBridge | null | undefined = widgetAvailable
  ? NativeModules.LuneaWidgetBridge ?? requireOptionalNativeModule<WidgetBridge>('LuneaWidgetBridge')
  : null;

export async function clearWidget() {
  await bridge?.sync(0, 0, 0);
}

export async function syncWidget(snapshot: RepositorySnapshot) {
  if (!widgetAvailable) return;
  const state = widgetState(snapshot);
  if (!state) return clearWidget();
  if (!bridge) throw new Error('Une nouvelle version native est nécessaire pour activer le widget.');
  await bridge.sync(state.day, state.total, state.expiry);
}

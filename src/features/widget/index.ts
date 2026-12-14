import { NativeModules } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import type { RepositorySnapshot } from '../../contracts';
import { widgetState } from './model';

interface WidgetBridge {
  sync(day: number, total: number, expiry: number): Promise<void>;
}

const bridge: WidgetBridge | undefined = NativeModules.LuneaWidgetBridge ??
  requireOptionalNativeModule<WidgetBridge>('LuneaWidgetBridge');

export async function clearWidget() {
  await bridge?.sync(0, 0, 0);
}

export async function syncWidget(snapshot: RepositorySnapshot) {
  const state = widgetState(snapshot);
  if (!state) return clearWidget();
  if (!bridge) throw new Error('Une nouvelle version native est nécessaire pour activer le widget.');
  await bridge.sync(state.day, state.total, state.expiry);
}

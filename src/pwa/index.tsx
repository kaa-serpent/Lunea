import React from 'react';
import { View } from 'react-native';
import { mustInstallFirst } from './environment';
import { InstallGate } from './InstallGate';
import { InstallInvitation } from './InstallInvitation';
import { watchInstallation } from './installation';
import { requestPersistence } from './persistence';
import { UpdateBanner } from './UpdateBanner';
import { startUpdates, useUpdateState } from './updates';

export { UpdateBanner } from './UpdateBanner';
export { appliquer, onUpdateState, updateState, useUpdateState, type UpdateState } from './updates';
export { persistenceState, requestPersistence, type Persistence } from './persistence';

// TODO(lot F): show UpdateBanner inside App with blocked={draft dirty or busy}, then remove it from here.
function Strips() {
  return useUpdateState() === 'current' ? <InstallInvitation /> : <UpdateBanner />;
}

export function withPwa(App: React.ComponentType) {
  const gated = mustInstallFirst();
  watchInstallation();
  if (!__DEV__) startUpdates();
  if (!gated) void requestPersistence();
  return function LuneaPwa() {
    return gated ? <InstallGate /> : <View style={{ flex: 1 }}><Strips /><View style={{ flex: 1 }}><App /></View></View>;
  };
}

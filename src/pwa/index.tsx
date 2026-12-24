import React from 'react';
import { View } from 'react-native';
import { mustInstallFirst } from './environment';
import { InstallGate } from './InstallGate';
import { InstallInvitation } from './InstallInvitation';
import { watchInstallation } from './installation';
import { requestPersistence } from './persistence';
import { startUpdates, useUpdateState } from './updates';

export { UpdateBanner } from './UpdateBanner';
export { appliquer, onUpdateState, updateState, useUpdateState, type UpdateState } from './updates';
export { persistenceState, requestPersistence, type Persistence } from './persistence';

// The app itself shows UpdateBanner, which waits for the draft. One strip at a time.
function Strips() {
  return useUpdateState() === 'current' ? <InstallInvitation /> : null;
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

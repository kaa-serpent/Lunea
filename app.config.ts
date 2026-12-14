import type { ExpoConfig } from 'expo/config';
const config: ExpoConfig = {
  name: 'Lunea', slug: 'lunea', version: '0.1.0', orientation: 'portrait',
  icon: './assets/lunea-logo.png',
  scheme: 'lunea', userInterfaceStyle: 'automatic',
  ios: { bundleIdentifier: 'app.lunea.mobile', supportsTablet: true, infoPlist: {
    NSFaceIDUsageDescription: 'Déverrouiller votre journal privé.',
    ITSAppUsesNonExemptEncryption: true,
  } },
  android: { package: 'app.lunea.mobile', allowBackup: false, permissions: [] },
  updates: { enabled: false },
  plugins: [
    ['expo-sqlite', { useSQLCipher: true }],
    ['expo-secure-store', { configureAndroidBackup: false }],
    ['expo-local-authentication', { faceIDPermission: 'Déverrouiller votre journal privé.' }],
    'expo-notifications', 'react-native-libsodium', './plugins/with-private-data.cjs', './plugins/with-android-widget.cjs', './plugins/with-ios-widget.cjs',
  ],
};
export default config;

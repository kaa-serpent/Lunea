import type { ExpoConfig } from 'expo/config';
const preview = process.env.LUNEA_ANDROID_PREVIEW === '1';
// IPA re-signed with a free Apple account: no widget extension, no App Group.
const sideload = process.env.LUNEA_IOS_SIDELOAD === '1';
const build = Number(process.env.LUNEA_BUILD_NUMBER || 1);
if (!Number.isInteger(build) || build < 1) throw new Error('LUNEA_BUILD_NUMBER doit être un entier positif');
const config: ExpoConfig = {
  name: preview ? 'Lunea Test' : 'Lunea', slug: 'lunea', version: '0.1.0', orientation: 'portrait',
  icon: './assets/lunea-logo.png',
  scheme: 'lunea', userInterfaceStyle: 'automatic',
  ios: { bundleIdentifier: 'app.lunea.mobile', buildNumber: String(build), supportsTablet: true,
    ...(sideload ? {} : { entitlements: { 'com.apple.security.application-groups': ['group.app.lunea.mobile.widget'] } }),
    infoPlist: {
    NSFaceIDUsageDescription: 'Déverrouiller votre journal privé.',
    ITSAppUsesNonExemptEncryption: true,
  } },
  android: { package: preview ? 'app.lunea.mobile.preview' : 'app.lunea.mobile', versionCode: build, allowBackup: false, permissions: [] },
  updates: { enabled: false },
  plugins: [
    ['expo-sqlite', { useSQLCipher: true }],
    ['expo-secure-store', { configureAndroidBackup: false }],
    ['expo-local-authentication', { faceIDPermission: 'Déverrouiller votre journal privé.' }],
    'expo-notifications', 'react-native-libsodium', './plugins/with-private-data.cjs', './plugins/with-android-widget.cjs', ...(sideload ? [] : ['./plugins/with-ios-widget.cjs']),
  ],
};
export default config;

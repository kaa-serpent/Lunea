import type { ExpoConfig } from 'expo/config';
const config: ExpoConfig = {
  name: 'Lunea', slug: 'lunea', version: '1.0.0', platforms: ['web'],
  icon: './assets/lunea-logo.png', userInterfaceStyle: 'automatic',
  web: { bundler: 'metro', output: 'single', lang: 'fr', name: 'Lunea', shortName: 'Lunea' },
};
export default config;

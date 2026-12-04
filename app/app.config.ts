import type { ExpoConfig } from 'expo/config';
import buildNumber from './build-number.json';

// Drinkpicks app config. Bundle ID must be confirmed by Glen before the first
// TestFlight build (Linear GLE-244): it cannot change once the app exists in
// App Store Connect.
// Shown by iOS when the app first asks for the camera. Says what it is for, in plain words.
const CAMERA_TEXT = 'Drinkpicks uses the camera to scan the barcode on a bottle so it can add the bottle to your bar. Photos are not saved.';

const config: ExpoConfig = {
  name: 'Drinkpicks',
  slug: 'drinkpicks',
  scheme: 'drinkpicks',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/brand/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: '#140D0F',
  ios: {
    bundleIdentifier: 'com.futuremk.drinkpicks',
    // Local builds only (no cloud build service). npm run ios:archive bumps build-number.json.
    buildNumber: String(buildNumber.ios),
    appleTeamId: process.env.APPLE_TEAM_ID || undefined,
    // iPhone only for launch: iPad layouts are not tested, and Apple reviews them when enabled.
    supportsTablet: false,
    usesAppleSignIn: true,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      NSCameraUsageDescription: CAMERA_TEXT,
      UISupportedInterfaceOrientations: ['UIInterfaceOrientationPortrait'],
    },
  },
  android: {
    package: 'com.futuremk.drinkpicks',
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-audio',
    'expo-sharing',
    [
      'expo-camera',
      {
        cameraPermission: CAMERA_TEXT,
        recordAudioAndroid: false,
      },
    ],
    'expo-apple-authentication',
    ['expo-notifications', { sounds: [] }],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#140D0F',
        image: './assets/brand/splash-mark.png',
        imageWidth: 140,
      },
    ],
    'expo-font',
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    // Filled in later by Glen (Linear "Needs Glen" tickets). Empty = demo mode / no tag.
    totalWineAffiliateId: process.env.TOTALWINE_AFFILIATE_ID ?? '',
  },
};

export default config;

import type { ExpoConfig } from 'expo/config';
import buildNumber from './build-number.json';

// Drinkpicks app config. Bundle ID must be confirmed by Glen before the first
// TestFlight build (Linear GLE-244): it cannot change once the app exists in
// App Store Connect.
// Google sign-in client ID (public). Set in app/.env.local.
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';

// Shown by iOS when the app first asks for the camera. Says what it is for, in plain words.
const CAMERA_TEXT = 'Drinkpicks uses the camera to read the label or barcode on a bottle so it can add the bottle to your bar. A label photo is read on your phone, then deleted. It is never saved or uploaded.';
// Only shown if iOS ever asks. Picking one photo uses Apple's picker, which needs no access.
const PHOTOS_TEXT = 'Drinkpicks lets you pick a photo of a bottle label, a party cover or a party album photo. A label photo is read on your phone, then deleted. Cover and album photos are uploaded for your guests to see.';

const config: ExpoConfig = {
  name: 'Drinkpicks',
  slug: 'drinkpicks',
  scheme: 'drinkpicks',
  version: '1.1.0',
  orientation: 'portrait',
  icon: './assets/brand/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: '#140D0F',
  ios: {
    bundleIdentifier: 'com.futuremk.drinkpicks',
    // Local builds only (no cloud build service). npm run ios:archive bumps build-number.json.
    buildNumber: String(buildNumber.ios),
    appleTeamId: process.env.APPLE_TEAM_ID || undefined,
    // iPad: native app (not a scaled phone app). Wide windows get a centered readable column
    // (src/design/layout.ts). It rotates and runs in Split View and Slide Over, where it uses the phone layout.
    supportsTablet: true,
    requireFullScreen: false,
    usesAppleSignIn: true,
    // Shared with the widget and the iMessage app (plugins/with-native-extras.js).
    entitlements: { 'com.apple.security.application-groups': ['group.com.futuremk.drinkpicks'] },
    config: { usesNonExemptEncryption: false },
    // Apple privacy manifest: what the app collects (matches the App Privacy answers in docs/app-store)
    // and why it uses "required reason" APIs. No tracking.
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: [
        collected('NSPrivacyCollectedDataTypeName', true, ['NSPrivacyCollectedDataTypePurposeAppFunctionality']),
        collected('NSPrivacyCollectedDataTypePhysicalAddress', true, ['NSPrivacyCollectedDataTypePurposeAppFunctionality']),
        collected('NSPrivacyCollectedDataTypeOtherUserContactInfo', true, ['NSPrivacyCollectedDataTypePurposeAppFunctionality']),
        collected('NSPrivacyCollectedDataTypePhotosorVideos', true, ['NSPrivacyCollectedDataTypePurposeAppFunctionality']),
        collected('NSPrivacyCollectedDataTypeUserID', true, ['NSPrivacyCollectedDataTypePurposeAppFunctionality']),
        collected('NSPrivacyCollectedDataTypeDeviceID', true, ['NSPrivacyCollectedDataTypePurposeAppFunctionality']),
        collected('NSPrivacyCollectedDataTypeEmailAddress', true, ['NSPrivacyCollectedDataTypePurposeAppFunctionality']),
        collected('NSPrivacyCollectedDataTypeOtherUserContent', true, ['NSPrivacyCollectedDataTypePurposeAppFunctionality']),
        collected('NSPrivacyCollectedDataTypeCustomerSupport', true, ['NSPrivacyCollectedDataTypePurposeAppFunctionality']),
        collected('NSPrivacyCollectedDataTypeProductInteraction', false, ['NSPrivacyCollectedDataTypePurposeAnalytics']),
        collected('NSPrivacyCollectedDataTypeCrashData', true, ['NSPrivacyCollectedDataTypePurposeAppFunctionality']),
      ],
      NSPrivacyAccessedAPITypes: [
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1', '1C8F.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1'] },
      ],
    },
    infoPlist: {
      // Party-day countdown on the lock screen.
      NSSupportsLiveActivities: true,
      NSCameraUsageDescription: CAMERA_TEXT,
      // iPhone stays portrait. iPad turns every way, which multitasking (Split View) needs.
      UISupportedInterfaceOrientations: ['UIInterfaceOrientationPortrait'],
      'UISupportedInterfaceOrientations~ipad': [
        'UIInterfaceOrientationPortrait',
        'UIInterfaceOrientationPortraitUpsideDown',
        'UIInterfaceOrientationLandscapeLeft',
        'UIInterfaceOrientationLandscapeRight',
      ],
    },
  },
  android: {
    package: 'com.futuremk.drinkpicks',
  },
  plugins: [
    'expo-router',
    // Bar database encrypted on the phone (round 3, item 48).
    ['expo-sqlite', { useSQLCipher: true }],
    'expo-secure-store',
    // The only sound is a short clink while the app is open, so no background audio mode (App Review 2.5.4).
    ['expo-audio', { microphonePermission: false, enableBackgroundPlayback: false }],
    'expo-sharing',
    [
      'expo-camera',
      {
        cameraPermission: CAMERA_TEXT,
        recordAudioAndroid: false,
      },
    ],
    ['expo-image-picker', { photosPermission: PHOTOS_TEXT, cameraPermission: CAMERA_TEXT, microphonePermission: false }],
    'expo-apple-authentication',
    // Sign in with Google: iOS needs the reversed client ID as a URL scheme. Off when no client ID is set.
    ...(GOOGLE_IOS_CLIENT_ID ? [['@react-native-google-signin/google-signin', { iosUrlScheme: `com.googleusercontent.apps.${GOOGLE_IOS_CLIENT_ID.replace('.apps.googleusercontent.com', '')}` }] as [string, object]] : []),
    ['expo-notifications', { sounds: [] }],
    ['expo-local-authentication', { faceIDPermission: 'Drinkpicks uses Face ID to unlock the app when you turn on App Lock in Settings.' }],
    ['expo-calendar', { calendarPermission: 'Drinkpicks adds a party to your calendar when you tap Add to Calendar.', remindersPermission: false }],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#140D0F',
        image: './assets/brand/splash-mark.png',
        imageWidth: 140,
      },
    ],
    'expo-font',
    // Siri and Shortcuts (round 3, item 27).
    './plugins/with-siri-shortcuts.js',
    // Home screen widget, party-day countdown and the iMessage app (NY-11).
    './plugins/with-native-extras.js',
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

function collected(type: string, linked: boolean, purposes: string[]) {
  return { NSPrivacyCollectedDataType: type, NSPrivacyCollectedDataTypeLinked: linked, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: purposes };
}

export default config;

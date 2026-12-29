/* global __dirname */
const fs = require('node:fs');
const path = require('node:path');
const androidPackage = 'com.example.badminton.mobile';
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON || './google-services.json';
const firebasePath = path.resolve(__dirname, googleServicesFile);
const firebase = fs.existsSync(firebasePath);
if (process.env.GOOGLE_SERVICES_JSON && !firebase) {
  throw new Error('GOOGLE_SERVICES_JSON must point to an Android google-services.json file.');
}
if (firebase) {
  let androidConfig;
  try {
    androidConfig = JSON.parse(fs.readFileSync(firebasePath, 'utf8'));
  } catch {
    throw new Error('Cannot read Android google-services.json.');
  }
  if (!androidConfig.project_info?.project_number ||
      !androidConfig.client?.some(client => client.client_info?.android_client_info?.package_name === androidPackage)) {
    throw new Error('Expected Android google-services.json for ' + androidPackage);
  }
}

const iosPush = fs.existsSync(path.join(__dirname, 'GoogleService-Info.plist'));

// Expo's scene-based AppDelegate starts React in SceneDelegate. Configure Firebase
// before Expo registers its notification delegates, even on a cold launch.
function withIosFirebase(config) {
  const { withAppDelegate, withPodfile } = require('expo/config-plugins');
  withPodfile(config, mod => {
    if (!mod.modResults.contents.includes('$RNFirebaseAsStaticFramework')) {
      mod.modResults.contents = '$RNFirebaseAsStaticFramework = true\n' + mod.modResults.contents;
    }
    return mod;
  });
  return withAppDelegate(config, mod => {
    const { contents } = mod.modResults;
    if (contents.includes('FirebaseApp.configure()')) return mod;
    const anchor = 'return super.application(application, didFinishLaunchingWithOptions: launchOptions)';
    if (!contents.includes(anchor)) throw new Error('Cannot initialize Firebase in AppDelegate.swift');
    mod.modResults.contents = 'import FirebaseCore\n' + contents.replace(anchor,
      'if FirebaseApp.app() == nil { FirebaseApp.configure() }\n    ' + anchor);
    return mod;
  });
}

/** @type {import('expo/config').ExpoConfig} */
const config = {
  name: 'SHUTTLE',
  slug: 'badminton-mobile',
  icon: './assets/shuttle-icon.png',
  version: '0.1.0',
  scheme: 'sancau',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  platforms: ['android', 'ios'],
  extra: {
    androidPush: firebase,
    iosPush,
    eas: { projectId: '704a33e3-d083-4437-9d1b-b2f7cd641ee4' },
  },
  ios: {
    bundleIdentifier: 'com.example.badminton.mobile',
    ...(iosPush ? { googleServicesFile: './GoogleService-Info.plist' } : {}),
  },
  android: {
    adaptiveIcon: {
      foregroundImage: './assets/shuttle-foreground.png',
      backgroundColor: '#033E34',
    },
    ...(firebase ? { googleServicesFile } : {}),
    package: androidPackage,
  },
  plugins: [
    'expo-router',
    ...(iosPush ? [withIosFirebase] : []),
    ['expo-notifications', { defaultChannel: 'shuttle' }],
    'expo-status-bar',
    'expo-font',
    'expo-secure-store',
    'expo-image-picker',
    ['expo-location', {
      locationWhenInUsePermission: 'SHUTTLE dùng vị trí của bạn để tính khoảng cách đến sân.',
      locationAlwaysPermission: false,
      locationAlwaysAndWhenInUsePermission: false,
      motionUsagePermission: false,
    }],
    ['expo-build-properties', {
      ...(iosPush ? { ios: { useFrameworks: 'static' } } : {}),
      android: {
        // Local development uses HTTP; switch to HTTPS for deployment and rebuild.
        usesCleartextTraffic: process.env.EXPO_PUBLIC_API_URL?.startsWith('http://') ?? false,
      },
    }],
  ],
};

module.exports = config;

/* global __dirname */
const fs = require('node:fs');
const path = require('node:path');
const firebase = fs.existsSync(path.join(__dirname, 'google-services.json'));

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
  version: '0.1.0',
  scheme: 'sancau',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  platforms: ['android', 'ios'],
  extra: { androidPush: firebase, iosPush },
  ios: {
    bundleIdentifier: 'com.example.badminton.mobile',
    ...(iosPush ? { googleServicesFile: './GoogleService-Info.plist' } : {}),
  },
  android: {
    ...(firebase ? { googleServicesFile: './google-services.json' } : {}),
    package: 'com.example.badminton.mobile',
  },
  plugins: [
    'expo-router',
    ...(iosPush ? [withIosFirebase] : []),
    ['expo-notifications', { defaultChannel: 'shuttle' }],
    'expo-status-bar',
    'expo-font',
    'expo-secure-store',
    'expo-image-picker',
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

/* global __dirname */
const fs = require('node:fs');
const path = require('node:path');
const firebase = fs.existsSync(path.join(__dirname, 'google-services.json'));

/** @type {import('expo/config').ExpoConfig} */
const config = {
  name: 'SHUTTLE',
  slug: 'badminton-mobile',
  version: '0.1.0',
  scheme: 'sancau',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  platforms: ['android', 'ios'],
  extra: { androidPush: firebase },
  android: {
    ...(firebase ? { googleServicesFile: './google-services.json' } : {}),
    package: 'com.example.badminton.mobile',
  },
  plugins: [
    'expo-router',
    ['expo-notifications', { defaultChannel: 'shuttle' }],
    'expo-status-bar',
    'expo-font',
    'expo-secure-store',
    'expo-image-picker',
    ['expo-build-properties', {
      android: {
        // Local development uses HTTP; switch to HTTPS for deployment and rebuild.
        usesCleartextTraffic: process.env.EXPO_PUBLIC_API_URL?.startsWith('http://') ?? false,
      },
    }],
  ],
};

module.exports = config;

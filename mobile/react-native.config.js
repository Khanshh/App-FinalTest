/* global __dirname */
const fs = require('node:fs');
const path = require('node:path');

// Android already has an FCM receiver in expo-notifications.
const ios = fs.existsSync(path.join(__dirname, 'GoogleService-Info.plist'));
const platforms = { android: null, ...(!ios && { ios: null }) };
module.exports = {
  dependencies: {
    '@react-native-firebase/app': { platforms },
    '@react-native-firebase/messaging': { platforms },
  },
};

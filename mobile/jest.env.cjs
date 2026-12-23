process.env.EXPO_PUBLIC_API_URL = 'http://10.0.2.2:8080/api/v1';
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
require('react-native-gesture-handler/jestSetup');
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('@shopify/react-native-skia', () => ({
  Canvas: () => null, Path: 'Path', Circle: 'Circle', Group: 'Group', Rect: 'Rect', Oval: 'Oval',
  LinearGradient: 'LinearGradient', vec: (x, y) => ({x, y}),
}));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => {}), impactAsync: jest.fn(async () => {}),
  notificationAsync: jest.fn(async () => {}), ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: ({children}) => children,
}));

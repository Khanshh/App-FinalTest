import { renderHook, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as messaging from '@react-native-firebase/messaging';
import { notificationsApi, type InboxNotification } from './api';
import type { LoginSession } from '@/features/auth/api';
import { usePushNotifications } from './usePushNotifications';

jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  return Object.create(actual, { Platform: { value: { ...actual.Platform, OS: 'ios' } } });
});
jest.mock('expo-constants', () => ({ expoConfig: { extra: { iosPush: true } } }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@react-native-firebase/messaging', () => ({
  getMessaging: () => 'client',
  setAPNSToken: jest.fn(),
  getToken: jest.fn(async () => 'firebase-token'),
  onTokenRefresh: jest.fn(() => jest.fn()),
}));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { NONE: 0 },
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: () => ({ remove: jest.fn() }),
  getLastNotificationResponse: () => ({
    notification: { request: { content: {}, trigger: { type: 'push', payload: {
      recipientId: 'customer', notificationId: '86401d95-72e8-46f1-845b-73b122441fa6',
    } } } },
  }),
  clearLastNotificationResponse: jest.fn(),
  addPushTokenListener: () => ({ remove: jest.fn() }),
  getPermissionsAsync: async () => ({ status: 'granted', granted: true }),
  getDevicePushTokenAsync: async () => ({ type: 'ios', data: 'apple-token' }),
}));

it('registers only the Firebase token on iOS and resolves the APNs tap through the inbox', async () => {
  const register = jest.spyOn(notificationsApi, 'register').mockResolvedValue(true);
  jest.spyOn(notificationsApi, 'read').mockResolvedValue({
    targetKind: 'conversation', targetId: 'conversation-id',
  } as InboxNotification);
  const session = { userId: 'customer', accessToken: 'access' } as LoginSession;
  const view = await renderHook(() => usePushNotifications(session, true));
  await waitFor(() => expect(view.result.current).toBe('active'));
  expect(messaging.setAPNSToken).toHaveBeenCalledWith('client', 'apple-token');
  expect(register).toHaveBeenCalledTimes(1);
  expect(register).toHaveBeenCalledWith('access', 'firebase-token');
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/messages/[conversationId]', params: { conversationId: 'conversation-id' },
  });
});

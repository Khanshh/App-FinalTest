import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';

import type { LoginSession } from '@/features/auth/api';
import { notificationsApi, type InboxNotification } from './api';
import { usePushNotifications } from './usePushNotifications';

jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  return Object.create(actual, { Platform: { value: { ...actual.Platform, OS: 'android' } } });
});
jest.mock('expo-constants', () => ({ expoConfig: { extra: { androidPush: true } } }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4, NONE: 0 },
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getDevicePushTokenAsync: jest.fn(),
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(),
  clearLastNotificationResponse: jest.fn(),
}));

const session = { userId: 'alice', accessToken: 'access' } as LoginSession;
const notificationId = '86401d95-72e8-46f1-845b-73b122441fa6';

function response(recipientId: string) {
  return {
    actionIdentifier: 'default',
    notification: { date: Date.now(), request: {
      identifier: notificationId, trigger: null, content: {
        data: { recipientId, notificationId }, title: null, subtitle: null, body: null,
        categoryIdentifier: null, sound: null, threadIdentifier: null,
      },
    } },
  } satisfies Notifications.NotificationResponse;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(notificationsApi, 'register').mockResolvedValue(true);
  jest.spyOn(notificationsApi, 'unregister').mockResolvedValue(undefined);
  jest.spyOn(notificationsApi, 'read').mockResolvedValue({
    targetKind: 'checkout', targetId: 'booking',
  } as InboxNotification);
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({
    status: 'granted', granted: true,
  } as Notifications.NotificationPermissionsStatus);
  jest.mocked(Notifications.getDevicePushTokenAsync).mockResolvedValue({ type: 'android', data: 'fcm' });
  jest.mocked(Notifications.getLastNotificationResponse).mockReturnValue(null);
});

afterEach(() => { jest.restoreAllMocks(); });

test('registers the native token, handles rotation and unregisters on opt-out', async () => {
  const view = await renderHook((enabled: boolean) => usePushNotifications(session, enabled), {
    initialProps: true,
  });
  await waitFor(() => expect(view.result.current).toBe('active'));
  expect(notificationsApi.register).toHaveBeenCalledWith('access', 'fcm');
  const rotated = jest.mocked(Notifications.addPushTokenListener).mock.calls[0][0];
  await act(async () => { rotated({ type: 'android', data: 'fcm' }); });
  expect(notificationsApi.register).toHaveBeenCalledTimes(1);
  await act(async () => { rotated({ type: 'android', data: 'new' }); });
  expect(notificationsApi.register).toHaveBeenLastCalledWith('access', 'new');
  await view.rerender(false);
  await waitFor(() => expect(view.result.current).toBe('off'));
  expect(notificationsApi.unregister).toHaveBeenCalledWith('access');
});

test('denying permission removes the previous registration', async () => {
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({
    status: 'undetermined', granted: false,
  } as Notifications.NotificationPermissionsStatus);
  jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValue({
    status: 'denied', granted: false,
  } as Notifications.NotificationPermissionsStatus);
  const view = await renderHook(() => usePushNotifications(session, true));
  await waitFor(() => expect(view.result.current).toBe('blocked'));
  expect(notificationsApi.unregister).toHaveBeenCalledWith('access');
  expect(notificationsApi.register).not.toHaveBeenCalled();
});

test('shows when the API has no Firebase configuration', async () => {
  jest.mocked(notificationsApi.register).mockResolvedValue(false);
  const view = await renderHook(() => usePushNotifications(session, true));
  await waitFor(() => expect(view.result.current).toBe('server'));
});

test('a tap for another account cannot mark an item read or navigate', async () => {
  jest.mocked(Notifications.getLastNotificationResponse).mockReturnValue(response('bob'));
  const view = await renderHook(() => usePushNotifications(session, true));
  await waitFor(() => expect(view.result.current).toBe('active'));
  expect(notificationsApi.read).not.toHaveBeenCalled();
  expect(router.push).not.toHaveBeenCalled();
});

test('a cold-start tap resolves the booking once and ignores a different account', async () => {
  jest.mocked(Notifications.getLastNotificationResponse).mockReturnValue(response('alice'));
  const view = await renderHook(() => usePushNotifications(session, true));
  await waitFor(() => expect(view.result.current).toBe('active'));
  const tap = jest.mocked(Notifications.addNotificationResponseReceivedListener).mock.calls[0][0];
  await act(async () => { tap(response('alice')); tap(response('bob')); });
  expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
  expect(notificationsApi.read).toHaveBeenCalledTimes(1);
  expect(notificationsApi.read).toHaveBeenCalledWith('access', notificationId);
  expect(router.push).toHaveBeenCalledTimes(1);
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/booking/[bookingId]', params: { bookingId: 'booking' },
  });
});

test('a stale Android tap after opt-out does not navigate or mark notifications read', async () => {
  jest.mocked(Notifications.getLastNotificationResponse).mockReturnValue(response('alice'));
  const view = await renderHook(() => usePushNotifications(session, false));
  await waitFor(() => expect(view.result.current).toBe('off'));
  expect(notificationsApi.read).not.toHaveBeenCalled();
  expect(router.push).not.toHaveBeenCalled();
});

test('a disabled Android notification channel unregisters the device', async () => {
  jest.mocked(Notifications.setNotificationChannelAsync).mockResolvedValueOnce({
    importance: 0, // Android IMPORTANCE_NONE
  } as Notifications.NotificationChannel);
  const view = await renderHook(() => usePushNotifications(session, true));
  await waitFor(() => expect(view.result.current).toBe('blocked'));
  expect(notificationsApi.unregister).toHaveBeenCalledWith('access');
  expect(notificationsApi.register).not.toHaveBeenCalled();
});

test('opens a new message from a cold start and configures the Android channel', async () => {
  jest.mocked(Notifications.getLastNotificationResponse).mockReturnValue(response('alice'));
  jest.mocked(notificationsApi.read).mockResolvedValue({
    targetKind: 'conversation', targetId: 'thread',
  } as InboxNotification);
  await renderHook(() => usePushNotifications(session, true));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith({
    pathname: '/messages/[conversationId]', params: { conversationId: 'thread' },
  }));
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith('shuttle',
    expect.objectContaining({ importance: 4, sound: 'default', enableVibrate: true }));
});

test('identifies an APK built before Firebase was configured instead of retrying a network error', async () => {
  jest.mocked(Notifications.getDevicePushTokenAsync)
    .mockRejectedValueOnce(new Error('Unable to get Firebase Messaging instance. Did you configure googleServicesFile?'));
  const view = await renderHook(() => usePushNotifications(session, true));
  await waitFor(() => expect(view.result.current).toBe('setup'));
  expect(notificationsApi.register).not.toHaveBeenCalled();
});

test('opens a cold-start Android message with the IDs in the FCM trigger', async () => {
  const tap = response('alice');
  const request = tap.notification.request;
  jest.mocked(Notifications.getLastNotificationResponse).mockReturnValue({
    ...tap,
    notification: { ...tap.notification, request: {
      ...request,
      content: { ...request.content, data: {} },
      trigger: { type: 'push', remoteMessage: {
        data: request.content.data, collapseKey: null, from: null, messageId: 'message', messageType: null,
        originalPriority: 1, priority: 1, sentTime: 0, to: null, ttl: 3600, notification: null,
      } },
    } },
  });
  await renderHook(() => usePushNotifications(session, true));
  await waitFor(() => expect(notificationsApi.read).toHaveBeenCalledWith('access', notificationId));
});

import Constants from 'expo-constants';
import type { DevicePushToken, NotificationRequest, NotificationResponse } from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import type { LoginSession } from '@/features/auth/api';
import { queryClient } from '@/lib/queryClient';
import { inboxKey, notificationsApi } from './api';
import { notificationTarget } from './target';

export type PushStatus = 'signedOut' | 'setup' | 'unavailable' | 'syncing' | 'off' | 'blocked' | 'active' | 'server' | 'error';

const supported = Constants.executionEnvironment !== 'storeClient' && (
  Platform.OS === 'android' ||
  (Platform.OS === 'ios' && Constants.expoConfig?.extra?.iosPush === true)
);

function pushData(request: NotificationRequest) {
  const trigger = request.trigger;
  if (trigger && 'type' in trigger && trigger.type === 'push') {
    if (trigger.payload) return trigger.payload;
    if (trigger.remoteMessage?.data?.notificationId) return trigger.remoteMessage.data;
  }
  return request.content.data ?? {};
}
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function usePushNotifications(session: LoginSession | null, enabled: boolean): PushStatus {
  const [status, setStatus] = useState<PushStatus>('syncing');
  const userId = session?.userId;
  const token = session?.accessToken;

  useEffect(() => {
    if (!supported || !userId || !token) return;
    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const subscriptions: { remove(): void }[] = [];
    const invalidate = () => Promise.all([
      queryClient.invalidateQueries({ queryKey: inboxKey(userId) }),
      queryClient.invalidateQueries({ queryKey: ['messages', userId] }),
      queryClient.invalidateQueries({ queryKey: ['messages', 'history', userId] }),
    ]);

    function start() {
      if (!active) return;
      // Loading this module in Expo Go or a previous native build can throw at import time.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const notifications: typeof import('expo-notifications') = require('expo-notifications');
      notifications.setNotificationHandler({
        handleNotification: async notification => {
          const show = active && enabled && pushData(notification.request).recipientId === userId;
          if (show) void invalidate();
          return {
            shouldPlaySound: show, shouldShowBanner: show, shouldShowList: show, shouldSetBadge: false,
          };
        },
      });
      subscriptions.push({ remove: () => notifications.setNotificationHandler(null) });

      let handled: string | undefined;
      async function open(response: NotificationResponse) {
        const { recipientId, notificationId } = pushData(response.notification.request);
        notifications.clearLastNotificationResponse();
        if (!active || !enabled || recipientId !== userId || typeof notificationId !== 'string'
          || !uuid.test(notificationId) || notificationId === handled) return;
        handled = notificationId;
        // Resolve the target from the signed-in user's inbox. Never navigate to a URL from FCM.
        const item = await notificationsApi.read(token!, notificationId).catch(() => null);
        if (!active || handled !== notificationId) return;
        void invalidate();
        router.push((item && notificationTarget(item)) ?? '/notifications');
      }

      subscriptions.push(notifications.addNotificationResponseReceivedListener(open));
      const last = notifications.getLastNotificationResponse();
      if (last) void open(last);

      let registeredToken: string | undefined;
      async function sync(rotated?: DevicePushToken): Promise<PushStatus> {
        if (!enabled) {
          await notificationsApi.unregister(token!);
          return 'off';
        }
        const channel = Platform.OS === 'android' ? await notifications.setNotificationChannelAsync('shuttle', {
          name: 'SHUTTLE', importance: notifications.AndroidImportance.HIGH, sound: 'default',
          enableVibrate: true,
        }) : null;
        // A development client can load JS from a Metro host without google-services.json.
        // Probe the installed binary before prompting for permission in that case.
        let device = rotated;
        if (!device && Platform.OS === 'android' && !Constants.expoConfig?.extra?.androidPush) {
          device = await notifications.getDevicePushTokenAsync();
        }
        if (!active) return 'off';
        let permission = await notifications.getPermissionsAsync();
        if (active && permission.status === 'undetermined') {
          permission = await notifications.requestPermissionsAsync();
        }
        if (!active) return 'off';
        if (!permission.granted || channel?.importance === notifications.AndroidImportance.NONE) {
          await notificationsApi.unregister(token!);
          registeredToken = undefined;
          return 'blocked';
        }
        device ??= await notifications.getDevicePushTokenAsync();
        if (!active || (device.type !== 'android' && device.type !== 'ios')) return 'unavailable';
        let fcmToken = device.data;
        if (device.type === 'ios') {
          // Expo returns an APNs token on iOS. Only the Firebase token belongs in the outbox.
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const messaging: typeof import('@react-native-firebase/messaging') = require('@react-native-firebase/messaging');
          const instance = messaging.getMessaging();
          await messaging.setAPNSToken(instance, device.data);
          fcmToken = await messaging.getToken(instance);
          if (active && !watchingToken) {
            const remove = messaging.onTokenRefresh(instance, () => refresh());
            subscriptions.push({ remove });
            watchingToken = true;
          }
        }
        if (!active) return 'off';
        // Expo also emits a token event when getDevicePushTokenAsync resolves on Android.
        if (rotated?.type === 'android' && registeredToken === fcmToken) return 'active';
        const registered = await notificationsApi.register(token!, fcmToken);
        registeredToken = registered ? fcmToken : undefined;
        return registered ? 'active' : 'server';
      }

      // Serialize token refreshes and permission changes, including resume after the Android prompt.
      let watchingToken = false;
      let queue = Promise.resolve();
      function refresh(rotated?: DevicePushToken) {
        queue = queue.then(async () => {
          if (!active) return;
          clearTimeout(retry);
          try {
            const result = await sync(rotated);
            if (active) setStatus(result);
          } catch (error) {
            if (!active) return;
            if (Platform.OS === 'android' && error instanceof Error &&
                /googleServicesFile|Default FirebaseApp|Firebase Messaging instance/i.test(error.message)) {
              setStatus('setup');
              return;
            }
            setStatus('error');
            retry = setTimeout(refresh, 30_000);
          }
        });
      }
      subscriptions.push(AppState.addEventListener('change', state => {
        if (state === 'active') {
          void invalidate();
          refresh();
        }
      }));
      if (enabled) subscriptions.push(notifications.addPushTokenListener(refresh));
      setStatus('syncing');
      refresh();
    }

    void Promise.resolve().then(start).catch(() => { if (active) setStatus('error'); });
    return () => {
      active = false;
      clearTimeout(retry);
      subscriptions.forEach(sub => sub.remove());
    };
  }, [userId, token, enabled]);

  if (!supported) return 'unavailable';
  return userId ? status : 'signedOut';
}

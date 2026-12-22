import Constants from 'expo-constants';
import type { DevicePushToken, NotificationResponse } from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import type { LoginSession } from '@/features/auth/api';
import { queryClient } from '@/lib/queryClient';
import { inboxKey, notificationsApi } from './api';
import { bookingTarget } from './target';

export type PushStatus = 'signedOut' | 'unavailable' | 'syncing' | 'off' | 'blocked' | 'active' | 'server' | 'error';

const supported = Platform.OS === 'android' && Constants.executionEnvironment !== 'storeClient'
  && Constants.expoConfig?.extra?.androidPush === true;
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
    const invalidate = () => queryClient.invalidateQueries({ queryKey: inboxKey(userId) });

    function start() {
      if (!active) return;
      // Loading this module in Expo Go or a previous native build can throw at import time.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const notifications: typeof import('expo-notifications') = require('expo-notifications');
      notifications.setNotificationHandler({
        handleNotification: async notification => {
          const show = active && enabled && notification.request.content.data?.recipientId === userId;
          if (show) void invalidate();
          return {
            shouldPlaySound: show, shouldShowBanner: show, shouldShowList: show, shouldSetBadge: false,
          };
        },
      });
      subscriptions.push({ remove: () => notifications.setNotificationHandler(null) });

      let handled: string | undefined;
      async function open(response: NotificationResponse) {
        const { recipientId, notificationId } = response.notification.request.content.data ?? {};
        notifications.clearLastNotificationResponse();
        if (!active || !enabled || recipientId !== userId || typeof notificationId !== 'string'
          || !uuid.test(notificationId) || notificationId === handled) return;
        handled = notificationId;
        // Resolve the target from the signed-in user's inbox. Never navigate to a URL from FCM.
        const item = await notificationsApi.read(token!, notificationId).catch(() => null);
        if (!active || handled !== notificationId) return;
        void invalidate();
        router.push((item && bookingTarget(item)) ?? '/notifications');
      }

      subscriptions.push(notifications.addNotificationResponseReceivedListener(open));
      const last = notifications.getLastNotificationResponse();
      if (last) void open(last);

      async function sync(rotated?: DevicePushToken): Promise<PushStatus> {
        if (!enabled) {
          await notificationsApi.unregister(token!);
          return 'off';
        }
        const channel = await notifications.setNotificationChannelAsync('shuttle', {
          name: 'Sân Cầu', importance: notifications.AndroidImportance.HIGH, sound: 'default',
        });
        let permission = await notifications.getPermissionsAsync();
        if (active && permission.status === 'undetermined') {
          permission = await notifications.requestPermissionsAsync();
        }
        if (!active) return 'off';
        if (!permission.granted || channel?.importance === notifications.AndroidImportance.NONE) {
          await notificationsApi.unregister(token!);
          return 'blocked';
        }
        const device = rotated ?? await notifications.getDevicePushTokenAsync();
        if (!active || device.type !== 'android') return 'unavailable';
        return await notificationsApi.register(token!, device.data) ? 'active' : 'server';
      }

      // Serialize token refreshes and permission changes, including resume after the Android prompt.
      let queue = Promise.resolve();
      function refresh(rotated?: DevicePushToken) {
        queue = queue.then(async () => {
          if (!active) return;
          clearTimeout(retry);
          try {
            const result = await sync(rotated);
            if (active) setStatus(result);
          } catch {
            if (!active) return;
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

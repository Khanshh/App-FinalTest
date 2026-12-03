import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { http } from '@/lib/http';
import { theme } from '@/theme/theme';
import { notificationsApi, type InboxNotification } from '../api';
import { NotificationBell } from '../NotificationBell';
import { NotificationsScreen } from './NotificationsScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
// Loading the native list and Paper on a Windows-mounted workspace can exceed Jest's 5s default.
jest.setTimeout(60_000);

async function openInbox() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
  await render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider>
        <PaperProvider theme={theme} settings={{ icon: () => null }}>
          <NotificationBell /><NotificationsScreen />
        </PaperProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => jest.restoreAllMocks());

it('groups dates and keeps the Home badge in sync after reading one and all', async () => {
  await openInbox();
  const bell = await screen.findByLabelText('Thông báo, 2 chưa đọc');
  await fireEvent.press(bell);
  expect(router.push).toHaveBeenCalledWith('/notifications');
  expect(await screen.findByText('HÔM NAY')).toBeTruthy();
  expect(screen.getByText('TRƯỚC ĐÓ')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText(/^Nhắc lịch chơi, chưa đọc/));
  await screen.findByLabelText('Thông báo, 1 chưa đọc');
  const [first] = (await notificationsApi.list(0)).items;
  expect(first.readAt).not.toBeNull();
  expect((await notificationsApi.read(first.id)).readAt).toBe(first.readAt);
  await fireEvent.press(screen.getByText('Đọc tất cả'));
  await screen.findByLabelText('Thông báo');
  expect(await notificationsApi.readAll()).toEqual({ updatedCount: 0 });
  expect((await notificationsApi.list(0)).items[0].readAt).toBe(first.readAt);
});

it('shows loading, reports failure and retries into the empty state', async () => {
  let rejectLoad!: (error: Error) => void;
  jest.spyOn(notificationsApi, 'list')
    .mockImplementationOnce(() => new Promise((_, reject) => { rejectLoad = reject; }))
    .mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 0 });
  await openInbox();
  expect(screen.getByText('Đang tải dữ liệu…')).toBeTruthy();
  await act(async () => rejectLoad(new Error('Mất kết nối')));
  await screen.findByText('Mất kết nối');
  await fireEvent.press(screen.getByText('Thử lại'));
  expect(await screen.findByText('Chưa có thông báo')).toBeTruthy();
  expect(screen.queryByText('Bạn đã xem hết thông báo')).toBeNull();
});

it('retains the first page when loading more fails and retries the next page', async () => {
  const items: InboxNotification[] = (await notificationsApi.list(0, 2)).items;
  const list = jest.spyOn(notificationsApi, 'list')
    .mockResolvedValueOnce({ items: [items[0]], page: 0, size: 1, totalElements: 2 })
    .mockRejectedValueOnce(new Error('Không tải được trang sau'))
    .mockResolvedValue({ items: [items[1]], page: 1, size: 1, totalElements: 2 });
  await openInbox();
  await fireEvent.press(await screen.findByText('Tải thêm'));
  await screen.findByText('Không tải được trang sau');
  expect(screen.getByText(items[0].title)).toBeTruthy();
  await fireEvent.press(screen.getByText('Thử lại'));
  await screen.findByText(items[1].title);
  expect(await screen.findByText('Bạn đã xem hết thông báo')).toBeTruthy();
  expect(list.mock.calls.map(([page]) => page)).toEqual([0, 1, 1]);
});

it('propagates production API failures without using demo data', async () => {
  jest.replaceProperty(globalThis as typeof globalThis & { __DEV__: boolean }, '__DEV__', false);
  const error = new Error('Unauthorized');
  const get = jest.spyOn(http, 'get').mockRejectedValue(error);
  const patch = jest.spyOn(http, 'patch').mockRejectedValue(error);
  await expect(notificationsApi.list(0)).rejects.toBe(error);
  await expect(notificationsApi.unreadCount()).rejects.toBe(error);
  await expect(notificationsApi.read('id')).rejects.toBe(error);
  await expect(notificationsApi.readAll()).rejects.toBe(error);
  expect(get.mock.calls.map(([path]) => path)).toEqual(['/notifications', '/notifications/unread-count']);
  expect(patch.mock.calls.map(([path]) => path)).toEqual(['/notifications/id/read', '/notifications/read-all']);
});

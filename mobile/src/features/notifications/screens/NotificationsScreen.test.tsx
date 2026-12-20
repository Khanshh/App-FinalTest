import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useSession } from '@/features/auth/SessionProvider';
import { http } from '@/lib/http';
import { theme } from '@/theme/theme';
import { notificationsApi, type InboxNotification } from '../api';
import { NotificationBell } from '../NotificationBell';
import { NotificationsScreen } from './NotificationsScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('@/features/auth/SessionProvider', () => ({ useSession: jest.fn() }));
jest.setTimeout(60_000);

const item: InboxNotification = {
  id: '123', type: 'booking', title: 'Nhắc lịch chơi', body: 'Sân 3',
  targetKind: null, targetId: null, createdAt: new Date().toISOString(), readAt: null,
};
const clients: QueryClient[] = [];

async function openInbox(loggedIn = true) {
  jest.mocked(useSession).mockReturnValue({
    session: loggedIn ? { userId: 'user-a', accessToken: 'token-a' } as ReturnType<typeof useSession>['session'] : null,
    signIn: jest.fn(), signOut: jest.fn(),
  });
  const client = new QueryClient({ defaultOptions: {
    queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity },
  } });
  clients.push(client);
  const view = await render(<QueryClientProvider client={client}>
    <SafeAreaProvider><PaperProvider theme={theme} settings={{ icon: () => null }}>
      <NotificationBell /><NotificationsScreen />
    </PaperProvider></SafeAreaProvider>
  </QueryClientProvider>);
  return { client, ...view };
}

afterEach(() => {
  clients.splice(0).forEach(client => client.clear());
  jest.restoreAllMocks();
});

it('loads the authenticated inbox and marks a notification read', async () => {
  jest.spyOn(notificationsApi, 'list').mockResolvedValue({ items: [item], page: 0, size: 20, totalElements: 1 });
  jest.spyOn(notificationsApi, 'unreadCount').mockResolvedValue({ unreadCount: 1 });
  const read = jest.spyOn(notificationsApi, 'read').mockResolvedValue({ ...item, readAt: new Date().toISOString() });
  await openInbox();
  await fireEvent.press(await screen.findByLabelText('Thông báo, 1 chưa đọc'));
  expect(router.push).toHaveBeenCalledWith('/notifications');
  await fireEvent.press(await screen.findByLabelText(/^Nhắc lịch chơi, chưa đọc/));
  expect(read).toHaveBeenCalledWith('token-a', item.id);
});

it('asks for confirmation and deletes only after confirmation', async () => {
  jest.spyOn(notificationsApi, 'list').mockResolvedValue({ items: [item], page: 0, size: 20, totalElements: 1 });
  jest.spyOn(notificationsApi, 'unreadCount').mockResolvedValue({ unreadCount: 1 });
  const remove = jest.spyOn(notificationsApi, 'delete').mockResolvedValue();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await openInbox();
  await fireEvent.press(await screen.findByLabelText('Xóa Nhắc lịch chơi'));
  expect(remove).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0][2]!;
  await act(async () => buttons.find(button => button.text === 'Xóa')!.onPress!());
  expect(remove).toHaveBeenCalledWith('token-a', item.id);
});

it('does not request private notifications for guests', async () => {
  const list = jest.spyOn(notificationsApi, 'list');
  const count = jest.spyOn(notificationsApi, 'unreadCount');
  await openInbox(false);
  expect(screen.getByText('Vui lòng đăng nhập để xem thông báo.')).toBeTruthy();
  expect(list).not.toHaveBeenCalled();
  expect(count).not.toHaveBeenCalled();
});

it('isolates cached inbox data when switching accounts', async () => {
  const list = jest.spyOn(notificationsApi, 'list').mockImplementation(async token => ({
    items: token === 'token-a' ? [item] : [], page: 0, size: 20, totalElements: token === 'token-a' ? 1 : 0,
  }));
  jest.spyOn(notificationsApi, 'unreadCount').mockResolvedValue({ unreadCount: 0 });
  const { client, rerender } = await openInbox();
  expect(await screen.findByText('Nhắc lịch chơi')).toBeTruthy();
  jest.mocked(useSession).mockReturnValue({
    session: { userId: 'user-b', accessToken: 'token-b' } as ReturnType<typeof useSession>['session'],
    signIn: jest.fn(), signOut: jest.fn(),
  });
  await rerender(<QueryClientProvider client={client}>
    <SafeAreaProvider><PaperProvider theme={theme} settings={{ icon: () => null }}>
      <NotificationBell /><NotificationsScreen />
    </PaperProvider></SafeAreaProvider>
  </QueryClientProvider>);
  expect(await screen.findByText('Chưa có thông báo')).toBeTruthy();
  expect(screen.queryByText('Nhắc lịch chơi')).toBeNull();
  expect(list).toHaveBeenCalledWith('token-b', 0, 20, expect.anything());
});

it('uses the backend with bearer credentials for every operation', async () => {
  const get = jest.spyOn(http, 'get').mockResolvedValue({ data: {} });
  const patch = jest.spyOn(http, 'patch').mockResolvedValue({ data: {} });
  const del = jest.spyOn(http, 'delete').mockResolvedValue({ data: {} });
  await notificationsApi.list('secret', 0);
  await notificationsApi.unreadCount('secret');
  await notificationsApi.read('secret', '123');
  await notificationsApi.readAll('secret');
  await notificationsApi.delete('secret', '123');
  expect(get.mock.calls[0][1]?.headers).toEqual({ Authorization: 'Bearer secret' });
  expect(get.mock.calls[1][1]?.headers).toEqual({ Authorization: 'Bearer secret' });
  expect(patch.mock.calls[0][2]?.headers).toEqual({ Authorization: 'Bearer secret' });
  expect(patch.mock.calls[1][2]?.headers).toEqual({ Authorization: 'Bearer secret' });
  expect(del.mock.calls[0][1]?.headers).toEqual({ Authorization: 'Bearer secret' });
});

it('opens a paid booking from the owner inbox', async () => {
  const report = { ...item, targetKind: 'owner_booking', targetId: 'booking-1', readAt: item.createdAt };
  jest.spyOn(notificationsApi, 'list').mockResolvedValue({ items: [report], page: 0, size: 20, totalElements: 1 });
  jest.spyOn(notificationsApi, 'unreadCount').mockResolvedValue({ unreadCount: 0 });
  await openInbox();
  await fireEvent.press(await screen.findByLabelText(/^Nhắc lịch chơi, đã đọc/));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/owner/bookings/[id]', params: { id: 'booking-1' } });
});

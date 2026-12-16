import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import HomeRoute from '@/app/home';
import { HomeScreen } from './HomeScreen';

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('@/features/notifications/NotificationBell', () => ({ NotificationBell: () => null }));
const mockProfile = { userId: 'current', fullName: 'Mai Anh' };
jest.mock('@/features/account/AccountProvider', () => ({
  useAccount: () => ({ profile: mockProfile }),
}));
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: { userId: 'current', email: 'example@gmail.com' } }),
}));

it('shows the demo Home without requiring a backend', async () => {
  await render(
    <SafeAreaProvider>
      <PaperProvider><HomeScreen fullName="Mai Anh" /></PaperProvider>
    </SafeAreaProvider>,
  );
  expect(screen.queryByText('Dữ liệu minh họa')).toBeNull();
  expect(screen.queryByText('Xem thử thanh toán QR')).toBeNull();
  expect(screen.getByText('Mai Anh')).toBeTruthy();
  expect(screen.getByText('Tân Bình Arena')).toBeTruthy();
  expect(screen.getByText('Giờ sáng giảm 20%')).toBeTruthy();
  expect(screen.getByLabelText('Tìm sân')).toBeTruthy();
  expect(screen.getByLabelText('Tài khoản')).toBeTruthy();
  expect(screen.getByLabelText('Lịch đặt, chưa khả dụng')).toBeTruthy();
});

it('greets the signed-in profile and omits another account’s cached name', async () => {
  const route = () => <SafeAreaProvider><PaperProvider><HomeRoute /></PaperProvider></SafeAreaProvider>;
  const view = await render(route());
  expect(screen.getByText('Mai Anh')).toBeTruthy();
  expect(screen.queryByText('example@gmail.com')).toBeNull();
  expect(screen.queryByText('Đăng xuất')).toBeNull();
  mockProfile.userId = 'previous';
  try {
    await view.rerender(route());
    expect(screen.getByText('Chào buổi sáng')).toBeTruthy();
    expect(screen.queryByText('Mai Anh')).toBeNull();
  } finally {
    mockProfile.userId = 'current';
  }
});

it('opens the inbox from the signed-in home', async () => {
  await render(<SafeAreaProvider><PaperProvider><HomeRoute /></PaperProvider></SafeAreaProvider>);
  await fireEvent.press(screen.getByLabelText('Tin nhắn'));
  expect(router.replace).toHaveBeenCalledWith('/messages');
});

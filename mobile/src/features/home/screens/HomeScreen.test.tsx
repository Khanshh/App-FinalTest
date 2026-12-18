import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import HomeRoute from '@/app/home';
import { HomeScreen } from './HomeScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() }, usePathname: () => '/home' }));
jest.mock('@/features/notifications/NotificationBell', () => ({ NotificationBell: () => null }));
jest.mock('@/features/venues/api', () => ({
  searchVenues: jest.fn().mockResolvedValue([{
    id: 'venue-1', name: 'CLB Hải Lâm', address: '100 Yên Duyên', activeCourtCount: 3, minPriceVnd: '70000',
  }]),
}));
const mockProfile = { userId: 'current', fullName: 'Mai Anh' };
jest.mock('@/features/account/AccountProvider', () => ({
  useAccount: () => ({ profile: mockProfile }),
}));
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: { userId: 'current', email: 'example@gmail.com' } }),
}));

function TestProviders({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return (
    <SafeAreaProvider>
      <PaperProvider><QueryClientProvider client={client}>{children}</QueryClientProvider></PaperProvider>
    </SafeAreaProvider>
  );
}

it('opens the venue returned by the backend from Home', async () => {
  await render(<HomeScreen fullName="Mai Anh" />, { wrapper: TestProviders });
  expect(screen.queryByText('Dữ liệu minh họa')).toBeNull();
  expect(screen.queryByText('Xem thử thanh toán QR')).toBeNull();
  expect(screen.getByText('Mai Anh')).toBeTruthy();
  await fireEvent.press(await screen.findByText('CLB Hải Lâm'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/venues/[id]', params: { id: 'venue-1' } });
  expect(screen.getByText('Giờ sáng giảm 20%')).toBeTruthy();
  expect(screen.getByLabelText('Tìm sân')).toBeTruthy();
  expect(screen.getByLabelText('Tài khoản')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Lịch đặt'));
  expect(router.replace).toHaveBeenCalledWith('/bookings');
});

it('greets the signed-in profile and omits another account’s cached name', async () => {
  const view = await render(<HomeRoute />, { wrapper: TestProviders });
  expect(screen.getByText('Mai Anh')).toBeTruthy();
  expect(screen.queryByText('example@gmail.com')).toBeNull();
  expect(screen.queryByText('Đăng xuất')).toBeNull();
  mockProfile.userId = 'previous';
  try {
    await view.rerender(<HomeRoute />);
    expect(screen.getByText('Chào buổi sáng')).toBeTruthy();
    expect(screen.queryByText('Mai Anh')).toBeNull();
  } finally {
    mockProfile.userId = 'current';
  }
});

it('opens the inbox from the signed-in home', async () => {
  await render(<HomeRoute />, { wrapper: TestProviders });
  await fireEvent.press(screen.getByLabelText('Tin nhắn'));
  expect(router.replace).toHaveBeenCalledWith('/messages');
});

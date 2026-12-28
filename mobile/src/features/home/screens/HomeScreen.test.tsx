import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import HomeRoute from '@/app/home';
import { PreferencesProvider } from '@/features/account/PreferencesProvider';
import * as storage from '@/features/account/storage';
import { bookingsApi } from '@/features/bookings/api';
import { vietnamDateKey } from '@/features/bookings/time';
import { searchVenues } from '@/features/venues/api';
import { HomeScreen } from './HomeScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() }, usePathname: () => '/home' }));
jest.mock('@/features/notifications/NotificationBell', () => ({ NotificationBell: () => null }));
jest.mock('@/features/bookings/api', () => ({
  bookingsApi: { list: jest.fn().mockResolvedValue({ items: [{
    id: 'booking-1', venueName: 'CLB Hải Lâm', courtName: 'Sân 3', status: 'CONFIRMED',
    startAt: '2026-09-01T02:00:00Z', endAt: '2026-09-01T03:00:00Z',
  }] }) },
}));
jest.mock('@/features/venues/api', () => ({
  searchVenues: jest.fn().mockResolvedValue([{
    id: 'venue-1', name: 'CLB Hải Lâm', address: '100 Yên Duyên', activeCourtCount: 3, minPriceVnd: '70000',
  }]),
}));
const mockProfile = { userId: 'current', fullName: 'Mai Anh', isOwner: false };
const mockSelectVenue = jest.fn();
jest.mock('@/features/owner/OwnerProvider', () => ({
  useOwner: () => ({
    venues: [{ id: 'owned', name: 'Cơ sở 2', courtCount: 4, activeCourtCount: 2 }],
    overview: { totalRevenueVnd: '600000', totalBookingsCount: 5 },
    setSelectedVenueId: mockSelectVenue,
  }),
}));
jest.mock('@/features/account/AccountProvider', () => ({
  useAccount: () => ({ profile: mockProfile, roleView: 'OWNER', t: (k: string) => k }),
}));
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: { userId: 'current', accessToken: 'token', email: 'example@gmail.com' } }),
}));

function TestProviders({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return (
    <SafeAreaProvider>
      <PaperProvider><QueryClientProvider client={client}>{children}</QueryClientProvider></PaperProvider>
    </SafeAreaProvider>
  );
}

it('keeps a usable home without bookings, offers, or venues', async () => {
  (bookingsApi.list as jest.Mock).mockResolvedValueOnce({ items: [] });
  jest.mocked(searchVenues).mockResolvedValueOnce([]);
  await render(<HomeRoute />, { wrapper: TestProviders });
  expect(await screen.findByText('Chưa có dữ liệu sân')).toBeTruthy();
  expect(await screen.findByText('Bạn chưa có lịch sắp tới')).toBeTruthy();
  expect(screen.queryAllByLabelText(/Chọn ngày /)).toHaveLength(0);
  await fireEvent.press(screen.getByText('Bạn chưa có lịch sắp tới'));
  expect(router.push).toHaveBeenCalledWith('/venues');
});

it('opens venue details and defaults quick schedules to today in Vietnam', async () => {
  await render(<HomeScreen onGuestLogin={jest.fn()} />, { wrapper: TestProviders });
  const venue = await screen.findByText('CLB Hải Lâm');
  const date = vietnamDateKey(new Date());
  await fireEvent.press(venue);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/venues/[id]', params: { id: 'venue-1' } });
  await fireEvent.press(screen.getByText('Xem lịch'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/venues/[id]/availability', params: { id: 'venue-1', date } });
});

it('uses the saved English preference for guest navigation and the quick calendar', async () => {
  const read = jest.spyOn(storage, 'readJsonStorage').mockResolvedValueOnce({ language: 'en' });
  try {
    await render(
      <PreferencesProvider><HomeScreen onGuestLogin={jest.fn()} /></PreferencesProvider>,
      { wrapper: TestProviders },
    );
    expect(await screen.findByText('Where will you play today?')).toBeTruthy();
    expect(screen.getByLabelText('Explore')).toBeTruthy();
    expect(screen.queryAllByLabelText(/Select date /)).toHaveLength(0);
    await fireEvent.press(await screen.findByText('View schedule'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/venues/[id]/availability',
      params: { id: 'venue-1', date: vietnamDateKey(new Date()) },
    });
  } finally {
    read.mockRestore();
  }
});

it('opens the venue returned by the backend from Home', async () => {
  await render(<HomeScreen fullName="Mai Anh" />, { wrapper: TestProviders });
  expect(screen.queryByText('Dữ liệu minh họa')).toBeNull();
  expect(screen.queryByText('Xem thử thanh toán QR')).toBeNull();
  expect(screen.getByText('Mai Anh')).toBeTruthy();
  await fireEvent.press(await screen.findByText('CLB Hải Lâm'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/venues/[id]', params: { id: 'venue-1' } });
  expect(screen.queryByText('Giờ sáng giảm 20%')).toBeNull();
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
    expect(screen.getByText('Xin chào')).toBeTruthy();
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

it('opens the upcoming booking returned for the active account', async () => {
  await render(<HomeRoute />, { wrapper: TestProviders });
  await fireEvent.press(await screen.findByText('CLB Hải Lâm · Sân 3'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/bookings/detail/[id]', params: { id: 'booking-1' },
  });
});

it('the second venue banner opens its own schedule for today', async () => {
  const venue = { activeCourtCount: 1, minPriceVnd: '60000' };
  (searchVenues as jest.Mock).mockResolvedValueOnce([
    { ...venue, id: 'one', name: 'Sân A' }, { ...venue, id: 'two', name: 'Sân B' },
  ]);
  await render(<HomeScreen onGuestLogin={jest.fn()} />, { wrapper: TestProviders });
  await screen.findByText('Sân B');
  await fireEvent.press(screen.getAllByText('Xem lịch')[1]);
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/venues/[id]/availability',
    params: { id: 'two', date: vietnamDateKey(new Date()) } });
});

it('shows only the current owner’s venues and opens the selected schedule', async () => {
  mockProfile.isOwner = true;
  try {
    await render(<HomeRoute />, { wrapper: TestProviders });
    await fireEvent.press(screen.getByLabelText('profile.title'));
    expect(router.push).toHaveBeenLastCalledWith('/account/profile');
    expect(screen.getByText('600.000đ')).toBeTruthy();
    expect(screen.queryByText('CLB Hải Lâm')).toBeNull();
    await fireEvent.press(screen.getByText('Cơ sở 2'));
    expect(mockSelectVenue).toHaveBeenCalledWith('owned');
    expect(router.push).toHaveBeenLastCalledWith('/owner/venues');
    await fireEvent.press(screen.getByLabelText('Tin nhắn'));
    expect(router.replace).toHaveBeenLastCalledWith('/messages/owner');
  } finally {
    mockProfile.isOwner = false;
  }
});

it('opens personal details from the signed-in avatar and keeps login for guests', async () => {
  const guestLogin = jest.fn();
  const view = await render(<HomeRoute />, { wrapper: TestProviders });
  expect(screen.getByText('Thông tin cá nhân')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Thông tin cá nhân' }));
  expect(router.push).toHaveBeenLastCalledWith('/account/profile');
  await view.rerender(<HomeScreen onGuestLogin={guestLogin} />);
  await fireEvent.press(screen.getByText('Khách'));
  expect(guestLogin).toHaveBeenCalled();
});

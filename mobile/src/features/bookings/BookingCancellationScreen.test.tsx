import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { translate } from '@/features/account/i18n';
import { ApiError } from '@/lib/http';
import { getAppTheme, designColors, type ThemeMode } from '@/theme/theme';
import { bookingsApi, type Booking } from './api';
import { BookingCancellationScreen } from './BookingCancellationScreen';
import { BookingDetailScreen } from './BookingDetailScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: 'booking-1' }),
}));
let mockUserId = 'user';
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: { userId: mockUserId, accessToken: 'token' } }),
}));
let mockLanguage: 'vi' | 'en' = 'vi';
jest.mock('@/features/account/PreferencesProvider', () => ({
  useOptionalTranslation: () => ({
    language: mockLanguage,
    t: (key: string) => jest.requireActual('@/features/account/i18n').translate(mockLanguage, key),
  }),
}));
const booking = {
  bookingCode: 'AB12', status: 'CONFIRMED' as const, canCancel: true, venueName: 'Arena',
  courtName: 'Sân 1', startAt: '2026-12-17T07:00:00Z', endAt: '2026-12-17T08:30:00Z',
  address: 'Test address', contactPhone: '0900000000', totalVnd: '180000', paymentStatus: 'PAID' as const,
};
let mockBooking = booking;
const cancelled = { ...booking, status: 'CANCELLED' as const, canCancel: false };
const mockRefetch = jest.fn();
jest.mock('./useBookingDetail', () => ({
  useBookingDetail: () => ({ data: mockBooking, refetch: mockRefetch }),
}));

function setup(mode: ThemeMode = 'light') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
  const wrap = (child: React.ReactElement) => <QueryClientProvider client={client}><SafeAreaProvider>
    <PaperProvider theme={getAppTheme(mode)} settings={{ icon: () => null }}>{child}</PaperProvider>
  </SafeAreaProvider></QueryClientProvider>;
  return { client, wrap };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLanguage = 'vi';
  mockUserId = 'user';
  mockBooking = booking;
});
afterEach(() => jest.restoreAllMocks());

it('opens the existing detail action, keeps the booking on No, then cancels a paid booking on Yes', async () => {
  const cancel = jest.spyOn(bookingsApi, 'cancel').mockResolvedValue(cancelled);
  const { client, wrap } = setup();
  const item: Booking = {
    ...booking, id: 'booking-1', review: null, canReview: false, cancelledAt: null,
  };
  const page = { items: [item], page: 0, size: 20, totalElements: 1, pendingReviewCount: 0 };
  const upcomingKey = ['bookings', 'user', 'upcoming', false];
  client.setQueryData(upcomingKey, { pages: [page], pageParams: [0] });
  client.setQueryData(['bookings', 'user', 'home'], page);
  client.setQueryData(['bookings', 'another-user', 'upcoming', false], { pages: [page], pageParams: [0] });
  const refreshedKeys = [
    ['bookings', 'user', 'cancelled', false], ['court-availability', 'court-1'],
    ['owner-venue-schedule'], ['owner-venues'], ['owner-booking'], ['venue-detail'], ['venue'],
    ['booking-checkout', 'user', 'booking-1'], ['home-venues'], ['venue-search'],
  ];
  refreshedKeys.forEach(key => client.setQueryData(key, {}));
  const stats = { bookingsCount: 1, playHours: 0 };
  client.setQueryData(['bookings', 'user', 'account-stats'], stats);
  const view = await render(wrap(<BookingDetailScreen />));
  expect(screen.getByText('180.000đ')).toBeTruthy();
  expect(screen.getByText('Đã thanh toán')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Hủy lịch' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/bookings/cancel/[id]', params: { id: 'booking-1' } });
  await view.rerender(wrap(<BookingCancellationScreen />));
  expect(screen.getByText('Hủy lịch không được hoàn tiền.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Giữ lịch' }));
  expect(router.back).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Hủy lịch' }));
  expect(await screen.findByText('Xác nhận hủy')).toBeTruthy();
  expect(cancel).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Không' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Có' })).toBeNull());
  expect(cancel).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Hủy lịch' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Có' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/bookings', params: { cancelledBookingId: 'booking-1' } }));
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(cancel).toHaveBeenCalledWith('token', 'booking-1');
  expect(client.getQueryData(upcomingKey)).toMatchObject({ pages: [{ items: [], totalElements: 0 }] });
  expect(client.getQueryData(['bookings', 'user', 'home'])).toMatchObject({ items: [] });
  expect(client.getQueryData(['bookings', 'another-user', 'upcoming', false])).toMatchObject({ pages: [{ items: [item] }] });
  expect(client.getQueryData(['booking-detail', 'user', 'booking-1'])).toEqual(cancelled);
  expect(client.getQueryData(['bookings', 'user', 'account-stats'])).toEqual(stats);
  expect(client.getQueryState(['bookings', 'user', 'account-stats'])?.isInvalidated).toBe(true);
  refreshedKeys.forEach(key => expect(client.getQueryState(key)?.isInvalidated).toBe(true));
});

it.each(['light', 'dark'] as const)('renders English labels and a themed confirmation dialog in %s mode', async mode => {
  mockLanguage = 'en';
  const cancel = jest.spyOn(bookingsApi, 'cancel').mockResolvedValue(cancelled);
  const { wrap } = setup(mode);
  const view = await render(wrap(<BookingDetailScreen />));
  expect(screen.getByText('Paid')).toBeTruthy();
  expect(screen.getByText('BOOKING DETAILS')).toBeTruthy();
  await view.rerender(wrap(<BookingCancellationScreen />));
  expect(screen.getByText('Cancelled bookings are non-refundable.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Keep booking' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Confirm cancellation' })).toHaveStyle({ color: designColors[mode].ink });
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel booking' }));
  expect(await screen.findByText(translate('en', 'bookingCancel.dialogBody'))).toHaveStyle({ color: designColors[mode].muted });
  await fireEvent.press(screen.getByRole('button', { name: 'No' }));
  expect(cancel).not.toHaveBeenCalled();
});

it('blocks duplicate submissions and lets the customer retry a network failure', async () => {
  let reject!: (error: Error) => void;
  const cancel = jest.spyOn(bookingsApi, 'cancel').mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }))
    .mockResolvedValue(cancelled);
  const { wrap } = setup();
  await render(wrap(<BookingCancellationScreen />));
  await fireEvent.press(screen.getByRole('button', { name: 'Hủy lịch' }));
  const yes = await screen.findByRole('button', { name: 'Có' });
  await fireEvent.press(yes);
  await fireEvent.press(yes);
  expect(cancel).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Không' })).toBeDisabled());
  await act(async () => reject(new ApiError('network', 'network')));
  expect(await screen.findByRole('alert')).toHaveTextContent(translate('vi', 'bookingCancel.networkError'));
  expect(router.replace).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Hủy lịch' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Có' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalled());
  expect(cancel).toHaveBeenCalledTimes(2);
});

it('recovers when the server cancelled successfully but the original response was lost', async () => {
  mockRefetch.mockResolvedValue({ data: cancelled });
  jest.spyOn(bookingsApi, 'cancel').mockRejectedValue(new ApiError('already cancelled', 'http', 409, {
    type: 'about:blank', title: 'Conflict', status: 409, detail: 'Already cancelled', code: 'BOOKING_ALREADY_CANCELLED',
  }));
  const { wrap } = setup();
  await render(wrap(<BookingCancellationScreen />));
  await fireEvent.press(screen.getByRole('button', { name: 'Hủy lịch' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Có' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalled());
  expect(mockRefetch).toHaveBeenCalledTimes(1);
});

it('does not populate another account cache or navigate after an account switch', async () => {
  let resolve!: (value: typeof cancelled) => void;
  jest.spyOn(bookingsApi, 'cancel').mockImplementation(() => new Promise(done => { resolve = done; }));
  const { client, wrap } = setup();
  const view = await render(wrap(<BookingCancellationScreen />));
  await fireEvent.press(screen.getByRole('button', { name: 'Hủy lịch' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Có' }));
  mockUserId = 'another-user';
  client.clear();
  await view.rerender(wrap(<BookingCancellationScreen />));
  await act(async () => resolve(cancelled));
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(client.getQueryCache().getAll()).toHaveLength(0);
  expect(router.replace).not.toHaveBeenCalled();
});

it('hides cancellation for a booking the server marks as ineligible', async () => {
  mockBooking = { ...booking, canCancel: false };
  const { wrap } = setup();
  const view = await render(wrap(<BookingDetailScreen />));
  expect(screen.queryByRole('button', { name: 'Hủy lịch' })).toBeNull();
  await view.rerender(wrap(<BookingCancellationScreen />));
  expect(screen.queryByRole('button', { name: 'Hủy lịch' })).toBeNull();
  expect(screen.getByText('Chỉ có thể hủy lịch đã xác nhận.')).toBeTruthy();
});

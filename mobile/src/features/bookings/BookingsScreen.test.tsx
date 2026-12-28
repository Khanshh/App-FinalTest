import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { bookingsApi, type Booking } from './api';
import { BookingsScreen } from './BookingsScreen';

let mockCancelledBookingId: string | undefined;
jest.mock('expo-router', () => ({
  router: { push: jest.fn() }, usePathname: () => '/bookings',
  useLocalSearchParams: () => ({ cancelledBookingId: mockCancelledBookingId }),
}));
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: { userId: 'user', accessToken: 'token' } }),
}));
it('shows unpaid bookings, filters eligible past bookings and opens their review form', async () => {
  const item: Booking = {
    id: 'booking', courtName: 'Sân 2', venueName: 'Cơ sở A', startAt: '2025-05-05T07:00:00Z',
    endAt: '2025-05-05T08:30:00Z', status: 'PENDING_PAYMENT', canReview: false,
    review: null, cancelledAt: null,
  };
  const list = jest.spyOn(bookingsApi, 'list').mockImplementation(async (_, tab) => ({
    items: tab === 'past' ? [{ ...item, status: 'CONFIRMED', canReview: true }] :
      [item, { ...item, id: 'held-booking', canResumePayment: true },
        { ...item, id: 'confirmed-booking', status: 'CONFIRMED' }],
    page: 0, size: 20, totalElements: 1, pendingReviewCount: 1,
  }));
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await render(<QueryClientProvider client={client}><SafeAreaProvider>
    <PaperProvider settings={{ icon: () => null }}><BookingsScreen /></PaperProvider>
  </SafeAreaProvider></QueryClientProvider>);
  const checkout = await screen.findByRole('button', { name: /^Thanh toán ngay/ });
  expect(screen.getAllByText('Chờ thanh toán')).toHaveLength(2);
  expect(screen.getAllByText('Thanh toán ngay')).toHaveLength(1);
  await fireEvent.press(checkout);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/booking/[bookingId]', params: { bookingId: 'held-booking' } });
  await fireEvent.press(screen.getByText('Đã xác nhận'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/bookings/detail/[id]', params: { id: 'confirmed-booking' } });
  await fireEvent.press(screen.getByRole('tab', { name: 'Đã qua' }));
  await fireEvent.press(await screen.findByText('1 lượt chơi chờ bạn đánh giá'));
  await fireEvent.press(await screen.findByText('Đánh giá ngay'));
  expect(list).toHaveBeenCalledWith('token', 'past', true, 0, expect.anything());
  expect(router.push).toHaveBeenCalledWith(expect.objectContaining({
    params: expect.objectContaining({ bookingId: 'booking', mode: 'write' }),
  }));
  list.mockRestore();
});

it('returns a retained bookings screen to Upcoming after cancellation and shows the booking under Cancelled', async () => {
  mockCancelledBookingId = undefined;
  let cancelled = false;
  const item: Booking = {
    id: 'cancelled-booking', courtName: 'Court 1', venueName: 'Cancelled venue',
    startAt: '2026-12-30T07:00:00Z', endAt: '2026-12-30T08:00:00Z',
    status: 'CANCELLED', cancelledAt: '2026-12-28T10:00:00Z', canReview: false, review: null,
  };
  const list = jest.spyOn(bookingsApi, 'list').mockImplementation(async (_, tab) => ({
    items: cancelled && tab === 'cancelled' ? [item] : [],
    page: 0, size: 20, totalElements: cancelled && tab === 'cancelled' ? 1 : 0, pendingReviewCount: 0,
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const wrap = () => <QueryClientProvider client={client}><SafeAreaProvider>
    <PaperProvider settings={{ icon: () => null }}><BookingsScreen /></PaperProvider>
  </SafeAreaProvider></QueryClientProvider>;
  const view = await render(wrap());
  await fireEvent.press(screen.getByRole('tab', { name: 'Đã qua' }));
  expect(screen.getByRole('tab', { name: 'Đã qua' })).toBeSelected();
  cancelled = true;
  mockCancelledBookingId = item.id;
  await act(async () => { await client.invalidateQueries({ queryKey: ['bookings', 'user'] }); });
  await view.rerender(wrap());
  await waitFor(() => expect(screen.getByRole('tab', { name: 'Sắp tới' })).toBeSelected());
  expect(screen.queryByText('Cancelled venue')).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Đã hủy' }));
  expect(await screen.findByText('Cancelled venue')).toBeTruthy();
  list.mockRestore();
  mockCancelledBookingId = undefined;
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { bookingsApi, type Booking } from './api';
import { BookingsScreen } from './BookingsScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => '/bookings' }));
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

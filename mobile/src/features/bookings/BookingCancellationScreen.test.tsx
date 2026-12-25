import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { bookingsApi } from './api';
import { BookingCancellationScreen } from './BookingCancellationScreen';
import { BookingDetailScreen } from './BookingDetailScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: 'booking-1' }),
}));
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: { userId: 'user', accessToken: 'token' } }),
}));
let mockCanCancel = true;
jest.mock('./useBookingDetail', () => ({
  useBookingDetail: () => ({ data: { bookingCode: 'AB12', status: 'CONFIRMED', canCancel: mockCanCancel, venueName: 'Arena',
    courtName: 'Sân 1', startAt: '2026-12-17T07:00:00Z', endAt: '2026-12-17T08:30:00Z',
    totalVnd: '180000', paymentStatus: mockCanCancel ? null : 'PAID' } }),
}));

it('opens confirmation for the selected booking, cancels it and returns to upcoming bookings', async () => {
  const cancel = jest.spyOn(bookingsApi, 'cancel').mockResolvedValue({
    bookingCode: 'AB12', status: 'CANCELLED', venueName: 'Arena', address: null, contactPhone: null,
    courtName: 'Sân 1', startAt: '2026-12-17T07:00:00Z', endAt: '2026-12-17T08:30:00Z',
  });
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  const availabilityKey = ['court-availability', 'court-1', '2026-12-17'];
  client.setQueryData(availabilityKey, { slots: [] });
  const wrap = (child: React.ReactElement) => <QueryClientProvider client={client}><SafeAreaProvider>
    <PaperProvider settings={{ icon: () => null }}>{child}</PaperProvider>
  </SafeAreaProvider></QueryClientProvider>;
  const view = await render(wrap(<BookingDetailScreen />));
  expect(screen.getByText('180.000đ')).toBeTruthy();
  expect(screen.getByText('Chưa cập nhật')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Hủy lịch' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/bookings/cancel/[id]', params: { id: 'booking-1' } });
  await view.rerender(wrap(<BookingCancellationScreen />));
  expect(screen.getByText('Sân 1')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Giữ lịch' }));
  expect(router.back).toHaveBeenCalled();
  expect(cancel).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận hủy lịch' }));
  expect(cancel).toHaveBeenCalledWith('token', 'booking-1');
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/bookings'));
  expect(client.getQueryState(availabilityKey)?.isInvalidated).toBe(true);
  cancel.mockRestore();
});

it('hides cancellation in both screens when the API excludes a paid booking', async () => {
  mockCanCancel = false;
  const client = new QueryClient();
  const wrap = (child: React.ReactElement) => <QueryClientProvider client={client}><SafeAreaProvider>
    <PaperProvider settings={{ icon: () => null }}>{child}</PaperProvider>
  </SafeAreaProvider></QueryClientProvider>;
  try {
    const view = await render(wrap(<BookingDetailScreen />));
    expect(screen.queryByRole('button', { name: 'Hủy lịch' })).toBeNull();
    expect(screen.getByText('Đã thanh toán')).toBeTruthy();
    expect(screen.getByText(/chưa hỗ trợ hủy trực tiếp/)).toBeTruthy();
    await view.rerender(wrap(<BookingCancellationScreen />));
    expect(screen.queryByRole('button', { name: 'Xác nhận hủy lịch' })).toBeNull();
    expect(screen.getByText('Lịch đặt này không thể hủy trực tiếp.')).toBeTruthy();
  } finally {
    mockCanCancel = true;
  }
});

it('lets a customer retry cancellation when the network fails', async () => {
  const cancel = jest.spyOn(bookingsApi, 'cancel').mockRejectedValue(new Error('Mất kết nối'));
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity } } });
  try {
    await render(<QueryClientProvider client={client}><SafeAreaProvider>
      <PaperProvider settings={{ icon: () => null }}><BookingCancellationScreen /></PaperProvider>
    </SafeAreaProvider></QueryClientProvider>);
    await fireEvent.press(screen.getByLabelText('Xác nhận hủy lịch'));
    await screen.findByText('Mất kết nối');
    await fireEvent.press(screen.getByLabelText('Xác nhận hủy lịch'));
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(2));
  } finally {
    cancel.mockRestore();
  }
});

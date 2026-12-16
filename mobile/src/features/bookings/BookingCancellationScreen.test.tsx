import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BookingCancellationScreen } from './BookingCancellationScreen';
import { BookingDetailScreen } from './BookingDetailScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: 'booking-1' }),
}));
jest.mock('./useBookingDetail', () => ({
  useBookingDetail: () => ({ data: { bookingCode: 'AB12', status: 'CONFIRMED', venueName: 'Arena',
    courtName: 'Sân 1', startAt: '2026-12-17T07:00:00Z', endAt: '2026-12-17T08:30:00Z' } }),
}));

it('opens confirmation for the selected booking and lets the customer keep it', async () => {
  const wrap = (child: React.ReactElement) => <SafeAreaProvider>
    <PaperProvider settings={{ icon: () => null }}>{child}</PaperProvider>
  </SafeAreaProvider>;
  const view = await render(wrap(<BookingDetailScreen />));
  await fireEvent.press(screen.getByRole('button', { name: 'Hủy lịch' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/bookings/cancel/[id]', params: { id: 'booking-1' } });
  await view.rerender(wrap(<BookingCancellationScreen />));
  expect(screen.getByText('Sân 1')).toBeTruthy();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await fireEvent.press(screen.getByRole('button', { name: 'Hủy lịch' }));
  expect(alert).toHaveBeenCalledWith('Lịch vẫn được giữ', expect.any(String));
  await fireEvent.press(screen.getByRole('button', { name: 'Giữ lịch' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Quay lại' }));
  expect(router.back).toHaveBeenCalledTimes(2);
  alert.mockRestore();
});

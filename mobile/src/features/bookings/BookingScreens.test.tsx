import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { PropsWithChildren, ReactElement } from 'react';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { fetchAccountProfile } from '@/features/account/api';
import { getBookingQuote, holdBooking, readCheckout } from './api';
import { BookingPayment, ConfirmBooking } from './BookingScreens';

let mockParams: Record<string, string | string[]> = {};

const selection = {
  courtId: '6b5d94c8-e18b-5afb-8fe1-78a4ca210b07',
  startsAt: '2030-09-08T18:00:00+07:00',
  endsAt: '2030-09-08T12:30:00.000Z',
};
const quote = {
  ...selection,
  venue: { id: 'venue-a', name: 'Cơ sở A', address: 'Địa chỉ A' },
  court: { id: selection.courtId, name: 'Sân A', description: null },
  durationMinutes: 90, hourlyPriceVnd: '70000', totalVnd: '105000',
};

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/features/auth/SessionProvider', () => ({ useSession: () => ({ session: null }) }));
jest.mock('@/features/account/api', () => ({ fetchAccountProfile: jest.fn() }));
jest.mock('./api', () => ({
  getBookingQuote: jest.fn(),
  holdBooking: jest.fn(),
  readCheckout: jest.fn(),
}));

let client: QueryClient;

function renderScreen(element: ReactElement) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  function Providers({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={client}>
        <SafeAreaProvider><PaperProvider settings={{ icon: () => null }}>{children}</PaperProvider></SafeAreaProvider>
      </QueryClientProvider>
    );
  }
  return render(element, { wrapper: Providers });
}
afterEach(() => {
  client?.clear();
  mockParams = {};
  jest.clearAllMocks();
});

it.each([
  [{}, '1'],
  [{ playerCount: '4' }, '4'],
])('accepts the booking route with optional player count %j', async (params, count) => {
  mockParams = { ...selection, ...params };
  jest.mocked(getBookingQuote).mockResolvedValueOnce(quote);
  await renderScreen(<ConfirmBooking />);
  expect(await screen.findByText('Cơ sở A')).toBeTruthy();
  expect(screen.getByText('Địa chỉ A')).toBeTruthy();
  expect(screen.getByText('70.000đ/giờ')).toBeTruthy();
  expect(screen.getByText('105.000đ')).toBeTruthy();
  expect(screen.getByLabelText('Số người').props.value).toBe(count);
  expect(getBookingQuote).toHaveBeenCalledWith(selection, expect.anything());
  expect(holdBooking).not.toHaveBeenCalled();
});

it('allows retrying a failed quote without creating a booking', async () => {
  mockParams = selection;
  jest.mocked(getBookingQuote).mockRejectedValueOnce(new Error('Mất kết nối')).mockResolvedValueOnce(quote);
  await renderScreen(<ConfirmBooking />);
  expect(await screen.findByText('Mất kết nối')).toBeTruthy();
  await fireEvent.press(screen.getByText('Thử lại báo giá'));
  expect(await screen.findByText('105.000đ')).toBeTruthy();
  expect(getBookingQuote).toHaveBeenCalledTimes(2);
  expect(holdBooking).not.toHaveBeenCalled();
});

it('uses the new player count when navigation updates the current route', async () => {
  mockParams = { ...selection, playerCount: '2' };
  jest.mocked(getBookingQuote).mockResolvedValueOnce(quote);
  const view = await renderScreen(<ConfirmBooking />);
  expect((await screen.findByLabelText('Số người')).props.value).toBe('2');
  mockParams = { ...selection, playerCount: '4' };
  await view.rerender(<ConfirmBooking />);
  expect(screen.getByLabelText('Số người').props.value).toBe('4');
  expect(holdBooking).not.toHaveBeenCalled();
});

const invalidParams: [Record<string, string | string[]>, string][] = [
  [{ courtId: '' }, 'Chưa có thông tin khung giờ đã chọn.'],
  [{ courtId: 'court-a' }, 'Mã sân không hợp lệ.'],
  [{ startsAt: '2030-09-08T18:00:00' }, 'Ngày giờ đặt sân phải có múi giờ hợp lệ.'],
  [{ endsAt: '2030-09-08T10:30:00Z' }, 'Giờ kết thúc phải sau giờ bắt đầu.'],
  [{ playerCount: ['2', '4'] }, 'Số người phải là số nguyên dương hợp lệ.'],
  [{ playerCount: '2147483648' }, 'Số người phải là số nguyên dương hợp lệ.'],
];

it.each(invalidParams)('rejects invalid navigation params %j before quoting', async (params, message) => {
  mockParams = { ...selection, ...params };
  await renderScreen(<ConfirmBooking />);
  expect(screen.getByText(message)).toBeTruthy();
  expect(getBookingQuote).not.toHaveBeenCalled();
  expect(holdBooking).not.toHaveBeenCalled();
});

it('opens the development QR preview from the confirmation screen without creating a hold', async () => {
  mockParams.preview = '1';
  await renderScreen(<ConfirmBooking />);
  expect(screen.getByText('Tân Bình Arena')).toBeTruthy();
  await fireEvent.press(screen.getByText('Xem mã QR'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/booking/[bookingId]', params: { bookingId: 'preview' },
  });
  expect(fetchAccountProfile).not.toHaveBeenCalled();
  expect(getBookingQuote).not.toHaveBeenCalled();
  expect(holdBooking).not.toHaveBeenCalled();
});

it.each([
  ['Mô phỏng xác nhận', 'Đã xác nhận thanh toán'],
  ['Mô phỏng hết hạn', 'Đã hết hạn giữ chỗ'],
])('renders %s on the QR screen without polling the backend', async (action, message) => {
  mockParams.bookingId = 'preview';
  await renderScreen(<BookingPayment />);
  expect(screen.getByLabelText('Mã QR thanh toán')).toBeTruthy();
  expect(screen.getByText('Mã này chỉ để xem giao diện.')).toBeTruthy();
  await fireEvent.press(screen.getByText(action));
  expect(screen.getByText(message)).toBeTruthy();
  expect(readCheckout).not.toHaveBeenCalled();
});

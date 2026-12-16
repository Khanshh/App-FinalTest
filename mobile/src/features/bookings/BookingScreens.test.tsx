import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { PropsWithChildren, ReactElement } from 'react';
import { Clipboard } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { fetchAccountProfile } from '@/features/account/api';
import { ApiError } from '@/lib/http';
import { getBookingQuote, holdBooking, readCheckout } from './api';
import { BookingPayment, ConfirmBooking } from './BookingScreens';
import { createBookingPreview } from './previewData';

let mockParams: Record<string, string | string[]> = {};
let mockSession: { userId: string; accessToken: string; email: string } | null = null;
const mockSignOut = jest.fn().mockResolvedValue(undefined);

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
  router: { push: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(), back: jest.fn() },
  useFocusEffect: jest.requireActual('react').useEffect,
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: mockSession, signOut: mockSignOut }),
}));
jest.mock('@/features/account/api', () => ({ fetchAccountProfile: jest.fn() }));
jest.mock('./api', () => ({
  getBookingQuote: jest.fn(),
  holdBooking: jest.fn(),
  readCheckout: jest.fn(),
}));

let client: QueryClient;

function renderScreen(element: ReactElement) {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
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
  focusManager.setFocused(undefined);
  mockParams = {};
  mockSession = null;
  jest.clearAllMocks();
});

function prepareCheckoutRoute() {
  mockSession = { userId: 'payment-customer', accessToken: 'test-token', email: 'customer@example.com' };
  mockParams = { bookingId: 'real-booking-id' };
  return { ...createBookingPreview(), id: 'real-booking-id', quote };
}

async function openConfirmation(userId: string) {
  mockSession = { userId, accessToken: 'test-token', email: 'customer@example.com' };
  mockParams = { ...selection, playerCount: '4' };
  jest.mocked(fetchAccountProfile).mockRejectedValue(new Error('Profile unavailable in this test'));
  jest.mocked(getBookingQuote).mockResolvedValue(quote);
  const view = await renderScreen(<ConfirmBooking />);
  await screen.findByText('105.000đ');
  return view;
}

it('retries the same hold payload and blocks additional taps while it is pending', async () => {
  let resolveHold: (value: Awaited<ReturnType<typeof holdBooking>>) => void = () => {};
  jest.mocked(holdBooking).mockRejectedValueOnce(new ApiError('Timeout', 'timeout'))
    .mockReturnValueOnce(new Promise(resolve => { resolveHold = resolve; }));
  await openConfirmation('retry-customer');
  await fireEvent.press(screen.getByText('Xác nhận và thanh toán'));
  await fireEvent.press(await screen.findByText('Thử lại giữ sân'));
  await fireEvent.press(screen.getByLabelText('Mã QR thanh toán'));
  expect(holdBooking).toHaveBeenCalledTimes(2);
  const firstCall = jest.mocked(holdBooking).mock.calls[0];
  expect(firstCall.slice(0, 3)).toEqual([selection, 4, '105000']);
  expect(firstCall[3]).toMatch(/^[A-Za-z0-9._-]{1,128}$/);
  expect(holdBooking).toHaveBeenNthCalledWith(2, ...firstCall);
  await act(() => resolveHold({ ...createBookingPreview(), id: 'real-booking-id' }));
  expect(router.replace).toHaveBeenCalledWith({
    pathname: '/booking/[bookingId]', params: { bookingId: 'real-booking-id' },
  });
});

it('requires a second confirmation when the server returns a different price', async () => {
  jest.mocked(holdBooking).mockRejectedValueOnce(new ApiError('Giá thay đổi', 'http', 409, {
    type: 'about:blank', title: 'Conflict', detail: 'Giá thay đổi', status: 409,
    code: 'BOOKING_PRICE_CHANGED', context: { quote: { ...quote, totalVnd: '120000' } },
  })).mockResolvedValueOnce({ ...createBookingPreview(), id: 'repriced-id' });
  await openConfirmation('reprice-customer');
  await fireEvent.press(screen.getByText('Xác nhận và thanh toán'));
  expect(await screen.findByText('120.000đ')).toBeTruthy();
  expect(holdBooking).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText('Xác nhận và thanh toán'));
  await waitFor(() => expect(holdBooking).toHaveBeenCalledTimes(2));
  const [first, second] = jest.mocked(holdBooking).mock.calls;
  expect(second[2]).toBe('120000');
  expect(second[3]).not.toBe(first[3]);
});

it('offers reauthentication while preserving the selection after a 401', async () => {
  jest.mocked(holdBooking).mockRejectedValueOnce(new ApiError('Unauthorized', 'http', 401));
  await openConfirmation('expired-session-customer');
  await fireEvent.press(screen.getByText('Xác nhận và thanh toán'));
  await fireEvent.press(await screen.findByText('Đăng nhập lại'));
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(router.push).toHaveBeenCalledWith({ pathname: '/', params: {
    screen: 'login', bookingCourtId: selection.courtId, bookingStartsAt: selection.startsAt,
    bookingEndsAt: selection.endsAt, bookingPlayerCount: '4',
  } }));
  expect(holdBooking).toHaveBeenCalledTimes(1);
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

it('shows the server QR and full payment details and can retry the image', async () => {
  const checkout = prepareCheckoutRoute();
  const payment = {
    ...checkout.payment!, reference: 'SHT0123456789ABCDEF', accountNumber: '0100000001',
    recipientName: 'Test Merchant', qrImageUrl: 'https://example.com/test-qr', amountVnd: '105000',
  };
  jest.mocked(readCheckout).mockResolvedValueOnce({ ...checkout, id: 'real-booking-id', quote, payment });
  const clipboard = jest.spyOn(Clipboard, 'setString').mockImplementation(() => {});
  try {
    await renderScreen(<BookingPayment />);
    const qr = await screen.findByLabelText('Mã QR thanh toán');
    expect(qr.props.source).toEqual({ uri: payment.qrImageUrl });
    expect(screen.getByText(checkout.bookingCode)).toBeTruthy();
    expect(screen.getByText(payment.accountNumber)).toBeTruthy();
    expect(screen.getByText(payment.recipientName)).toBeTruthy();
    expect(screen.getByText(payment.bankName)).toBeTruthy();
    expect(screen.getByText(payment.reference)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Sao chép số tiền'));
    expect(clipboard).toHaveBeenCalledWith('105000');
    await fireEvent(qr, 'error');
    await fireEvent.press(screen.getByText('Tải lại QR'));
    expect(screen.getByLabelText('Mã QR thanh toán')).toBeTruthy();
    expect(readCheckout).toHaveBeenCalledTimes(1);
    expect(holdBooking).not.toHaveBeenCalled();
  } finally {
    clipboard.mockRestore();
  }
});

it('rechecks when returning to the foreground and stops polling on confirmation', async () => {
  jest.useFakeTimers();
  try {
    const checkout = prepareCheckoutRoute();
    jest.mocked(readCheckout).mockResolvedValueOnce(checkout)
      .mockResolvedValueOnce({ ...checkout, status: 'CONFIRMED', payment: null });
    const view = await renderScreen(<BookingPayment />);
    await screen.findByLabelText('Mã QR thanh toán');
    await act(() => focusManager.setFocused(false));
    await act(async () => { await jest.advanceTimersByTimeAsync(7000); });
    expect(readCheckout).toHaveBeenCalledTimes(1);
    await act(() => focusManager.setFocused(true));
    expect(await screen.findByText('Đã xác nhận thanh toán')).toBeTruthy();
    expect(screen.getByText('Về trang chủ')).toBeTruthy();
    await act(async () => { await jest.advanceTimersByTimeAsync(7000); });
    expect(readCheckout).toHaveBeenCalledTimes(2);
    await view.unmount();
  } finally {
    jest.useRealTimers();
  }
});

it('hides QR and verifies expiry with the backend at the payment deadline', async () => {
  jest.useFakeTimers();
  try {
    const checkout = prepareCheckoutRoute();
    const expiresAt = new Date(Date.now() + 1500).toISOString();
    jest.mocked(readCheckout).mockResolvedValueOnce({
      ...checkout, payment: { ...checkout.payment!, expiresAt },
    }).mockResolvedValueOnce({ ...checkout, status: 'EXPIRED', payment: null });
    const view = await renderScreen(<BookingPayment />);
    await screen.findByLabelText('Mã QR thanh toán');
    await act(async () => { await jest.advanceTimersByTimeAsync(1500); });
    expect(screen.queryByLabelText('Mã QR thanh toán')).toBeNull();
    expect(await screen.findByText('Đã hết hạn giữ chỗ')).toBeTruthy();
    expect(readCheckout).toHaveBeenCalledTimes(2);
    await view.unmount();
  } finally {
    jest.useRealTimers();
  }
});

it('does not overlap checkout polls and aborts the in-flight request on unmount', async () => {
  jest.useFakeTimers();
  try {
    const checkout = prepareCheckoutRoute();
    jest.mocked(readCheckout).mockResolvedValueOnce(checkout)
      .mockImplementationOnce(() => new Promise(() => {}));
    const view = await renderScreen(<BookingPayment />);
    await screen.findByLabelText('Mã QR thanh toán');
    await act(async () => { await jest.advanceTimersByTimeAsync(10_000); });
    expect(readCheckout).toHaveBeenCalledTimes(2);
    const signal = jest.mocked(readCheckout).mock.calls[1][2];
    expect(signal?.aborted).toBe(false);
    await view.unmount();
    expect(signal?.aborted).toBe(true);
    await act(async () => { await jest.advanceTimersByTimeAsync(6000); });
    expect(readCheckout).toHaveBeenCalledTimes(2);
  } finally {
    jest.useRealTimers();
  }
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { fetchVenueDetail } from '@/features/venues/api';
import type { VenueDetail } from '@/features/venues/types';
import { getBookingQuote } from './api';
import { BookingSelectionScreen } from './BookingSelectionScreen';
import { bookingRangeInUtc, vietnamDateKey } from './time';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ venueId: 'venue-a' }),
}));
jest.mock('@/features/venues/api', () => ({
  fetchVenueDetail: jest.fn(),
  venueDetailKey: (id: string) => ['venue-detail', id],
}));
jest.mock('./api', () => ({ getBookingQuote: jest.fn() }));
jest.mock('react-native-paper-dates', () => ({
  registerTranslation: jest.fn(),
  DatePickerModal: ({ onConfirm }: { onConfirm: (data: { date: Date }) => void }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text onPress={() => onConfirm({ date: new Date(2030, 8, 8, 12) })}>Ngày 8/9</Text>;
  },
}));

const venue = {
  id: 'venue-a', name: 'Cơ sở A', address: 'Địa chỉ A', openingTime: '05:00', closingTime: '23:00',
  courts: [
    { id: 'court-one', venueId: 'venue-a', name: 'Sân 1' },
    { id: 'court-two', venueId: 'venue-a', name: 'Sân 2' },
    { id: 'court-other', venueId: 'venue-b', name: 'Sân cơ sở B' },
  ],
} as VenueDetail;
const selection = {
  courtId: 'court-two', startsAt: '2030-09-08T11:00:00.000Z', endsAt: '2030-09-08T12:30:00.000Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2030-09-07T02:00:00Z'));
  jest.mocked(fetchVenueDetail).mockResolvedValue(venue);
});

afterEach(() => jest.restoreAllMocks());

async function fillSelection() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await render(
    <SafeAreaProvider>
      <PaperProvider>
        <QueryClientProvider client={client}><BookingSelectionScreen /></QueryClientProvider>
      </PaperProvider>
    </SafeAreaProvider>,
  );
  await fireEvent.press(await screen.findByText('Sân 2'));
  expect(screen.queryByText('Sân cơ sở B')).toBeNull();
  expect(fetchVenueDetail).toHaveBeenCalledWith('venue-a', expect.anything());
  await fireEvent.press(screen.getByText(/Ngày đặt ·/));
  await fireEvent.press(screen.getByText('Ngày 8/9'));
  await fireEvent.changeText(screen.getByLabelText('Giờ bắt đầu'), '18:00');
  await fireEvent.changeText(screen.getByLabelText('Giờ kết thúc'), '19:30');
  await fireEvent.changeText(screen.getByLabelText('Số người'), '4');
  expect(getBookingQuote).not.toHaveBeenCalled();
}

it('checks the selected slot and passes server times and player count to screen 08', async () => {
  const quoted = { startsAt: '2030-09-08T11:00:00Z', endsAt: '2030-09-08T12:30:00Z' };
  jest.mocked(getBookingQuote).mockResolvedValue({
    courtId: selection.courtId, ...quoted,
    venue: { id: venue.id, name: venue.name, address: venue.address },
    court: { id: selection.courtId, name: 'Sân 2', description: null },
    durationMinutes: 90, hourlyPriceVnd: '70000', totalVnd: '105000',
  });
  await fillSelection();
  await fireEvent.press(screen.getByText('Tiếp tục'));
  expect(getBookingQuote).toHaveBeenCalledTimes(1);
  expect(getBookingQuote).toHaveBeenCalledWith(selection, expect.anything());
  await waitFor(() => expect(router.push).toHaveBeenCalledWith({
    pathname: '/booking/confirm', params: { courtId: selection.courtId, ...quoted, playerCount: '4' },
  }));
});

it('shows a quote conflict and keeps the selected slot on screen', async () => {
  jest.mocked(getBookingQuote).mockRejectedValue(new Error('Khung giờ đã có người đặt.'));
  await fillSelection();
  await fireEvent.press(screen.getByText('Tiếp tục'));
  expect(await screen.findByText('Khung giờ đã có người đặt.')).toBeTruthy();
  expect(screen.getByLabelText('Giờ bắt đầu').props.value).toBe('18:00');
  expect(router.push).not.toHaveBeenCalled();
});

it('uses the Vietnam date and handles a venue closing at midnight', () => {
  const now = Date.parse('2030-09-07T17:30:00Z');
  expect(vietnamDateKey(new Date(now))).toBe('2030-09-08');
  expect(bookingRangeInUtc('2030-09-08', '23:00', '24:00', '06:00', '24:00', now)).toEqual({
    startsAt: '2030-09-08T16:00:00.000Z', endsAt: '2030-09-08T17:00:00.000Z',
  });
});

it.each([
  ['2030-09-07', '18:00', '19:00', 'tương lai'],
  ['2030-09-08', '18:00', '18:00', 'phải sau'],
  ['2030-09-08', '18:00', '23:01', 'giờ mở cửa'],
])('rejects the invalid period %s %s–%s', (day, start, end, message) => {
  expect(() => bookingRangeInUtc(day, start, end, '05:00', '23:00', Date.parse('2030-09-07T17:30:00Z')))
    .toThrow(message);
});

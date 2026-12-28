import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { fetchVenueDetail } from '@/features/venues/api';
import { DEMO_VENUES } from '@/features/venues/__fixtures__/venues';
import { AvailabilityScreen } from './AvailabilityScreen';
import { bookingsApi } from './api';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ id: 'test-venue' }),
}));
jest.mock('@/features/venues/api', () => ({ fetchVenueDetail: jest.fn() }));

afterEach(() => {
  jest.restoreAllMocks();
});

it('reviews consecutive available slots from the server without creating a booking', async () => {
  const venue = { ...DEMO_VENUES[0], id: 'test-venue', name: 'Cơ sở A' };
  const court = venue.courts[0];
  jest.mocked(fetchVenueDetail).mockResolvedValue(venue);
  const availability = jest.spyOn(bookingsApi, 'availability').mockImplementation(async (courtId, date) => ({
    courtId,
    date,
    slots: [
      { startAt: `${date}T09:30:00Z`, endAt: `${date}T10:00:00Z`, available: true },
      { startAt: `${date}T10:00:00Z`, endAt: `${date}T10:30:00Z`, available: true },
      { startAt: `${date}T10:30:00Z`, endAt: `${date}T11:00:00Z`, available: true },
      { startAt: `${date}T11:00:00Z`, endAt: `${date}T11:30:00Z`, available: false },
      { startAt: `${date}T11:30:00Z`, endAt: `${date}T12:00:00Z`, available: true },
    ],
  }));
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider>
        <PaperProvider settings={{ icon: () => null }}><AvailabilityScreen /></PaperProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );

  const start = await screen.findByRole('button', { name: '17:00 – 17:30, còn trống' });
  expect(screen.getByRole('button', { name: '18:00 – 18:30, không khả dụng' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Tiếp tục' })).toBeDisabled();
  const early = screen.getByRole('button', { name: '16:30 – 17:00, còn trống' });
  const late = screen.getByRole('button', { name: '17:30 – 18:00, còn trống' });
  await fireEvent.press(early);
  await fireEvent.press(late);
  expect(screen.getByText('1 khung · 16:30 – 17:00')).toBeTruthy();
  expect(screen.getByText('Chỉ có thể chọn các khung giờ trống liền nhau.')).toBeTruthy();
  await fireEvent.press(early);
  await fireEvent.press(late);
  await fireEvent.press(early);
  expect(screen.getByText('1 khung · 17:30 – 18:00')).toBeTruthy();
  await fireEvent.press(start);
  expect(screen.getByText('2 khung · 17:00 – 18:00')).toBeTruthy();
  await fireEvent.press(late);
  await fireEvent.press(screen.getByRole('button', { name: '18:30 – 19:00, còn trống' }));
  expect(screen.getByText('Chỉ có thể chọn các khung giờ trống liền nhau.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: '17:30 – 18:00, còn trống' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục' }));
  expect(await screen.findByText('Khung giờ chưa được giữ chỗ.')).toBeTruthy();
  expect(screen.getByText(`Cơ sở A · ${court.name}`)).toBeTruthy();
  expect(availability).toHaveBeenCalledTimes(2);
  expect(availability).toHaveBeenLastCalledWith(court.id, expect.any(String), expect.anything());

  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận đặt sân' }));
  const date = availability.mock.calls[0][1];
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/booking/confirm',
    params: { courtId: court.id, startsAt: `${date}T10:00:00Z`, endsAt: `${date}T11:00:00Z` },
  });
});

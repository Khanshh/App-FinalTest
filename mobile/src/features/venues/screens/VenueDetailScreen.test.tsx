import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { fetchVenueDetail } from '../api';
import { DEMO_VENUES } from '../mockData';
import { VenueDetailScreen } from './VenueDetailScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ id: 'test-venue' }),
}));
jest.mock('@/features/auth/SessionProvider', () => ({ useSession: () => ({ session: null }) }));
jest.mock('../api', () => ({ ...jest.requireActual('../api'), fetchVenueDetail: jest.fn() }));

afterEach(() => {
  jest.restoreAllMocks();
});

async function renderDetail(venue: (typeof DEMO_VENUES)[number]) {
  jest.mocked(fetchVenueDetail).mockResolvedValue(venue);
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider>
        <PaperProvider settings={{ icon: () => null }}><VenueDetailScreen /></PaperProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

it('opens directions to the public address and lets guests choose a court time', async () => {
  const venue = { ...DEMO_VENUES[0], id: 'test-venue', name: 'Sân Cầu Lông & Bạn' };
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await renderDetail(venue);

  await fireEvent.press(await screen.findByRole('button', { name: 'Chỉ đường Google Maps' }));
  const url = new URL(openURL.mock.calls[0][0]);
  expect(url.origin + url.pathname).toBe('https://www.google.com/maps/dir/');
  expect(url.searchParams.get('api')).toBe('1');
  expect(url.searchParams.get('destination')).toBe(`${venue.name}, ${venue.address}`);
  await fireEvent.press(screen.getByRole('button', { name: 'Chọn khung giờ' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/venues/[id]/availability',
    params: { id: venue.id },
  });
});

it('shows why time selection is disabled for a demo venue', async () => {
  await renderDetail(DEMO_VENUES[0]);
  expect(await screen.findByRole('button', { name: 'Chọn khung giờ' })).toBeDisabled();
  expect(screen.getByText('Sân minh họa chưa có lịch trống từ hệ thống.')).toBeTruthy();
});

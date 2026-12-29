import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import * as Location from 'expo-location';
import { lightTheme } from '@/theme/theme';
import { DEMO_VENUES } from '../__fixtures__/venues';
import { VenueSearchScreen } from './VenueSearchScreen';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  useIsFocused: () => true,
  usePathname: () => '/venues',
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
}));

jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: null, signIn: jest.fn(), signOut: jest.fn() }),
}));

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: 21, longitude: 105 } })),
  hasServicesEnabledAsync: async () => true,
  geocodeAsync: jest.fn(),
}));

jest.mock('../api', () => ({
  searchVenues: jest.fn(),
}));

const { searchVenues } = jest.requireMock('../api') as { searchVenues: jest.Mock };

function renderSearch() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
        <VenueSearchScreen />
      </PaperProvider>
    </QueryClientProvider>,
  );
}

describe('VenueSearchScreen', () => {
  beforeEach(() => {
    mockPush.mockReset();
    searchVenues.mockReset();
  });

  it('renders venue results and navigates to venue detail on press', async () => {
    searchVenues.mockResolvedValue(DEMO_VENUES.slice(0, 2));

    await renderSearch();

    expect(await screen.findByText('Tân Bình Arena')).toBeTruthy();
    expect(screen.getByText('Sân Cầu Lông Phú Nhuận')).toBeTruthy();

    fireEvent.press(screen.getByText('Tân Bình Arena'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/venues/[id]',
      params: { id: 'venue-tan-binh-arena' },
    });
  });

  it('counts all matching venues without mounting the entire list at once', async () => {
    searchVenues.mockResolvedValue(Array.from({ length: 58 }, (_, index) => ({
      ...DEMO_VENUES[0],
      id: `venue-${index + 1}`,
      name: `Sân ${index + 1}`,
    })));

    await renderSearch();

    expect(await screen.findByText('Sân 1')).toBeTruthy();
    expect(screen.getByText('58 cơ sở phù hợp')).toBeTruthy();
    expect(screen.queryByText('Sân 58')).toBeNull();
  });

  it('filters unknown directory distances using the handset and reuses resolved addresses', async () => {
    searchVenues.mockResolvedValue(DEMO_VENUES.slice(0, 2).map(row => ({ ...row, distanceKm: 0 })));
    jest.mocked(Location.geocodeAsync)
      .mockResolvedValueOnce([{ latitude: 21.04, longitude: 105 }])
      .mockResolvedValueOnce([{ latitude: 21.01, longitude: 105 }]);
    await renderSearch();
    await screen.findByText('Tân Bình Arena');
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Mở bộ lọc'));
    await fireEvent.press(screen.getByText('≤ 2 km'));
    await fireEvent.press(screen.getByText('Áp dụng'));
    expect(await screen.findByText(/1.1 km ·/)).toBeTruthy();
    expect(screen.queryByText('Tân Bình Arena')).toBeNull();
    expect(screen.getByText('Sân Cầu Lông Phú Nhuận')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Mở bộ lọc'));
    await fireEvent.press(screen.getByText('≤ 5 km'));
    await fireEvent.press(screen.getByText('Áp dụng'));
    expect(await screen.findByText('Tân Bình Arena')).toBeTruthy();
    expect(Location.geocodeAsync).toHaveBeenCalledTimes(2);
  });

  it('explains denied location permission and lets the user reset nearest sorting', async () => {
    searchVenues.mockResolvedValue(DEMO_VENUES.slice(0, 1));
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValueOnce({
      status: 'denied',
    } as Location.LocationPermissionResponse);
    await renderSearch();
    await fireEvent.press(screen.getByText('Gần nhất'));
    expect(await screen.findByText('Mở cài đặt')).toBeTruthy();
    expect(screen.queryByText('Không tìm thấy sân phù hợp')).toBeNull();
    await fireEvent.press(screen.getByText('Đặt lại bộ lọc'));
    expect(await screen.findByText('Tân Bình Arena')).toBeTruthy();
  });

  it('shows empty state when no venues match', async () => {
    searchVenues.mockResolvedValue([]);

    await renderSearch();

    expect(await screen.findByText('Không tìm thấy sân phù hợp')).toBeTruthy();
  });

  it('shows error state and retry button when search fails', async () => {
    searchVenues.mockRejectedValueOnce(new Error('boom'));

    await renderSearch();

    expect(await screen.findByText('Không thể tải danh sách sân. Vui lòng thử lại.')).toBeTruthy();
    expect(screen.queryByText('0 cơ sở phù hợp')).toBeNull();
    expect(screen.getByText('Thử lại')).toBeTruthy();
  });
});

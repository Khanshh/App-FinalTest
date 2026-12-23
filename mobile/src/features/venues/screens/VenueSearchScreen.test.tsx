import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { lightTheme } from '@/theme/theme';
import { DEMO_VENUES } from '../__fixtures__/venues';
import { VenueSearchScreen } from './VenueSearchScreen';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  usePathname: () => '/venues',
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
}));

jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: null, signIn: jest.fn(), signOut: jest.fn() }),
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

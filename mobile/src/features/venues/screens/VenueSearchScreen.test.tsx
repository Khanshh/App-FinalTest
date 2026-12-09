import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { lightTheme } from '@/theme/theme';
import { DEMO_VENUES } from '../mockData';
import { VenueSearchScreen } from './VenueSearchScreen';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
}));

jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: null, signIn: jest.fn(), signOut: jest.fn() }),
}));

jest.mock('../api', () => ({
  searchVenues: jest.fn(),
}));

const { searchVenues } = jest.requireMock('../api') as { searchVenues: jest.Mock };

describe('VenueSearchScreen', () => {
  beforeEach(() => {
    mockPush.mockReset();
    searchVenues.mockReset();
  });

  it('renders venue results and navigates to venue detail on press', async () => {
    searchVenues.mockResolvedValue(DEMO_VENUES.slice(0, 2));

    await render(
      <PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
        <VenueSearchScreen />
      </PaperProvider>,
    );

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

    await render(
      <PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
        <VenueSearchScreen />
      </PaperProvider>,
    );

    expect(await screen.findByText('Không tìm thấy sân phù hợp')).toBeTruthy();
  });

  it('shows error state and retry button when search fails', async () => {
    searchVenues.mockRejectedValueOnce(new Error('boom'));

    await render(
      <PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
        <VenueSearchScreen />
      </PaperProvider>,
    );

    expect(await screen.findByText('Không thể tải danh sách sân. Vui lòng thử lại.')).toBeTruthy();
    expect(screen.getByText('Thử lại')).toBeTruthy();
  });
});

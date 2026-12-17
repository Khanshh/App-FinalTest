import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AccountProvider } from '@/features/account/AccountProvider';
import { PreferencesProvider } from '@/features/account/PreferencesProvider';
import { lightTheme } from '@/theme/theme';
import { OwnerProvider } from '../OwnerProvider';
import { AddCourtScreen } from './AddCourtScreen';
import { OwnerApplyScreen } from './OwnerApplyScreen';
import { OwnerVenueScheduleScreen } from './OwnerVenueScheduleScreen';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  launchImageLibraryAsync: jest.fn().mockResolvedValue({ canceled: true, assets: [] }),
  launchCameraAsync: jest.fn().mockResolvedValue({ canceled: true, assets: [] }),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn().mockResolvedValue({ canceled: true, assets: [] }),
}));

jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({
    session: null,
    signIn: jest.fn(),
    signOut: jest.fn(),
  }),
}));

async function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 20, left: 0, right: 0, bottom: 16 },
      }}
    >
      <PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
        <QueryClientProvider client={client}>
          <PreferencesProvider>
            <AccountProvider>
              <OwnerProvider>{ui}</OwnerProvider>
            </AccountProvider>
          </PreferencesProvider>
        </QueryClientProvider>
      </PaperProvider>
    </SafeAreaProvider>,
  );
}

describe('Owner role screens', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockReplace.mockClear();
    mockBack.mockClear();
  });

  it('submits owner application and navigates to status screen', async () => {
    await renderWithProviders(<OwnerApplyScreen />);

    await fireEvent.changeText(screen.getByPlaceholderText('Tân Bình Arena'), 'Tân Bình Arena');
    await fireEvent.changeText(
      screen.getByPlaceholderText('145 Trường Chinh, P. Tân Hưng Thuận, Q.12'),
      '145 Trường Chinh, Q.12',
    );

    await fireEvent.press(screen.getByText('Gửi hồ sơ cho admin'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/owner/application-status');
    });
  });

  it('renders venue schedule with KPI stats, court tabs, and add court button', async () => {
    await renderWithProviders(<OwnerVenueScheduleScreen />);

    await waitFor(() => {
      expect(screen.getByText('Tân Bình Arena')).toBeTruthy();
      expect(screen.getByText('Lượt đặt')).toBeTruthy();
      expect(screen.getByText('Thêm sân mới')).toBeTruthy();
    });

    await fireEvent.press(screen.getByText('Thêm sân mới'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/owner/courts/new',
      params: { venueId: 'venue-tan-binh-arena' },
    });
  });

  it('renders add court screen and saves new court', async () => {
    await renderWithProviders(<AddCourtScreen />);

    expect(screen.getByText('Thêm sân mới')).toBeTruthy();
    expect(screen.getByText('Đang hoạt động')).toBeTruthy();

    await fireEvent.press(screen.getByText('Lưu sân'));
    await waitFor(() => {
      expect(mockBack).toHaveBeenCalled();
    });
  });
});

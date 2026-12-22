import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PreferencesProvider } from '@/features/account/PreferencesProvider';
import { messagesApi } from '@/features/messages/api';
import { darkTheme, lightTheme } from '@/theme/theme';
import { fetchOwnerBookingDetail, submitOwnerApplication } from '../api';
import { OwnerProvider } from '../OwnerProvider';
import { AddCourtScreen } from './AddCourtScreen';
import { OwnerBookingDetailScreen } from './OwnerBookingDetailScreen';
import { OwnerApplyScreen } from './OwnerApplyScreen';
import { OwnerVenueScheduleScreen } from './OwnerVenueScheduleScreen';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack }),
  useLocalSearchParams: () => ({ id: 'booking-1' }),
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
    session: { userId: 'owner', accessToken: 'test-token' },
    signIn: jest.fn(),
    signOut: jest.fn(),
  }),
}));

jest.mock('@/features/account/AccountProvider', () => ({
  useAccount: () => ({
    profile: { userId: 'owner', fullName: 'Owner Test', isOwner: true },
    refreshProfileAsOwner: jest.fn(),
  }),
}));

jest.mock('../api', () => {
  const venue = { id: 'venue-tan-binh-arena', name: 'Tân Bình Arena', activeCourtCount: 0 };
  return {
    fetchOwnerBookingDetail: jest.fn(),
    fetchMyOwnerApplications: jest.fn().mockResolvedValue([]),
    fetchOwnerVenues: jest.fn().mockResolvedValue({ venues: [venue] }),
    fetchOwnerVenueSchedule: jest.fn().mockResolvedValue({
      venue, courts: [], slots: [],
      stats: { bookingsCount: 0, averageRevenueVnd: '0', occupancyPercent: 0 },
    }),
    submitOwnerApplication: jest.fn().mockResolvedValue({ id: 'app', status: 'PENDING' }),
    createOwnerCourt: jest.fn().mockResolvedValue({ id: 'court' }),
  };
});

async function renderWithProviders(ui: React.ReactElement, theme = lightTheme) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 20, left: 0, right: 0, bottom: 16 },
      }}
    >
      <PaperProvider theme={theme} settings={{ icon: () => null }}>
        <QueryClientProvider client={client}>
          <PreferencesProvider>
              <OwnerProvider>{ui}</OwnerProvider>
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

    await fireEvent.changeText(screen.getByPlaceholderText('Nhập số điện thoại liên hệ'), '0900000000');
    await fireEvent.changeText(screen.getByPlaceholderText('Nhập tên cơ sở'), 'Tân Bình Arena');
    await fireEvent.changeText(
      screen.getByPlaceholderText('Nhập địa chỉ cơ sở'),
      '145 Trường Chinh, Q.12',
    );

    await fireEvent.changeText(screen.getByPlaceholderText('120.000'), '120000');
    await fireEvent.press(screen.getByText('Gửi hồ sơ cho admin'));

    await waitFor(() => {
      expect(submitOwnerApplication).toHaveBeenCalledWith(
        'test-token', expect.objectContaining({ contactPhone: '0900000000' }),
      );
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

    await screen.findByText('Tân Bình Arena');
    await fireEvent.changeText(screen.getByPlaceholderText('Nhập tên sân'), 'Sân 1');
    await fireEvent.changeText(screen.getByPlaceholderText('120.000'), '120000');
    await fireEvent.press(screen.getByText('Lưu sân'));
    await waitFor(() => {
      expect(mockBack).toHaveBeenCalled();
    });
  });
});

it('shows a paid booking without a manual receipt action', async () => {
  const paid = {
    id: 'booking-1', bookingCode: 'SHT-1', status: 'CONFIRMED', paymentStatus: 'PAID',
    customerName: 'Khách', customerPhone: '', venueId: 'v', venueName: 'Cơ sở', courtId: 'c',
    courtName: 'Sân', courtCategory: 'VIP', bookingDate: '2030-01-01', startTime: '09:00',
    endTime: '10:00', playerCount: 2, totalPriceVnd: '120000', customerNote: null, timeline: [],
  } as const;
  jest.mocked(fetchOwnerBookingDetail).mockResolvedValue({ ...paid, timeline: [] });
  await renderWithProviders(<OwnerBookingDetailScreen />);
  expect(await screen.findByText('Đã xác nhận')).toBeTruthy();
  expect(screen.getByText(/Đã thanh toán đủ/)).toBeTruthy();
  expect(screen.queryByText('Xác nhận đã nhận tiền')).toBeNull();
  expect(screen.queryByLabelText('Gọi điện cho khách')).toBeNull();
  const chat = jest.spyOn(messagesApi, 'openVenue').mockResolvedValue({ id: 'chat', kind: 'VENUE' });
  await fireEvent.press(screen.getByLabelText('Nhắn tin cho khách'));
  await waitFor(() => expect(chat).toHaveBeenCalledWith('test-token', 'v', 'booking-1'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/messages/[conversationId]', params: { conversationId: 'chat' } });
  chat.mockRestore();
});

it('uses dark theme foreground and background colors in the owner schedule', async () => {
  await renderWithProviders(<OwnerVenueScheduleScreen />, darkTheme);
  expect(await screen.findByText('Tân Bình Arena')).toHaveStyle({ color: darkTheme.colors.onSurface });
  expect(screen.getByText('Thêm sân mới')).toHaveStyle({ color: darkTheme.colors.onPrimary });
});

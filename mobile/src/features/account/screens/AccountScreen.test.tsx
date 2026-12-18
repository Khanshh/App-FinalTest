import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { lightTheme } from '@/theme/theme';
import { PreferencesProvider } from '../PreferencesProvider';
import { AccountProvider } from '../AccountProvider';
import { AccountScreen } from './AccountScreen';

const mockPush = jest.fn();
const createTestClient = () => new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: Infinity } },
});

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  usePathname: () => '/account',
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../api', () => ({
  fetchBookingStats: jest.fn().mockResolvedValue({ bookingsCount: 17, playHours: 8 }),
  fetchAccountProfile: jest.fn().mockResolvedValue({
    userId: 'demo-user-001',
    email: 'minh.nguyen@gmail.com',
    fullName: 'Nguyễn Minh',
    phone: '+84 912 345 678',
    phoneVerified: true,
    avatarUrl: null,
    dateOfBirth: '1994-05-12',
    area: 'Tân Bình, TP. HCM',
    gender: 'MALE',
    roles: ['CUSTOMER', 'OWNER'],
    isOwner: true,
  }),
  fetchOwnerPaymentQrs: jest.fn().mockResolvedValue([]),
  fetchOwnerPromotions: jest.fn().mockResolvedValue({
    items: [],
    totalUsed: 0,
    activeCount: 0,
    totalDiscountVnd: '0',
  }),
}));

jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({
    session: { userId: 'demo-user-001', accessToken: 'test', email: 'test@example.test' },
    signIn: jest.fn(),
    signOut: jest.fn(),
  }),
}));

describe('AccountScreen', () => {
  it('renders customer overview with role badge and settings navigation', async () => {
    await render(
      <PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
        <QueryClientProvider client={createTestClient()}>
          <PreferencesProvider><AccountProvider>
            <AccountScreen />
          </AccountProvider></PreferencesProvider>
        </QueryClientProvider>
      </PaperProvider>,
    );

    expect(screen.getAllByText('Tài khoản').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Đăng ký làm chủ sân')).toBeTruthy();
    expect(screen.getByText('Cài đặt ứng dụng')).toBeTruthy();
    expect(screen.getByText('Trợ giúp & hỗ trợ')).toBeTruthy();
    expect(await screen.findByText('17')).toBeTruthy();
    expect(screen.getByText('Đăng xuất')).toBeTruthy();
    await fireEvent.press(screen.getByText('Ưu đãi của tôi'));
    expect(mockPush).toHaveBeenCalledWith('/account/my-promotions');
  });

  it('renders owner overview when forcedRole is OWNER', async () => {
    await render(
      <PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
        <QueryClientProvider client={createTestClient()}>
          <PreferencesProvider><AccountProvider>
            <AccountScreen forcedRole="OWNER" />
          </AccountProvider></PreferencesProvider>
        </QueryClientProvider>
      </PaperProvider>,
    );

    expect(await screen.findByText('Chủ sân đã duyệt')).toBeTruthy();
    expect(screen.getByText('Mã QR nhận tiền')).toBeTruthy();
    expect(screen.getByText('Ưu đãi của sân')).toBeTruthy();
  });
});

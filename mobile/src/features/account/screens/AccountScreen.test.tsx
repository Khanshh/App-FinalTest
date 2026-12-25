import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { lightTheme } from '@/theme/theme';
import { PreferencesProvider } from '../PreferencesProvider';
import { AccountProvider } from '../AccountProvider';
import { fetchAccountProfile } from '../api';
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
}));

jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({
    session: { userId: 'demo-user-001', accessToken: 'test', email: 'test@example.test' },
    signIn: jest.fn(),
    signOut: jest.fn(),
  }),
}));

describe('AccountScreen', () => {
  it.each([false, true])('shows customer actions for isOwner=%s', async isOwner => {
    if (!isOwner) {
      const profile = await fetchAccountProfile('test');
      jest.mocked(fetchAccountProfile).mockResolvedValueOnce({ ...profile, isOwner: false, roles: ['CUSTOMER'] });
    }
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
    expect(await screen.findByText('Nguyễn Minh')).toBeTruthy();
    if (isOwner) {
      expect(screen.getByText('Xem chế độ Chủ sân')).toBeTruthy();
      expect(screen.queryByText('Đăng ký làm chủ sân')).toBeNull();
    } else {
      expect(screen.getByText('Đăng ký làm chủ sân')).toBeTruthy();
    }
    expect(screen.getByText('Cài đặt ứng dụng')).toBeTruthy();
    expect(screen.getByText('Trợ giúp & hỗ trợ')).toBeTruthy();
    expect(await screen.findByText('17')).toBeTruthy();
    expect(screen.getByText('Đăng xuất')).toBeTruthy();
    expect(screen.queryByText('Ưu đãi của tôi')).toBeNull();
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
    expect(screen.queryByText('Mã QR nhận tiền')).toBeNull();
    expect(screen.queryByText('Ưu đãi của sân')).toBeNull();
  });
});

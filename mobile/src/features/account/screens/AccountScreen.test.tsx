import { render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { lightTheme } from '@/theme/theme';
import { PreferencesProvider } from '../PreferencesProvider';
import { AccountProvider } from '../AccountProvider';
import { AccountScreen } from './AccountScreen';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  usePathname: () => '/account',
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../api', () => ({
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
    session: null,
    signIn: jest.fn(),
    signOut: jest.fn(),
  }),
}));

describe('AccountScreen', () => {
  it('renders customer overview with role badge and settings navigation', async () => {
    await render(
      <PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
        <PreferencesProvider><AccountProvider>
          <AccountScreen />
        </AccountProvider></PreferencesProvider>
      </PaperProvider>,
    );

    expect(screen.getAllByText('Tài khoản').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Đăng ký làm chủ sân')).toBeTruthy();
    expect(screen.getByText('Cài đặt ứng dụng')).toBeTruthy();
    expect(screen.getByText('Trợ giúp & hỗ trợ')).toBeTruthy();
    expect(screen.getByText('Đăng xuất')).toBeTruthy();
  });

  it('renders owner overview when forcedRole is OWNER', async () => {
    await render(
      <PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
        <PreferencesProvider><AccountProvider>
          <AccountScreen forcedRole="OWNER" />
        </AccountProvider></PreferencesProvider>
      </PaperProvider>,
    );

    expect(screen.getByText('Chủ sân đã duyệt')).toBeTruthy();
    expect(screen.getByText('Mã QR nhận tiền')).toBeTruthy();
    expect(screen.getByText('Ưu đãi của sân')).toBeTruthy();
  });
});

import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { lightTheme } from '@/theme/theme';
import { AccountProvider } from '../AccountProvider';
import { CustomerPromotionsScreen } from './CustomerPromotionsScreen';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: null, signIn: jest.fn(), signOut: jest.fn() }),
}));

describe('CustomerPromotionsScreen', () => {
  beforeEach(() => {
    mockPush.mockReset();
  });

  it('renders voucher cards without create or edit buttons and opens detail on press', async () => {
    await render(
      <PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
        <AccountProvider>
          <CustomerPromotionsScreen />
        </AccountProvider>
      </PaperProvider>,
    );

    expect(screen.getByText('Giảm 20% khung giờ sáng')).toBeTruthy();
    expect(screen.queryByText('+ Tạo ưu đãi mới')).toBeNull();
    expect(screen.queryByText('Chỉnh sửa')).toBeNull();

    fireEvent.press(screen.getByText('Giảm 20% khung giờ sáng'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/account/promotion-detail',
      params: { id: 'promo-001' },
    });
  });
});

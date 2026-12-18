import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { lightTheme } from '@/theme/theme';
import { CustomerPromotionsScreen } from './CustomerPromotionsScreen';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
}));

jest.mock('../AccountProvider', () => ({ useAccount: () => ({ t: (key: string) => key }) }));
const mockCatalog = jest.fn();
jest.mock('../useCustomerPromotions', () => ({ useCustomerPromotions: () => mockCatalog() }));

describe('CustomerPromotionsScreen', () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockCatalog.mockReturnValue({ isEnabled: true, data: [{
      id: 'promo-001', title: 'Giảm 20% khung giờ sáng', discountType: 'PERCENT',
      discountValue: '20', minOrderVnd: '0', remaining: 5, status: 'ACTIVE',
    }] });
  });

  it('shows the empty state when the API returns no promotions', async () => {
    mockCatalog.mockReturnValue({ isEnabled: true, data: [] });
    await render(<PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
      <CustomerPromotionsScreen />
    </PaperProvider>);
    expect(screen.getByText('promo.empty')).toBeTruthy();
  });

  it('renders voucher cards without create or edit buttons and opens detail on press', async () => {
    await render(
      <PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
          <CustomerPromotionsScreen />
      </PaperProvider>,
    );

    expect(screen.getByText('Giảm 20% khung giờ sáng')).toBeTruthy();
    expect(screen.queryByText('+ Tạo ưu đãi mới')).toBeNull();
    expect(screen.queryByText('Chỉnh sửa')).toBeNull();

    await fireEvent.press(screen.getByText('Giảm 20% khung giờ sáng'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/account/promotion-detail',
      params: { id: 'promo-001' },
    });
  });
});

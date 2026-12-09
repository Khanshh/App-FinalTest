import { render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HomeScreen } from './HomeScreen';

jest.mock('@/features/notifications/NotificationBell', () => ({ NotificationBell: () => null }));

it('shows the demo Home without requiring a backend', async () => {
  await render(
    <SafeAreaProvider>
      <PaperProvider><HomeScreen /></PaperProvider>
    </SafeAreaProvider>,
  );
  expect(screen.getByText('Dữ liệu minh họa')).toBeTruthy();
  expect(screen.getByText('Tân Bình Arena')).toBeTruthy();
  expect(screen.getByText('Giờ sáng giảm 20%')).toBeTruthy();
  expect(screen.getByLabelText('Tìm sân')).toBeTruthy();
  expect(screen.getByLabelText('Tài khoản')).toBeTruthy();
  expect(screen.getByLabelText('Lịch đặt, chưa khả dụng')).toBeTruthy();
});

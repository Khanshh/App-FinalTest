import { render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HomeScreen } from './HomeScreen';

jest.mock('@/features/notifications/NotificationBell', () => ({ NotificationBell: () => null }));

it('shows the reference home with clearly labeled demo data', async () => {
  await render(
    <SafeAreaProvider>
      <PaperProvider><HomeScreen /></PaperProvider>
    </SafeAreaProvider>,
  );
  expect(screen.getByText('Dữ liệu minh họa')).toBeTruthy();
  expect(screen.getByText('Tân Bình Arena')).toBeTruthy();
  expect(screen.getByText('Giờ sáng giảm 20%')).toBeTruthy();
  expect(screen.getByLabelText('Tìm sân, chưa khả dụng')).toBeTruthy();
});

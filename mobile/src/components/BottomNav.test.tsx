import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, usePathname } from 'expo-router';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BottomNav } from './BottomNav';

jest.mock('expo-router', () => ({ router: { replace: jest.fn() }, usePathname: jest.fn() }));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);

it.each([
  ['/', 'Trang chủ'],
  ['/home', 'Trang chủ'],
  ['/venues', 'Tìm sân'],
  ['/venues/court/availability', 'Tìm sân'],
  ['/bookings', 'Lịch đặt'],
  ['/bookings/detail/order', 'Lịch đặt'],
  ['/booking/confirm', 'Lịch đặt'],
  ['/messages', 'Tin nhắn'],
  ['/messages/owner', 'Tin nhắn'],
  ['/messages/conversation', 'Tin nhắn'],
  ['/account', 'Tài khoản'],
  ['/account/settings', 'Tài khoản'],
])('selects only the tab for %s', async (path, label) => {
  jest.mocked(usePathname).mockReturnValue(path);
  await render(<SafeAreaProvider><PaperProvider settings={{ icon: () => null }}>
    <BottomNav outline />
  </PaperProvider></SafeAreaProvider>);
  expect(screen.getAllByRole('button', { selected: true })).toEqual([screen.getByRole('button', { name: label })]);
});

it('replaces the customer inbox only once on two quick taps', async () => {
  jest.mocked(usePathname).mockReturnValue('/home');
  await render(<SafeAreaProvider><PaperProvider settings={{ icon: () => null }}>
    <BottomNav />
  </PaperProvider></SafeAreaProvider>);
  const inbox = screen.getByLabelText('Tin nhắn');
  await fireEvent.press(inbox);
  await fireEvent.press(inbox);
  expect(router.replace).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledWith('/messages');
});

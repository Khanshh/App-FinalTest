import { render, screen, fireEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { requestCode, verifyCode, type LoginSession } from './api';
import LoginFlow from './LoginFlow';
import { useSession } from './SessionProvider';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() }, useLocalSearchParams: jest.fn(), Stack: { Screen: () => null },
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('./api', () => ({ requestCode: jest.fn(), verifyCode: jest.fn() }));
jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('./SessionProvider', () => ({ useSession: jest.fn() }));

const address = 'player@gmail.com';

it('requests the OTP before opening the code screen', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ screen: 'login' });
  jest.mocked(requestCode).mockResolvedValue({ resendAfterSeconds: 60 });
  await render(<LoginFlow />);
  await fireEvent.changeText(screen.getByLabelText('Email'), ' Player@gmail.com ');
  await fireEvent.press(screen.getByText('Nhận mã xác thực'));
  expect(requestCode).toHaveBeenCalledWith(address);
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/', params: { screen: 'otp', email: address, until: expect.any(String) },
  });
});

it('resends, shows server wait time and passes a verified session to secure storage', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ screen: 'otp', email: address });
  const signIn = jest.fn();
  jest.mocked(useSession).mockReturnValue({ session: null, signIn, signOut: jest.fn() });
  jest.mocked(requestCode).mockResolvedValue({ resendAfterSeconds: 83 });
  const session = { userId: 'example' } as LoginSession;
  jest.mocked(verifyCode).mockResolvedValue(session);
  await render(<LoginFlow />);
  await fireEvent.press(screen.getByText('Gửi lại mã'));
  expect(screen.getByText(/Gửi lại mã sau 1:2/)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Mã OTP gồm 6 chữ số'), '012345');
  await fireEvent.press(screen.getByText('Xác nhận'));
  expect(verifyCode).toHaveBeenCalledWith(address, '012345');
  expect(signIn).toHaveBeenCalledWith(session);
});

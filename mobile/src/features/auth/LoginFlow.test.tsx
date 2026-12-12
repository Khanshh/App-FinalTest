import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import {
  completePasswordReset, login, requestPasswordReset, requestRegistration,
  verifyPasswordReset, verifyRegistration, type LoginSession,
} from './api';
import LoginFlow from './LoginFlow';
import { useSession } from './SessionProvider';

jest.mock('expo-router', () => ({
  router: { replace: jest.fn() }, useLocalSearchParams: jest.fn(),
  Stack: { Screen: () => null }, Redirect: () => null,
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('./api', () => ({
  completePasswordReset: jest.fn(), login: jest.fn(), requestPasswordReset: jest.fn(),
  requestRegistration: jest.fn(), verifyPasswordReset: jest.fn(), verifyRegistration: jest.fn(),
}));
jest.mock('./SessionProvider', () => ({ useSession: jest.fn() }));

const address = 'player@gmail.com';
const session = { userId: 'example' } as LoginSession;
const signIn = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSession).mockReturnValue({
    session: null, signIn, signInDevelopment: jest.fn(), signOut: jest.fn(),
  });
});

it('logs in with Gmail and password without requesting an OTP', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ screen: 'login' });
  jest.mocked(login).mockResolvedValue(session);
  await render(<LoginFlow />);
  await fireEvent.changeText(screen.getByLabelText('Gmail'), ' Player@gmail.com ');
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'safe-password');
  await fireEvent.press(screen.getAllByText('Đăng nhập').at(-1)!);
  expect(login).toHaveBeenCalledWith(address, 'safe-password');
  expect(signIn).toHaveBeenCalledWith(session);
  expect(requestRegistration).not.toHaveBeenCalled();
});

it('registers only after requesting and verifying the email code', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ screen: 'register' });
  jest.mocked(requestRegistration).mockResolvedValue({ resendAfterSeconds: 60 });
  jest.mocked(verifyRegistration).mockResolvedValue(session);
  await render(<LoginFlow />);
  await fireEvent.changeText(screen.getByLabelText('Gmail'), ' Player@gmail.com ');
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'safe-password');
  await fireEvent.press(screen.getByText('Gửi mã OTP'));
  expect(requestRegistration).toHaveBeenCalledWith(address, 'safe-password');
  expect(signIn).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Chữ số OTP 1 trên 6'), '012345');
  await fireEvent.press(screen.getByText('Xác nhận đăng ký'));
  expect(verifyRegistration).toHaveBeenCalledWith(address, '012345');
  expect(signIn).toHaveBeenCalledWith(session, 'registration');
});

it('verifies OTP before allowing a new password', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ screen: 'forgot' });
  jest.mocked(requestPasswordReset).mockResolvedValue({ resendAfterSeconds: 60 });
  jest.mocked(verifyPasswordReset).mockResolvedValue({ resetToken: 'short-lived-grant' });
  jest.mocked(completePasswordReset).mockResolvedValue();
  await render(<LoginFlow />);
  await fireEvent.changeText(screen.getByLabelText('Gmail'), address);
  await fireEvent.press(screen.getByText('Gửi mã OTP'));
  expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull();
  for (const [index, digit] of [...'654321'].entries()) {
    await fireEvent.changeText(screen.getByLabelText(`Chữ số OTP ${index + 1} trên 6`), digit);
  }
  await fireEvent.press(screen.getByText('Xác minh Gmail'));
  expect(verifyPasswordReset).toHaveBeenCalledWith(address, '654321');
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu mới'), 'new-password');
  await fireEvent.press(screen.getByText('Lưu mật khẩu mới'));
  expect(completePasswordReset).toHaveBeenCalledWith('short-lived-grant', 'new-password');
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/', params: { screen: 'login' } });
});

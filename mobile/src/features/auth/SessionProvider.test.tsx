import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Pressable, Text } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { queryClient } from '@/lib/queryClient';
import { ApiError } from '@/lib/http';
import { renewSession, revokeSession, type LoginSession } from './api';
import { SessionProvider, useSession } from './SessionProvider';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));
jest.mock('./api', () => ({ renewSession: jest.fn(), revokeSession: jest.fn() }));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);

const login: LoginSession = {
  userId: 'id1', email: 'example@gmail.com', accessToken: 'access', refreshToken: 'refresh',
  accessTokenExpiresAt: new Date(Date.now() + 900000).toISOString(),
  refreshTokenExpiresAt: new Date(Date.now() + 604800000).toISOString(),
};

function Account({ nextLogin = login }: { nextLogin?: LoginSession }) {
  const { session, signIn, signOut } = useSession();
  return <Pressable onPress={() => session ? signOut() : signIn(nextLogin)}>
    <Text>{session?.email ?? 'Đăng nhập'}</Text>
  </Pressable>;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  queryClient.clear();
});

it('stores only the refresh credential and isolates accounts across logout and sign-in', async () => {
  const view = await render(<SessionProvider><Account /></SessionProvider>);
  await fireEvent.press(await screen.findByText('Đăng nhập'));
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('shuttle.refreshToken', 'refresh');
  queryClient.setQueryData(['private'], 'old account');
  await fireEvent.press(await screen.findByText(login.email));
  expect(revokeSession).toHaveBeenCalledWith('refresh');
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('shuttle.refreshToken');
  expect(queryClient.getQueryData(['private'])).toBeUndefined();
  expect(await screen.findByText('Đăng nhập')).toBeTruthy();
  const other = { ...login, userId: 'id2', email: 'second@gmail.com', accessToken: 'access2', refreshToken: 'refresh2' };
  await view.rerender(<SessionProvider><Account nextLogin={other} /></SessionProvider>);
  await fireEvent.press(screen.getByText('Đăng nhập'));
  expect(await screen.findByText(other.email)).toBeTruthy();
  expect(screen.queryByText(login.email)).toBeNull();
  expect(queryClient.getQueryData(['private'])).toBeUndefined();
  expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith('shuttle.refreshToken', 'refresh2');
});

it('restores a saved session after a temporary connection failure', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue('refresh');
  jest.mocked(renewSession).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(login);
  await render(<SessionProvider><Account /></SessionProvider>);
  await fireEvent.press(await screen.findByText('Thử khôi phục phiên'));
  expect(await screen.findByText(login.email)).toBeTruthy();
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
});

it('returns to login and clears private cache after server revocation', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue('refresh');
  jest.mocked(renewSession).mockRejectedValue(new ApiError('expired', 'http', 401));
  queryClient.setQueryData(['private'], 'old account');
  await render(<SessionProvider><Account /></SessionProvider>);
  expect(await screen.findByText('Đăng nhập')).toBeTruthy();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalled();
  expect(queryClient.getQueryData(['private'])).toBeUndefined();
});

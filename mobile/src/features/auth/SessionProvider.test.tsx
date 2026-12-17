import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Pressable, Text } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { queryClient } from '@/lib/queryClient';
import { ApiError } from '@/lib/http';
import { AppProviders } from '@/providers/AppProviders';
import { designColors } from '@/theme/theme';
import { updateAccountProfile } from '@/features/account/api';
import { renewSession, revokeSession, type LoginSession } from './api';
import { SessionProvider, useSession } from './SessionProvider';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));
jest.mock('react-native-paper-dates', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    en: {}, registerTranslation: jest.fn(),
    DatePickerModal: ({ date, onDismiss, onConfirm }: {
      date: Date; onDismiss: () => void; onConfirm: (result: { date: Date }) => void;
    }) => <>
      <Pressable accessibilityLabel="Đóng" onPress={onDismiss} />
      <Pressable onPress={() => onConfirm({ date: new Date(date.getFullYear(), date.getMonth(), 29) })}>
        <Text>29</Text>
      </Pressable>
    </>,
  };
});

jest.mock('./api', () => ({ renewSession: jest.fn(), revokeSession: jest.fn() }));
jest.mock('@/features/account/api', () => ({ updateAccountProfile: jest.fn() }));
jest.mock('@/features/owner/api', () => ({
  fetchMyOwnerApplications: jest.fn().mockResolvedValue([]),
  fetchOwnerVenues: jest.fn().mockResolvedValue({ venues: [] }),
}));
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
  jest.mocked(revokeSession).mockResolvedValue(undefined);
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  queryClient.clear();
});

it('stores only the refresh credential and isolates accounts across logout and sign-in', async () => {
  const view = await render(<SessionProvider><Account /></SessionProvider>);
  await fireEvent.press(await screen.findByText('Đăng nhập'));
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('shuttle.refreshToken', 'refresh');
  queryClient.setQueryData(['private'], 'old account');
  await fireEvent.press(await screen.findByText(login.email));
  expect(await screen.findByText('Đăng nhập')).toBeTruthy();
  expect(revokeSession).toHaveBeenCalledWith('refresh');
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('shuttle.refreshToken');
  expect(queryClient.getQueryData(['private'])).toBeUndefined();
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

it('resumes unfinished registration and continues only after the profile is saved', async () => {
  const stored: Record<string, string> = {
    'shuttle.refreshToken': 'refresh',
    'shuttle.pendingProfile.id1': '1',
    'shuttle.account.preferences': JSON.stringify({ themeMode: 'dark' }),
  };
  jest.mocked(SecureStore.getItemAsync).mockImplementation(async key => stored[key] ?? null);
  jest.mocked(renewSession).mockResolvedValue(login);
  jest.mocked(updateAccountProfile).mockRejectedValueOnce(new Error('Mất kết nối'));
  await render(<AppProviders><Account /></AppProviders>);
  expect(await screen.findByText('Hoàn thiện hồ sơ')).toHaveStyle({ color: designColors.dark.ink });
  expect(screen.getByText(login.email)).toBeTruthy();
  await fireEvent.press(screen.getByText('Lưu và tiếp tục'));
  expect(updateAccountProfile).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Họ và tên'), ' Mai Anh ');
  await fireEvent.changeText(screen.getByLabelText('Số điện thoại'), '0912 345 678');
  await fireEvent.changeText(screen.getByLabelText('Ngày sinh'), '31/02/2000');
  await fireEvent.press(screen.getByText('Lưu và tiếp tục'));
  expect(updateAccountProfile).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Ngày sinh'), '28/02/2000');
  await fireEvent.press(screen.getByLabelText('Chọn ngày sinh'));
  await fireEvent.press(await screen.findByLabelText('Đóng'));
  expect(screen.getByLabelText('Ngày sinh')).toHaveDisplayValue('28/02/2000');
  await fireEvent.press(screen.getByLabelText('Chọn ngày sinh'));
  await fireEvent.press(await screen.findByText('29'));
  expect(screen.getByLabelText('Ngày sinh')).toHaveDisplayValue('29/02/2000');
  await fireEvent.press(screen.getByText('Nữ'));
  await fireEvent.press(screen.getByText('Lưu và tiếp tục'));
  expect(await screen.findByText('Mất kết nối')).toBeTruthy();
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Lưu và tiếp tục'));
  expect(updateAccountProfile).toHaveBeenLastCalledWith('access', {
    fullName: 'Mai Anh', phone: '0912345678', dateOfBirth: '2000-02-29', gender: 'FEMALE',
  });
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('shuttle.pendingProfile.id1');
  expect(screen.queryByText('Hoàn thiện hồ sơ')).toBeNull();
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

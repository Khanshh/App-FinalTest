import { fireEvent, render, screen } from '@testing-library/react-native';
import { AxiosError, type AxiosAdapter } from 'axios';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import { Text } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { http } from '@/lib/http';
import { lightTheme } from '@/theme/theme';
import { AccountProvider, useAccount } from '../AccountProvider';
import { PreferencesProvider } from '../PreferencesProvider';
import { OwnerQrScreen } from './OwnerQrScreen';

const savedQr = {
  id: '66a71590-7e0c-4562-b601-ff95ad4c136e',
  bankName: 'MB Bank',
  accountNumber: '123456789',
  accountHolder: 'OWNER EXAMPLE',
  qrImageUrl: 'https://example.test/owner-qr.png',
  isDefault: true,
  updatedAt: '2026-12-16T10:00:00Z',
};

const mockSession = { userId: 'owner-a', email: 'owner@example.test', accessToken: 'owner-token' };
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: mockSession }),
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));

const originalAdapter = http.defaults.adapter;
const ownerQrPath = '/api/v1/owner/payment-qrs';

function setupAdapter({ failPut = false, existing = [savedQr] } = {}) {
  const adapter = jest.fn<ReturnType<AxiosAdapter>, Parameters<AxiosAdapter>>(async (config) => {
    const path = new URL(http.getUri(config)).pathname;
    const response = { config, status: 200, statusText: 'OK', headers: {}, data: {} };
    if (path === '/api/v1/account/profile') {
      return { ...response, data: { userId: mockSession.userId, isOwner: true, roles: ['OWNER'] } };
    }
    if (path.endsWith('/owner/promotions')) return { ...response, data: { items: [] } };
    if (path === '/api/v1/media') return { ...response, data: { url: '/api/v1/media/11111111-1111-4111-8111-111111111111' } };
    if (path !== ownerQrPath) throw new Error(`Unexpected path: ${path}`);
    if (config.method === 'get') return { ...response, data: existing };
    if (failPut) {
      throw new AxiosError('Save failed', AxiosError.ERR_BAD_RESPONSE, config, undefined, {
        ...response, status: 503,
      });
    }
    return { ...response, data: { ...savedQr, ...JSON.parse(config.data), id: savedQr.id } };
  });
  http.defaults.adapter = adapter;
  return adapter;
}

afterEach(() => {
  http.defaults.adapter = originalAdapter;
  jest.clearAllMocks();
});

function QrFormWithCurrentServerValue() {
  const { ownerQr } = useAccount();
  return <>
    <OwnerQrScreen />
    <Text testID="server-account-number">{ownerQr?.accountNumber}</Text>
  </>;
}

async function openScreen() {
  await render(
    <SafeAreaProvider>
      <PaperProvider theme={lightTheme} settings={{ icon: () => null }}>
        <PreferencesProvider><AccountProvider><QrFormWithCurrentServerValue /></AccountProvider></PreferencesProvider>
      </PaperProvider>
    </SafeAreaProvider>,
  );
}

it('loads and updates a saved QR through the server endpoint', async () => {
  const adapter = setupAdapter();
  await openScreen();
  const input = await screen.findByDisplayValue(savedQr.accountNumber);
  await fireEvent.changeText(input, '123456780');
  await fireEvent.press(screen.getByText('Tạo lại'));
  await fireEvent.press(screen.getByText('Lưu mã QR'));
  expect(await screen.findByText('Đã lưu mã QR nhận tiền thành công.')).toBeTruthy();
  const qrRequests = adapter.mock.calls.map(([config]) => config)
    .filter(config => new URL(http.getUri(config)).pathname === ownerQrPath);
  expect(qrRequests.map(config => config.method)).toEqual(['get', 'put']);
  expect(qrRequests[1].headers.get('Authorization')).toBe('Bearer owner-token');
  expect(JSON.parse(qrRequests[1].data)).toMatchObject({
    id: savedQr.id, accountNumber: '123456780',
  });
  expect(screen.getByTestId('server-account-number')).toHaveTextContent('123456780');
});

it('creates a QR without an ID when the owner has no saved record', async () => {
  const adapter = setupAdapter({ existing: [] });
  await openScreen();
  await fireEvent.press(await screen.findByText('MB Bank'));
  await fireEvent.changeText(await screen.findByPlaceholderText('Nhập số tài khoản'), '123456789');
  await fireEvent.changeText(screen.getByPlaceholderText('Nhập tên chủ tài khoản'), 'Owner Example');
  await fireEvent.press(screen.getByText('Tạo lại'));
  await fireEvent.press(screen.getByText('Lưu mã QR'));
  expect(await screen.findByText('Đã lưu mã QR nhận tiền thành công.')).toBeTruthy();
  const put = adapter.mock.calls.map(([config]) => config).find(config => config.method === 'put');
  expect(JSON.parse(put?.data)).not.toHaveProperty('id');
});

it('reports a failed server save without displaying success or writing a local QR', async () => {
  setupAdapter({ failPut: true });
  await openScreen();
  await fireEvent.changeText(await screen.findByDisplayValue(savedQr.accountNumber), '987654321');
  await fireEvent.press(screen.getByText('Tạo lại'));
  await fireEvent.press(screen.getByText('Lưu mã QR'));
  expect(await screen.findByText('Không thể lưu mã QR nhận tiền lên máy chủ. Vui lòng thử lại.')).toBeTruthy();
  expect(screen.queryByText('Đã lưu mã QR nhận tiền thành công.')).toBeNull();
  expect(screen.getByDisplayValue('987654321')).toBeTruthy();
  expect(screen.getByTestId('server-account-number')).toHaveTextContent(savedQr.accountNumber);
  expect(SecureStore.setItemAsync).not.toHaveBeenCalledWith('shuttle.account.ownerQr', expect.anything());
});

it('requires a new QR after the account number changes', async () => {
  const adapter = setupAdapter();
  await openScreen();
  await fireEvent.changeText(await screen.findByDisplayValue(savedQr.accountNumber), '123456780');
  await fireEvent.press(screen.getByText('Lưu mã QR'));
  expect(await screen.findByText('Chưa có ảnh QR. Hãy bấm Tạo lại.')).toBeTruthy();
  expect(adapter.mock.calls.some(([config]) => config.method === 'put')).toBe(false);
});

it('uploads a library image and saves its server reference as the owner QR', async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [
    { uri: 'file:///qr.png', width: 100, height: 100, mimeType: 'image/png', fileSize: 100 },
  ] });
  const adapter = setupAdapter();
  await openScreen();
  await screen.findByDisplayValue(savedQr.accountNumber);
  await fireEvent.press(screen.getByText('Tải ảnh lên'));
  await fireEvent.press(await screen.findByText('Lưu mã QR'));
  expect(await screen.findByText('Đã lưu mã QR nhận tiền thành công.')).toBeTruthy();
  const requests = adapter.mock.calls.map(([config]) => config);
  expect(requests.find(config => config.method === 'post')?.data).toBeInstanceOf(FormData);
  expect(JSON.parse(requests.find(config => config.method === 'put')!.data).qrImageUrl)
    .toBe('/api/v1/media/11111111-1111-4111-8111-111111111111');
});

import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';
import { lightTheme } from '@/theme/theme';
import { translate as mockTranslate } from '../i18n';
import { pickAccountImage } from '../images';
import { PersonalInfoScreen } from './PersonalInfoScreen';

const mockSave = jest.fn();
jest.mock('../images', () => ({
  pickAccountImage: jest.fn(), accountImageSource: (uri: string) => ({ uri }),
}));
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: { userId: 'user-a', accessToken: 'token' } }),
}));
jest.mock('../AccountProvider', () => ({
  useAccount: () => ({
    profile: { fullName: 'Test User', phone: '0912345678', email: 'user@gmail.com',
      avatarUrl: null, dateOfBirth: '', area: '', gender: null },
    saveProfile: mockSave,
    t: (key: string) => mockTranslate('vi', key),
  }),
}));

beforeEach(() => { jest.clearAllMocks(); mockSave.mockResolvedValue(undefined); });

it('saves the uploaded avatar without submitting other profile fields', async () => {
  jest.mocked(pickAccountImage).mockResolvedValue('/api/v1/media/11111111-1111-4111-8111-111111111111');
  await render(<PaperProvider theme={lightTheme}><PersonalInfoScreen /></PaperProvider>);
  await fireEvent.press(screen.getByText('Đổi ảnh đại diện'));
  expect(pickAccountImage).toHaveBeenCalledWith('token', true);
  expect(mockSave).toHaveBeenCalledWith({
    avatarUrl: '/api/v1/media/11111111-1111-4111-8111-111111111111',
  });
  expect(await screen.findByText('Đã lưu ảnh đại diện.')).toBeTruthy();
});

it('reports upload failure without saving a profile', async () => {
  jest.mocked(pickAccountImage).mockRejectedValue(new Error('Không thể tải ảnh.'));
  await render(<PaperProvider theme={lightTheme}><PersonalInfoScreen /></PaperProvider>);
  await fireEvent.press(screen.getByText('Đổi ảnh đại diện'));
  expect(await screen.findByText('Không thể tải ảnh.')).toBeTruthy();
  expect(mockSave).not.toHaveBeenCalled();
});

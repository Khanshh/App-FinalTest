import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { PaperProvider } from 'react-native-paper';

import { uploadImage } from '@/lib/media';
import { PersonalInfoScreen } from './PersonalInfoScreen';

const mockSave = jest.fn();
jest.mock('../AccountProvider', () => ({
  useAccount: () => ({
    profile: { fullName: '', phone: '', dateOfBirth: '', area: '', email: 'long.address.for.testing.scroll@gmail.com', avatarUrl: null },
    saveProfile: mockSave, t: (key: string) => key,
  }),
}));
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: { userId: 'me', accessToken: 'token' } }),
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('@/lib/media', () => ({ preparePhoto: async (asset: unknown) => asset, uploadImage: jest.fn(), privateImage: () => undefined }));

it('saves only the uploaded avatar without requiring a phone number, and respects picker cancellation', async () => {
  const picker = jest.mocked(ImagePicker.launchImageLibraryAsync);
  picker.mockResolvedValueOnce({ canceled: true, assets: null });
  picker.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///avatar.png', width: 100, height: 100 }] });
  jest.mocked(uploadImage).mockResolvedValue('/api/v1/media/asset-id');
  await render(<PaperProvider><PersonalInfoScreen /></PaperProvider>);
  await fireEvent.press(screen.getByText('profile.changePhoto'));
  expect(mockSave).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('profile.changePhoto'));
  await waitFor(() => expect(mockSave).toHaveBeenCalledWith({ avatarUrl: '/api/v1/media/asset-id' }));
  expect(uploadImage).toHaveBeenCalledWith('token', 'file:///avatar.png', 'avatar');
});

it('shows the full email and lets a user jump to a birth year', async () => {
  await render(<PaperProvider><PersonalInfoScreen /></PaperProvider>);
  expect(screen.getAllByText('long.address.for.testing.scroll@gmail.com')).toHaveLength(2);
  await fireEvent.press(screen.getByText('profile.dob'));
  await fireEvent.press(await screen.findByLabelText('Chọn năm sinh'));
  await fireEvent.press(await screen.findByText('1996'));
  await fireEvent.press(await screen.findByText('15'));
  expect(await screen.findByText(/^15\/\d{2}\/1996$/)).toBeTruthy();
});

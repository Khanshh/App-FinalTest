import * as ImagePicker from 'expo-image-picker';
import { http } from '@/lib/http';
import { accountImageSource, pickAccountImage } from './images';

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));

afterEach(() => jest.restoreAllMocks());

it('does not upload when the user cancels selection', async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null });
  const post = jest.spyOn(http, 'post');
  expect(await pickAccountImage('token')).toBeNull();
  expect(post).not.toHaveBeenCalled();
});

it('rejects oversized images before uploading', async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [
    { uri: 'file:///large.png', width: 100, height: 100, fileSize: 6 * 1024 ** 2 },
  ] });
  const post = jest.spyOn(http, 'post');
  await expect(pickAccountImage('token')).rejects.toThrow('5 MiB');
  expect(post).not.toHaveBeenCalled();
});

it('only sends bearer credentials to canonical local media paths', () => {
  expect(accountImageSource('/api/v1/media/11111111-1111-4111-8111-111111111111', 'token'))
    .toMatchObject({ headers: { Authorization: 'Bearer token' } });
  expect(accountImageSource('https://img.vietqr.io/image/test.png', 'token'))
    .toEqual({ uri: 'https://img.vietqr.io/image/test.png' });
});

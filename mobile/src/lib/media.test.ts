import { env } from '@/config/env';
import { http } from './http';
import { courtImage, privateImage, uploadImage, uploadMedia, uploadSelection } from './media';

const id = '6cb573e7-f4a8-4361-a9fd-2f9933bbb475';
const path = '/api/v1/media/' + id;

afterEach(() => { jest.restoreAllMocks(); });

it('sends credentials only to the configured API for private media', () => {
  expect(privateImage(path, 'test')).toEqual({
    uri: env.apiUrl + '/media/' + id, headers: { Authorization: 'Bearer test' },
  });
  expect(privateImage(path)).toBeUndefined();
  for (const unsafe of ['file:///photo.jpg', 'https://other.invalid' + path, '//' + id, path + '/../x']) {
    expect(privateImage(unsafe, 'test')).toBeUndefined();
    expect(courtImage(unsafe)).toBeUndefined();
  }
  const court = '/venues/courts/' + id + '/images/' + id;
  expect(courtImage('/api/v1' + court)).toEqual({ uri: env.apiUrl + court });
});

it('uploads device photos and keeps already uploaded images in order', async () => {
  const post = jest.spyOn(http, 'post').mockResolvedValue({ data: { url: path } });
  const existing = path.replace('6cb5', '1234');
  expect(await uploadSelection('test', [existing, 'content://photos/1'], 'court')).toEqual([existing, path]);
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith('/media', expect.any(FormData), expect.objectContaining({
    params: { purpose: 'court' }, headers: expect.objectContaining({ Authorization: 'Bearer test' }),
  }));
});

it('does not save a local path when the media response is invalid', async () => {
  jest.spyOn(http, 'post').mockResolvedValue({ data: { url: 'file:///cache.jpg' } });
  await expect(uploadImage('test', 'file:///avatar.png', 'avatar')).rejects.toThrow('ảnh hợp lệ');
});

it('submits chat photos as multipart without an avatar purpose, and validates the returned id', async () => {
  const post = jest.spyOn(http, 'post').mockResolvedValue({ data: { id, url: path } });
  const image = { uri: 'file:///photo.jpg', name: 'photo.jpg', type: 'image/jpeg' };
  await expect(uploadMedia('test', image)).resolves.toEqual({ id, url: path });
  expect(post).toHaveBeenCalledWith('/media', expect.any(FormData), expect.objectContaining({
    params: undefined,
    headers: { Authorization: 'Bearer test', 'Content-Type': 'multipart/form-data' },
  }));
  post.mockResolvedValueOnce({ data: { id: 'other', url: path } });
  await expect(uploadMedia('test', image)).rejects.toThrow('ảnh hợp lệ');
});

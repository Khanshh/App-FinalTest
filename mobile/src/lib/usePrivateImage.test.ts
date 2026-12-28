import { renderHook, waitFor } from '@testing-library/react-native';

import { env } from '@/config/env';
import { http } from './http';
import { usePrivateImage } from './usePrivateImage';

jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  return Object.create(actual, { Platform: { value: { ...actual.Platform, OS: 'android' } } });
});

const originalReader = globalThis.FileReader;
afterEach(() => {
  jest.restoreAllMocks();
  globalThis.FileReader = originalReader;
});

it('downloads Android avatars with authorization and drops the old image on an account switch', async () => {
  const id = '86401d95-72e8-46f1-845b-73b122441fa6';
  const path = '/conversations/' + id + '/avatars/' + id;
  const get = jest.spyOn(http, 'get')
    .mockResolvedValueOnce({ data: new Blob() })
    .mockRejectedValueOnce(new Error('Not a participant'));
  const uri = 'data:image/png;base64,AQID';
  globalThis.FileReader = jest.fn(() => ({
    result: uri,
    onload: jest.fn(),
    readAsDataURL() { this.onload(); },
  })) as unknown as typeof FileReader;
  const view = await renderHook((token: string) => usePrivateImage('/api/v1' + path, token),
    { initialProps: 'first' });
  await waitFor(() => expect(view.result.current).toEqual({ uri }));
  expect(get).toHaveBeenCalledWith(env.apiUrl + path, expect.objectContaining({
    headers: { Authorization: 'Bearer first' }, responseType: 'blob',
  }));
  await view.rerender('second');
  expect(get.mock.calls[0][1]?.signal?.aborted).toBe(true);
  expect(view.result.current).toBeUndefined();
  expect(get).toHaveBeenCalledTimes(2);
});

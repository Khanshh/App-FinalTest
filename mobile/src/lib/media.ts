import { env } from '@/config/env';
import { http } from './http';

type Purpose = 'avatar' | 'court' | 'application';
const id = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const privatePath = new RegExp('^/api/v1/media/' + id + '$');
const publicPath = new RegExp('^/api/v1/venues/courts/' + id + '/images/' + id + '$');

export function isUploadedImage(path: string) {
  return privatePath.test(path);
}

export function privateImage(path?: string | null, token?: string) {
  if (!path || !token || !privatePath.test(path)) return undefined;
  return { uri: env.apiUrl + path.slice('/api/v1'.length), headers: { Authorization: 'Bearer ' + token } };
}

export function courtImage(path?: string | null) {
  if (!path || !publicPath.test(path)) return undefined;
  return { uri: env.apiUrl + path.slice('/api/v1'.length) };
}

export async function uploadImage(token: string, uri: string, purpose: Purpose) {
  if (!/^(file|content|ph):\/\//.test(uri)) throw new Error('Hãy chọn lại ảnh trên thiết bị.');
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase();
  const type = ext === 'png' || ext === 'webp' ? 'image/' + ext : 'image/jpeg';
  const data = new FormData();
  data.append('file', { uri, type, name: purpose + '.' + type.split('/')[1] } as unknown as Blob);
  const response = await http.post<{ url: string }>('/media', data, {
    params: { purpose },
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  if (!isUploadedImage(response.data.url)) throw new Error('Máy chủ không trả về ảnh hợp lệ.');
  return response.data.url;
}

// Send one image at a time so a selection of full-resolution photos stays within mobile memory.
export async function uploadSelection(token: string, uris: string[], purpose: 'court' | 'application') {
  const urls: string[] = [];
  for (const uri of uris) {
    urls.push(isUploadedImage(uri) ? uri : await uploadImage(token, uri, purpose));
  }
  return urls;
}

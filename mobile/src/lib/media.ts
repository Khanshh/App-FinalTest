import { env } from '@/config/env';
import { http } from './http';

type Purpose = 'avatar' | 'court' | 'application';
const id = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const privatePath = new RegExp('^/api/v1/media/' + id + '$');
const chatAvatarPath = new RegExp('^/api/v1/conversations/' + id + '/avatars/' + id + '$');
const publicPath = new RegExp('^/api/v1/venues/courts/' + id + '/images/' + id + '$');

export function isUploadedImage(path: string) {
  return privatePath.test(path);
}

export function privateImage(path?: string | null, token?: string) {
  if (!path || !token || !(privatePath.test(path) || chatAvatarPath.test(path))) return undefined;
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
  return (await uploadMedia(token, { uri, type, name: purpose + '.' + type.split('/')[1] }, purpose)).url;
}

// Send one image at a time so a selection of full-resolution photos stays within mobile memory.
export async function uploadSelection(token: string, uris: string[], purpose: 'court' | 'application') {
  const urls: string[] = [];
  for (const uri of uris) {
    urls.push(isUploadedImage(uri) ? uri : await uploadImage(token, uri, purpose));
  }
  return urls;
}

export interface MediaUpload {
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
}

// The picker can return HEIC or a full-resolution photo even when quality is set.
export async function preparePhoto(asset: { uri: string; width: number; height: number }, limit = 1920) {
  if (!/^(file|content|ph):\/\//.test(asset.uri)) throw new Error('Hãy chọn lại ảnh trên thiết bị.');
  try {
    // Load only when picking a photo, including on builds that predate the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ImageManipulator, SaveFormat }: typeof import('expo-image-manipulator') = require('expo-image-manipulator');
    const context = ImageManipulator.manipulate(asset.uri);
    if (Math.max(asset.width, asset.height) > limit) {
      context.resize(asset.width >= asset.height ? { width: limit } : { height: limit });
    }
    const photo = await context.renderAsync();
    const result = await photo.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
    return { uri: result.uri, type: 'image/jpeg', name: 'photo.jpg' };
  } catch {
    throw new Error('Không thể xử lý ảnh. Vui lòng chọn ảnh khác.');
  }
}

export async function uploadMedia(token: string, file: File | { uri: string; name: string; type: string }, purpose?: Purpose) {
  const data = new FormData();
  data.append('file', file as Blob);
  const response = await http.post<MediaUpload>('/media', data, {
    params: purpose ? { purpose } : undefined,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  });
  const media = response.data;
  if (!isUploadedImage(media?.url) || (!purpose && media.url !== '/api/v1/media/' + media.id)) {
    throw new Error('Máy chủ không trả về ảnh hợp lệ.');
  }
  return media;
}

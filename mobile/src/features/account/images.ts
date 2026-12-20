import * as ImagePicker from 'expo-image-picker';
import type { ImageSourcePropType } from 'react-native';

import { env } from '@/config/env';
import { http } from '@/lib/http';

// Only attach credentials to our own media endpoint, never external image URLs.
export function accountImageSource(url: string, token?: string): ImageSourcePropType {
  if (/^\/api\/v1\/media\/[0-9a-f-]{36}$/.test(url)) {
    return {
      uri: env.apiUrl.replace(/\/api\/v1\/?$/, '') + url,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    };
  }
  return { uri: url };
}

export async function pickAccountImage(token: string, avatar = false): Promise<string | null> {
  if (!token) throw new Error('Vui lòng đăng nhập để tải ảnh.');
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: avatar,
    ...(avatar ? { aspect: [1, 1] as [number, number] } : {}),
    quality: 1,
  });
  if (result.canceled || !result.assets.length) return null;
  const asset = result.assets[0];
  if (asset.fileSize && asset.fileSize > 5 * 1024 ** 2) {
    throw new Error('Ảnh tối đa 5 MiB. Vui lòng chọn ảnh nhỏ hơn.');
  }
  const type = asset.mimeType || 'image/jpeg';
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) {
    throw new Error('Vui lòng chọn ảnh JPEG, PNG hoặc WebP.');
  }
  const data = new FormData();
  data.append('file', asset.file ?? {
    uri: asset.uri, name: asset.fileName || `image.${type.split('/')[1]}`, type,
  } as unknown as Blob);
  const response = await http.post<{ url: string }>('/media', data, {
    headers: { Authorization: `Bearer ${token}` }, timeout: 120000,
  });
  return response.data.url;
}

import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

export interface PickedAttachment {
  uri: string;
  name: string;
  kind: 'image' | 'pdf' | 'file';
}

function fileNameFromUri(uri: string, fallback: string): string {
  const clean = uri.split('?')[0];
  const last = clean.split('/').pop();
  return last && last.trim() ? decodeURIComponent(last) : fallback;
}

export function isImageAttachment(uriOrName: string): boolean {
  const lower = uriOrName.toLowerCase();
  if (lower.endsWith('.pdf') || lower.endsWith('.doc') || lower.endsWith('.docx')) {
    return false;
  }
  return (
    lower.startsWith('file://') ||
    lower.startsWith('content://') ||
    lower.startsWith('ph://') ||
    /\.(jpg|jpeg|png|webp|heic|gif)(\?|$)/i.test(lower)
  );
}

export function displayNameOfAttachment(uri: string): string {
  return fileNameFromUri(uri, 'Tệp đính kèm');
}

export async function pickImagesFromLibrary(maxCount = 5): Promise<{
  items: PickedAttachment[];
  denied?: boolean;
}> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    return { items: [], denied: true };
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: maxCount > 1,
    selectionLimit: maxCount,
    quality: 0.8,
  });

  if (result.canceled || !result.assets) {
    return { items: [] };
  }

  return {
    items: result.assets.map((asset, idx) => ({
      uri: asset.uri,
      name: asset.fileName || fileNameFromUri(asset.uri, `anh-${idx + 1}.jpg`),
      kind: 'image',
    })),
  };
}

export async function takePhotoWithCamera(): Promise<{
  item: PickedAttachment | null;
  denied?: boolean;
}> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    return { item: null, denied: true };
  }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.8,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { item: null };
  }

  const asset = result.assets[0];
  return {
    item: {
      uri: asset.uri,
      name: asset.fileName || fileNameFromUri(asset.uri, `camera-${Date.now()}.jpg`),
      kind: 'image',
    },
  };
}

export async function pickDocumentsFromDevice(): Promise<PickedAttachment[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: [
      'application/pdf',
      'image/*',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    multiple: true,
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets) {
    return [];
  }

  return result.assets.map((asset, idx) => {
    const name = asset.name || fileNameFromUri(asset.uri, `tai-lieu-${idx + 1}`);
    const mime = (asset.mimeType || '').toLowerCase();
    const isPdf = mime.includes('pdf') || name.toLowerCase().endsWith('.pdf');
    const isImg = mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|heic)$/i.test(name);
    return {
      uri: asset.uri,
      name,
      kind: isPdf ? 'pdf' : isImg ? 'image' : 'file',
    };
  });
}

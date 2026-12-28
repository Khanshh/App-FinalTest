import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import { http } from './http';
import { privateImage } from './media';

function readImage(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// Android's native image loader can drop Authorization in Expo Go. Download
// through the authenticated HTTP client and keep the bytes in memory only.
export function usePrivateImage(path?: string | null, token?: string) {
  const source = useMemo(() => privateImage(path, token), [path, token]);
  const [loaded, setLoaded] = useState<{ request: typeof source; uri: string }>();

  useEffect(() => {
    if (Platform.OS !== 'android' || !source) return;
    const controller = new AbortController();
    const { signal } = controller;
    http.get<Blob>(source.uri, { headers: source.headers, responseType: 'blob', signal })
      .then(({ data }) => readImage(data))
      .then(uri => {
        if (!signal.aborted) setLoaded({ request: source, uri });
      })
      .catch(() => {
        if (!signal.aborted) setLoaded(undefined);
      });
    return () => controller.abort();
  }, [source]);

  if (Platform.OS !== 'android') return source;
  return loaded && loaded.request === source ? { uri: loaded.uri } : undefined;
}

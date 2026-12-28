import { useState } from 'react';
import { Image } from 'react-native';
import { Avatar } from 'react-native-paper';

import { usePrivateImage } from '@/lib/usePrivateImage';
import { useDesignColors } from '@/theme/theme';

type Props = { url?: string | null; token?: string; name?: string; size?: number };

export function ProfileAvatar({ url, token, name, size = 56 }: Props) {
  const colors = useDesignColors();
  const source = usePrivateImage(url, token);
  const [failed, setFailed] = useState<{ url?: string | null; token?: string }>();
  if (source && (!failed || failed.url !== url || failed.token !== token)) {
    return <Image key={url} source={source} accessibilityLabel="Ảnh đại diện"
      onError={() => setFailed({ url, token })} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  }
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  const initials = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0]?.slice(0, 2);
  const shared = { size, color: colors.accent, style: { backgroundColor: colors.accentSoft } };
  return initials ? <Avatar.Text {...shared} label={initials.toUpperCase()} labelStyle={{ fontSize: size * 0.36 }} />
    : <Avatar.Icon {...shared} icon="account-outline" />;
}

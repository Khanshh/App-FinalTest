import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useSession } from '@/features/auth/SessionProvider';
import { CourtIcon } from '@/components/CourtIcon';
import { StyleSheet, Text as NativeText, type TextProps } from 'react-native';

import { fontFamily } from '@/theme/theme';

export function Text({ style, ...props }: TextProps) {
  const flat = StyleSheet.flatten(style);
  const weight = flat?.fontWeight;
  const family = weight === '600' ? fontFamily.semibold : weight === '500' ? fontFamily.medium : fontFamily.regular;
  return <NativeText {...props} style={[style, { fontFamily: flat?.fontFamily ?? family, fontWeight: 'normal', includeFontPadding: false }]} />;
}

export type IconName = 'house' | 'search' | 'calendar-check' | 'message-circle' | 'user-round' | 'clock-alert'
  | 'send' | 'arrow-left' | 'plus' | 'square-pen' | 'x';

export function Icon({ source, size, color }: { source: IconName; size: number; color: string }) {
  return <CourtIcon name={source} size={size} color={color} />;
}

export function ConversationAvatar({ name, url, size = 50 }: {
  name: string; url?: string | null; size?: number;
}) {
  const { session } = useSession();
  const initials = name.split(/[\s·]+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('');
  return <ProfileAvatar name={initials} url={url} token={session?.accessToken} size={size} />;
}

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

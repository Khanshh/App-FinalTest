import { StyleSheet, Text as NativeText, type TextProps } from 'react-native';

import { fontFamily } from '@/theme/theme';

export function Text({ style, ...props }: TextProps) {
  const flat = StyleSheet.flatten(style);
  const weight = flat?.fontWeight;
  const family = weight === '600' ? fontFamily.semibold : weight === '500' ? fontFamily.medium : fontFamily.regular;
  return <NativeText {...props} style={[style, { fontFamily: flat?.fontFamily ?? family, fontWeight: 'normal', includeFontPadding: false }]} />;
}

const glyphs = {
  'house': '\ue0f8',
  'search': '\ue154',
  'calendar-check': '\ue2b6',
  'message-circle': '\ue119',
  'user-round': '\ue46c',
  'clock-alert': '\ue62e',
  'send': '\ue155',
  'arrow-left': '\ue04c',
  'plus': '\ue140',
  'square-pen': '\ue175',
  'x': '\ue1b1',
} as const;

export type IconName = keyof typeof glyphs;

export function Icon({ source, size, color }: { source: IconName; size: number; color: string }) {
  return (
    <NativeText accessible={false} allowFontScaling={false}
      style={{ fontFamily: 'LucideMessages', color, fontSize: size, includeFontPadding: false }}>
      {glyphs[source]}
    </NativeText>
  );
}

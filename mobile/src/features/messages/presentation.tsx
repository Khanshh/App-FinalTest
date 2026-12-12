import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useWindowDimensions, Text as NativeText, type TextProps } from 'react-native';

export const colors = {
  ink: '#0E1613', accent: '#0E7A5A', accentSoft: '#E9F5F0', muted: '#6D7A75',
  faint: '#9DA9A4', surface: '#F5F7F6', background: '#FFFFFF', line: '#E7EBE9',
};

export function Text({ style, ...props }: TextProps) {
  const weight = StyleSheet.flatten(style)?.fontWeight;
  const family = weight === '600' ? 'BeVietnamSemiBold' : weight === '500' ? 'BeVietnamMedium' : 'BeVietnamRegular';
  return <NativeText {...props} style={[style, { fontFamily: family, fontWeight: 'normal', includeFontPadding: false }]} />;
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

export function useMessageLayout() {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = window.width - insets.left - insets.right;
  const gutter = Math.max(width < 360 ? 12 : 20, (width - 760) / 2);
  return { width, gutter };
}

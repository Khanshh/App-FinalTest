import { useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function usePageLayout({ inset = 20, spacing = 16 } = {}) {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const safeWidth = width - insets.left - insets.right;
  const pageWidth = Math.min(520, safeWidth);
  // Reserve extra space on wide devices without shrinking interactive targets.
  const gutter = Math.max(8, inset + (pageWidth < 360 ? -4 : pageWidth >= 430 ? 4 : 0));
  const gap = Math.max(8, Math.round(spacing / 4) * 4);
  const contentWidth = pageWidth - 2 * gutter;
  const effectiveContentWidth = contentWidth / fontScale;
  const column: ViewStyle = {
    width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: gutter,
  };
  return { column, gap, gutter, contentWidth, effectiveContentWidth, compact: effectiveContentWidth < 320,
    horizontalInset: gutter + (safeWidth - pageWidth) / 2,
    height: height - insets.top - insets.bottom };
}

import { useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function usePageLayout({ inset = 20, spacing = 13 } = {}) {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const safeWidth = width - insets.left - insets.right;
  const pageWidth = Math.min(520, safeWidth);
  // Scale only the surrounding whitespace against the 390 dp Pen frame.
  const gutter = Math.min(inset + 8, Math.max(12, Math.round(pageWidth * inset / 390)));
  const gap = Math.min(spacing + 4, Math.max(8, Math.round(pageWidth * spacing / 390)));
  const contentWidth = pageWidth - 2 * gutter;
  const effectiveContentWidth = contentWidth / fontScale;
  const column: ViewStyle = {
    width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: gutter,
  };
  return { column, gap, gutter, contentWidth, effectiveContentWidth, compact: effectiveContentWidth < 320,
    horizontalInset: gutter + (safeWidth - pageWidth) / 2,
    height: height - insets.top - insets.bottom };
}

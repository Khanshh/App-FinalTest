import { useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function usePageLayout() {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pageWidth = Math.min(520, width - insets.left - insets.right);
  // The reference layout has 24 dp side margins and 13 dp gaps at 390 dp.
  const gutter = Math.min(32, Math.max(16, Math.round(pageWidth * 24 / 390)));
  const gap = Math.min(18, Math.max(10, Math.round(pageWidth * 13 / 390)));
  const contentWidth = pageWidth - 2 * gutter;
  const column: ViewStyle = {
    width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: gutter,
  };
  return { column, gap, gutter, pageWidth, contentWidth, compact: contentWidth / fontScale < 320,
    height: height - insets.top - insets.bottom };
}

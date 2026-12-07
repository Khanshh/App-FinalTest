import { useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function usePageLayout() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pageWidth = Math.min(520, width - insets.left - insets.right);
  const gutter = Math.max(12, Math.round(pageWidth * 0.05));
  const gap = Math.max(10, Math.round(pageWidth * 0.035));
  const column: ViewStyle = {
    width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: gutter,
  };
  return { column, gap, gutter, pageWidth, height: height - insets.top - insets.bottom };
}

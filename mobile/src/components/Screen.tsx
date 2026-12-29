import type { PropsWithChildren, ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Platform, StyleSheet, type ScrollViewProps } from 'react-native';
import { useTheme } from 'react-native-paper';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { usePageLayout } from '@/theme/usePageLayout';

interface ScreenProps {
  footer?: ReactNode;
  onScroll?: ScrollViewProps['onScroll'];
  renderScrollView?: (props: ScrollViewProps) => ReactNode;
  safeTop?: boolean;
  spacing?: number;
}

export function Screen({
  children, footer, onScroll, renderScrollView, safeTop = false, spacing,
}: PropsWithChildren<ScreenProps>) {
  const { column, gap } = usePageLayout({ spacing });
  const paperTheme = useTheme();
  const edges: Edge[] = safeTop ? ['top', 'left', 'right', 'bottom'] : ['left', 'right', 'bottom'];
  const scrollProps: ScrollViewProps = {
    onScroll,
    scrollEventThrottle: onScroll ? 16 : undefined,
    style: styles.container,
    showsVerticalScrollIndicator: false,
    keyboardShouldPersistTaps: 'handled',
    contentContainerStyle: [column, { paddingTop: safeTop ? 8 : 16, paddingBottom: 28, gap }],
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: paperTheme.colors.background }]}
      edges={edges}
    >
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {renderScrollView
          ? renderScrollView(scrollProps)
          : <Animated.ScrollView {...scrollProps}>{children}</Animated.ScrollView>}
        {footer}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});

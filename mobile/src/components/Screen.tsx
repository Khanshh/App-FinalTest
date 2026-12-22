import type { PropsWithChildren, ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Platform, StyleSheet, type ScrollViewProps } from 'react-native';
import { useTheme } from 'react-native-paper';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { usePageLayout } from '@/theme/usePageLayout';

interface ScreenProps {
  footer?: ReactNode;
  onScroll?: ScrollViewProps['onScroll'];
  safeTop?: boolean;
  spacing?: number;
}

export function Screen({ children, footer, onScroll, safeTop = false, spacing }: PropsWithChildren<ScreenProps>) {
  const { column, gap } = usePageLayout({ spacing });
  const paperTheme = useTheme();
  const edges: Edge[] = safeTop ? ['top', 'left', 'right', 'bottom'] : ['left', 'right', 'bottom'];

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: paperTheme.colors.background }]}
      edges={edges}
    >
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.ScrollView
          onScroll={onScroll}
          scrollEventThrottle={onScroll ? 16 : undefined}
          style={styles.container}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[column, { paddingTop: safeTop ? 8 : 16, paddingBottom: 28, gap }]}
        >
          {children}
        </Animated.ScrollView>
        {footer}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});

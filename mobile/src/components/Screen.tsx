import type { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useTheme } from 'react-native-paper';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { usePageLayout } from '@/theme/usePageLayout';

interface ScreenProps {
  footer?: ReactNode;
  safeTop?: boolean;
}

export function Screen({ children, footer, safeTop = false }: PropsWithChildren<ScreenProps>) {
  const { column, gutter, gap } = usePageLayout();
  const paperTheme = useTheme();
  const edges: Edge[] = safeTop ? ['top', 'left', 'right', 'bottom'] : ['left', 'right', 'bottom'];

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: paperTheme.colors.background }]}
      edges={edges}
    >
      <ScrollView
        style={styles.scroll}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[column, { paddingVertical: gutter, gap }]}
      >
        {children}
      </ScrollView>
      {footer}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
});

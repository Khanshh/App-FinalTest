import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { spacing } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';

export function Screen({ children }: PropsWithChildren) {
  const { column, gutter } = usePageLayout();
  const paperTheme = useTheme();
  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: paperTheme.colors.background }]}
      edges={['left', 'right', 'bottom']}
    >
      <ScrollView contentContainerStyle={[column, { paddingVertical: gutter, gap: spacing.md }]}>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});

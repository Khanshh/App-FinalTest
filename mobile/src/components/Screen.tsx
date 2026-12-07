import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePageLayout } from '@/theme/usePageLayout';
import { spacing, theme } from '@/theme/theme';

export function Screen({ children }: PropsWithChildren) {
  const { column, gutter } = usePageLayout();
  return (
    <SafeAreaView style={styles.container} edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={[column, { paddingVertical: gutter, gap: spacing.lg }]}>{children}</ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
});

import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { spacing } from '@/theme/theme';

export function Screen({ children }: PropsWithChildren) {
  const paperTheme = useTheme();
  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: paperTheme.colors.background }]}
      edges={['left', 'right', 'bottom']}
    >
      <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md, width: '100%', maxWidth: 640, alignSelf: 'center' },
});

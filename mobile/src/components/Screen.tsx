import type { PropsWithChildren, ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { useTheme } from 'react-native-paper';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { usePageLayout } from '@/theme/usePageLayout';

interface ScreenProps {
  footer?: ReactNode;
  safeTop?: boolean;
  spacing?: number;
}

export function Screen({ children, footer, safeTop = false, spacing }: PropsWithChildren<ScreenProps>) {
  const { column, gap } = usePageLayout({ spacing });
  const paperTheme = useTheme();
  const edges: Edge[] = safeTop ? ['top', 'left', 'right', 'bottom'] : ['left', 'right', 'bottom'];

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: paperTheme.colors.background }]}
      edges={edges}
    >
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.container}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[column, { paddingTop: safeTop ? 2 : 10, paddingBottom: 20, gap }]}
        >
          {children}
        </ScrollView>
        {footer}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});

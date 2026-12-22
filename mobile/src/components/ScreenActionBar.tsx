import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { MotionButton as Button } from '@/components/Motion';

import { radius, spacing, touchTarget, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';

type Props = {
  summary: ReactNode;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
};

// Render inside Screen's footer so it shares the screen column and bottom safe area.
export function ScreenActionBar({ summary, label, onPress, disabled, loading }: Props) {
  const { column, compact } = usePageLayout();
  const colors = useDesignColors();
  return (
    <View style={[styles.border, { borderTopColor: colors.line, backgroundColor: colors.background }]}>
      <View style={[column, styles.row, compact && styles.stacked]}>
        <View style={compact ? styles.stackedSummary : styles.summary}>{summary}</View>
        <Button
          mode="contained"
          style={styles.button}
          contentStyle={styles.buttonContent}
          disabled={disabled}
          loading={loading}
          onPress={onPress}
        >
          {label}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  border: { borderTopWidth: StyleSheet.hairlineWidth },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 12,
  },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  summary: { flex: 1, minWidth: 0, gap: spacing.xs },
  stackedSummary: { alignSelf: 'stretch', gap: spacing.xs },
  button: { borderRadius: radius.control },
  buttonContent: { minHeight: touchTarget + 4, paddingHorizontal: spacing.sm },
});

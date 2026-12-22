import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Icon, Text } from 'react-native-paper';

import { spacing, useDesignColors } from '@/theme/theme';

type Props =
  | { kind: 'loading'; message?: string }
  | { kind: 'empty'; message: string; icon?: string }
  | { kind: 'error'; message: string; onRetry?: () => void };

export function FeedbackState(props: Props) {
  const colors = useDesignColors();
  return (
    <View style={styles.container} accessibilityLiveRegion="polite">
      {props.kind === 'loading' && <ActivityIndicator accessibilityLabel="Đang tải" />}
      {props.kind !== 'loading' && (
        <Icon source={props.kind === 'error' ? 'alert-circle-outline' : props.icon ?? 'calendar-blank-outline'}
          size={36} color={props.kind === 'error' ? colors.muted : colors.accent} />
      )}
      <Text variant="bodyLarge" style={styles.message}>{props.message ?? 'Đang tải dữ liệu…'}</Text>
      {props.kind === 'error' && props.onRetry && (
        <Button mode="outlined" contentStyle={{ minHeight: 48 }} onPress={props.onRetry}>Thử lại</Button>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  message: { textAlign: 'center' },
  container: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xl },
});

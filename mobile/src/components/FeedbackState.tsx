import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Icon, Text } from 'react-native-paper';

import { radius, spacing, useDesignColors } from '@/theme/theme';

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
        <View style={[styles.symbol, { backgroundColor: props.kind === 'error' ? colors.raised : colors.accentSoft }]}>
          <Icon source={props.kind === 'error' ? 'alert-circle-outline' : props.icon ?? 'calendar-blank-outline'}
            size={30} color={props.kind === 'error' ? colors.danger : colors.accent} />
        </View>
      )}
      <Text variant="bodyLarge" style={[styles.message, { color: colors.ink }]}>{props.message ?? 'Đang tải dữ liệu…'}</Text>
      {props.kind === 'error' && props.onRetry && (
        <Button mode="outlined" style={{ borderRadius: radius.control }} contentStyle={{ minHeight: 48 }} onPress={props.onRetry}>Thử lại</Button>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  symbol: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  message: { textAlign: 'center', maxWidth: 340, lineHeight: 24 },
  container: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xl },
});

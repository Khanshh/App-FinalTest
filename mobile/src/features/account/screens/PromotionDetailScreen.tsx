import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Chip, Divider, Icon, Text, useTheme } from 'react-native-paper';

import { FeedbackState } from '@/components/FeedbackState';
import { useCustomerPromotions } from '../useCustomerPromotions';
import { Screen } from '@/components/Screen';
import { spacing } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import type { CustomerPromotion } from '../types';

function formatDiscountLabel(promo: CustomerPromotion): string {
  if (promo.discountType === 'PERCENT') return `GIẢM ${promo.discountValue}%`;
  const num = Number(promo.discountValue);
  if (Number.isFinite(num)) return `GIẢM ${num.toLocaleString('vi-VN')}đ`;
  return `GIẢM ${promo.discountValue}đ`;
}

function formatVnd(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return `${raw}đ`;
  return `${num.toLocaleString('vi-VN')}đ`;
}

function statusLabel(status: CustomerPromotion['status']): string {
  if (status === 'ACTIVE') return 'Đang diễn ra';
  if (status === 'UPCOMING') return 'Sắp diễn ra';
  if (status === 'ENDED') return 'Đã kết thúc';
  return 'Nháp';
}

export function PromotionDetailScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useAccount();
  const query = useCustomerPromotions();

  if (!query.isEnabled) return <Screen><FeedbackState kind="empty" message="Đăng nhập để xem ưu đãi." /></Screen>;
  if (query.isPending) return <Screen><FeedbackState kind="loading" /></Screen>;
  if (query.isError) {
    return <Screen><FeedbackState kind="error" message="Không tải được ưu đãi." onRetry={() => void query.refetch()} /></Screen>;
  }

  const promo = query.data.find((item) => item.id === id);

  if (!promo) {
    return (
      <Screen>
        <Card
          mode="outlined"
          style={[
            styles.card,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant },
          ]}
        >
          <Card.Content style={styles.emptyBox}>
            <Text variant="titleMedium" style={styles.bold}>
              Không tìm thấy ưu đãi
            </Text>
            <Button mode="contained" onPress={() => router.back()}>
              {t('common.back')}
            </Button>
          </Card.Content>
        </Card>
      </Screen>
    );
  }


  return (
    <Screen>
      <Card
        mode="contained"
        style={[styles.heroCard, { backgroundColor: theme.colors.primaryContainer }]}
      >
        <Card.Content style={styles.heroContent}>
          <View style={styles.heroTop}>
            <Icon source="ticket-percent-outline" size={26} color={theme.colors.onPrimaryContainer} />
            <Chip compact>{statusLabel(promo.status)}</Chip>
          </View>
          <Text
            variant="headlineSmall"
            style={[styles.bold, { color: theme.colors.onPrimaryContainer }]}
          >
            {formatDiscountLabel(promo)}
          </Text>
          <Text variant="titleMedium" style={[styles.bold, { color: theme.colors.onPrimaryContainer }]}>
            {promo.title}
          </Text>
          {promo.description ? (
            <Text variant="bodyMedium" style={{ color: theme.colors.onPrimaryContainer }}>
              {promo.description}
            </Text>
          ) : null}
        </Card.Content>
      </Card>

      <Card
        mode="outlined"
        style={[
          styles.card,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant },
        ]}
      >
        <View style={styles.infoRow}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Cơ sở áp dụng
          </Text>
          <Text variant="bodyMedium" style={styles.bold}>
            {promo.venueName}
          </Text>
        </View>
        <Divider />
        <View style={styles.infoRow}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Sân áp dụng
          </Text>
          <Text variant="bodyMedium" style={styles.bold}>
            {promo.courtScope}
          </Text>
        </View>
        <Divider />
        <View style={styles.infoRow}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Khung giờ áp dụng
          </Text>
          <Text variant="bodyMedium" style={styles.bold}>
            {promo.timeWindow}
          </Text>
        </View>
        <Divider />
        <View style={styles.infoRow}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Đơn tối thiểu
          </Text>
          <Text variant="bodyMedium" style={styles.bold}>
            {formatVnd(promo.minOrderVnd)}
          </Text>
        </View>
        <Divider />
        <View style={styles.infoRow}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Thời gian áp dụng
          </Text>
          <Text variant="bodyMedium" style={styles.bold}>
            {promo.startDate} → {promo.endDate}
          </Text>
        </View>
        <Divider />
        <View style={styles.infoRow}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Giới hạn mỗi khách
          </Text>
          <Text variant="bodyMedium" style={styles.bold}>
            {promo.perCustomerLimit} lượt
          </Text>
        </View>
        <Divider />
        <View style={styles.infoRow}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Lượt còn lại
          </Text>
          <Text variant="bodyMedium" style={[styles.bold, { color: theme.colors.primary }]}>
            {promo.remaining} lượt
          </Text>
        </View>
      </Card>

      <Button mode="contained" onPress={() => router.back()} style={styles.closeBtn}>
        {t('common.close')}
      </Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroCard: { borderRadius: 18 },
  heroContent: { gap: spacing.xs },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  card: { borderRadius: 16, overflow: 'hidden' },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    gap: spacing.md,
  },
  emptyBox: { alignItems: 'center', paddingVertical: spacing.lg, gap: spacing.md },
  bold: { fontWeight: '700' },
  closeBtn: { borderRadius: 12, paddingVertical: 4 },
});

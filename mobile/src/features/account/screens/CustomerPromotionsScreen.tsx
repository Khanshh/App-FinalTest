import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, Chip, Icon, SegmentedButtons, Text, useTheme } from 'react-native-paper';

import { FeedbackState } from '@/components/FeedbackState';
import { useCustomerPromotions } from '../useCustomerPromotions';
import { Screen } from '@/components/Screen';
import { spacing } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import type { CustomerPromotion, PromotionStatus } from '../types';

function formatShortDiscount(promo: CustomerPromotion): string {
  if (promo.discountType === 'PERCENT') return `-${promo.discountValue}%`;
  const num = Number(promo.discountValue);
  if (Number.isFinite(num) && num >= 1000) return `-${Math.round(num / 1000)}K`;
  return `-${promo.discountValue}đ`;
}

function formatVnd(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return `${raw}đ`;
  return `${num.toLocaleString('vi-VN')}đ`;
}

export function CustomerPromotionsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useAccount();
  const query = useCustomerPromotions();
  const [tab, setTab] = useState<Exclude<PromotionStatus, 'DRAFT'>>('ACTIVE');

  if (!query.isEnabled) return <Screen><FeedbackState kind="empty" message="Đăng nhập để xem ưu đãi." /></Screen>;
  if (query.isPending) return <Screen><FeedbackState kind="loading" /></Screen>;
  if (query.isError) {
    return <Screen><FeedbackState kind="error" message="Không tải được ưu đãi." onRetry={() => void query.refetch()} /></Screen>;
  }

  const visiblePromotions = query.data.filter(item => item.status === tab);

  return (
    <Screen>
      <SegmentedButtons
        value={tab}
        onValueChange={(value) => setTab(value as Exclude<PromotionStatus, 'DRAFT'>)}
        density="small"
        buttons={[
          { value: 'ACTIVE', label: 'Đang diễn ra' },
          { value: 'UPCOMING', label: 'Sắp diễn ra' },
          { value: 'ENDED', label: 'Đã kết thúc' },
        ]}
      />

      {visiblePromotions.length === 0 ? (
        <Card
          mode="outlined"
          style={[
            styles.card,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant },
          ]}
        >
          <Card.Content style={styles.emptyBox}>
            <Icon source="ticket-percent-outline" size={36} color={theme.colors.onSurfaceVariant} />
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center' }}>
              {t('promo.empty')}
            </Text>
          </Card.Content>
        </Card>
      ) : (
        <View style={styles.listGap}>
          {visiblePromotions.map((promo) => {
            return (
              <Card
                key={promo.id}
                mode="outlined"
                style={[
                  styles.card,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.outlineVariant,
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({ pathname: '/account/promotion-detail', params: { id: promo.id } })
                  }
                  style={({ pressed }) => [
                    styles.voucherRow,
                    pressed && { backgroundColor: theme.colors.surfaceVariant },
                  ]}
                >
                  <View
                    style={[
                      styles.discountBadge,
                      { backgroundColor: theme.colors.primaryContainer },
                    ]}
                  >
                    <Icon
                      source="ticket-percent-outline"
                      size={20}
                      color={theme.colors.onPrimaryContainer}
                    />
                    <Text
                      variant="titleSmall"
                      style={[styles.bold, { color: theme.colors.onPrimaryContainer }]}
                    >
                      {formatShortDiscount(promo)}
                    </Text>
                  </View>

                  <View style={styles.voucherBody}>
                    <Text variant="titleSmall" style={styles.bold} numberOfLines={1}>
                      {promo.title}
                    </Text>
                    <Text
                      variant="bodySmall"
                      numberOfLines={1}
                      style={{ color: theme.colors.onSurfaceVariant }}
                    >
                      {promo.venueName} · {promo.timeWindow}
                    </Text>
                    <View style={styles.metaRow}>
                      <Chip compact>Đơn từ {formatVnd(promo.minOrderVnd)}</Chip>
                      <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                        Còn {promo.remaining} lượt · HSD {promo.endDate}
                      </Text>
                    </View>
                  </View>

                  <Icon source="chevron-right" size={20} color={theme.colors.onSurfaceVariant} />
                </Pressable>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  listGap: { gap: spacing.sm },
  card: { borderRadius: 16, overflow: 'hidden' },
  emptyBox: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
  voucherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.md,
  },
  discountBadge: {
    width: 68,
    height: 68,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  voucherBody: { flex: 1, gap: 4 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs, marginTop: 2 },
  bold: { fontWeight: '700' },
});

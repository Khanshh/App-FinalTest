import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Divider, Text } from 'react-native-paper';

import { FeedbackState } from '@/components/FeedbackState';
import { Screen } from '@/components/Screen';
import { fontFamily, lime, spacing, useDesignColors } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import { formatViDate } from '../components/CalendarDatePicker';
import type { CustomerPromotion } from '../types';
import { useCustomerPromotions } from '../useCustomerPromotions';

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
  const colors = useDesignColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useAccount();
  const query = useCustomerPromotions();

  if (!query.isEnabled) return <Screen><FeedbackState kind="empty" message="Đăng nhập để xem ưu đãi." /></Screen>;
  if (query.isPending) return <Screen><FeedbackState kind="loading" /></Screen>;
  if (query.isError) {
    return (
      <Screen>
        <FeedbackState kind="error" message="Không tải được ưu đãi." onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const promo = query.data.find((item) => item.id === id);

  if (!promo) {
    return (
      <Screen>
        <Card
          mode="outlined"
          style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
        >
          <Card.Content style={styles.emptyBox}>
            <Text style={[styles.emptyTitle, { color: colors.ink }]}>Không tìm thấy ưu đãi</Text>
            <Button mode="contained" onPress={() => router.back()}>
              {t('common.back')}
            </Button>
          </Card.Content>
        </Card>
      </Screen>
    );
  }

  const rows: { label: string; value: string; accent?: boolean }[] = [
    { label: 'Cơ sở áp dụng', value: promo.venueName },
    { label: 'Sân áp dụng', value: promo.courtScope },
    { label: 'Khung giờ áp dụng', value: promo.timeWindow },
    { label: 'Đơn tối thiểu', value: formatVnd(promo.minOrderVnd) },
    { label: 'Thời gian áp dụng', value: `${formatViDate(promo.startDate)} – ${formatViDate(promo.endDate)}` },
    { label: 'Giới hạn mỗi khách', value: `${promo.perCustomerLimit} lượt` },
    { label: 'Lượt còn lại', value: `${promo.remaining} lượt`, accent: true },
  ];

  return (
    <Screen>
      <View style={[styles.heroCard, { backgroundColor: lime }]}>
        <View style={styles.heroTop}>
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>{formatDiscountLabel(promo)}</Text>
          </View>
          <View style={styles.heroStatus}>
            <Text style={styles.heroStatusText}>{statusLabel(promo.status)}</Text>
          </View>
        </View>
        <Text style={styles.heroTitle}>{promo.title}</Text>
        {promo.description ? <Text style={styles.heroDesc}>{promo.description}</Text> : null}
      </View>

      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
      >
        {rows.map((row, idx) => (
          <View key={row.label}>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.muted }]}>{row.label}</Text>
              <Text
                style={[
                  styles.infoValue,
                  { color: row.accent ? colors.accent : colors.ink },
                ]}
              >
                {row.value}
              </Text>
            </View>
            {idx < rows.length - 1 ? <Divider style={{ backgroundColor: colors.line }} /> : null}
          </View>
        ))}
      </Card>

      <Button
        mode="contained"
        onPress={() => router.push('/venues')}
        style={[styles.cta, { backgroundColor: colors.accent }]}
        textColor={colors.onAccent}
      >
        Đặt sân áp dụng ngay
      </Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 20,
    padding: 20,
    gap: 10,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroBadge: {
    backgroundColor: '#0E1613',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroBadgeText: { fontFamily: fontFamily.semibold, fontSize: 12, color: lime },
  heroStatus: {
    backgroundColor: 'rgba(14, 22, 19, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroStatusText: { fontFamily: fontFamily.semibold, fontSize: 11.5, color: '#0E1613' },
  heroTitle: { fontFamily: fontFamily.semibold, fontSize: 20, color: '#0E1613' },
  heroDesc: { fontFamily: fontFamily.regular, fontSize: 13, color: '#2B3A33', lineHeight: 19 },
  card: { borderRadius: 18, overflow: 'hidden' },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 12,
  },
  infoLabel: { fontFamily: fontFamily.regular, fontSize: 13 },
  infoValue: { fontFamily: fontFamily.semibold, fontSize: 13.5, textAlign: 'right', flexShrink: 1 },
  emptyBox: { alignItems: 'center', paddingVertical: spacing.lg, gap: spacing.md },
  emptyTitle: { fontFamily: fontFamily.semibold, fontSize: 16 },
  cta: { borderRadius: 14, paddingVertical: 4 },
});

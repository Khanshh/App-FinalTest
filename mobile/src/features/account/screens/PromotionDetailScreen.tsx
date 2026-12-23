import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Divider, Text } from 'react-native-paper';

import { FeedbackState } from '@/components/FeedbackState';
import { Perforation } from '@/components/CourtDetails';
import { Screen } from '@/components/Screen';
import { fontFamily, radius, courtMint, spacing, useDesignColors } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import { formatViDate } from '../components/CalendarDatePicker';
import type { CustomerPromotion } from '../types';
import { useCustomerPromotions } from '../useCustomerPromotions';

function formatDiscountLabel(promo: CustomerPromotion, isVi: boolean): string {
  if (promo.discountType === 'PERCENT') {
    return isVi ? `GIẢM ${promo.discountValue}%` : `${promo.discountValue}% OFF`;
  }
  const num = Number(promo.discountValue);
  if (Number.isFinite(num)) {
    return isVi ? `GIẢM ${num.toLocaleString('vi-VN')}đ` : `${num.toLocaleString('vi-VN')}đ OFF`;
  }
  return isVi ? `GIẢM ${promo.discountValue}đ` : `${promo.discountValue}đ OFF`;
}

function formatVnd(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return `${raw}đ`;
  return `${num.toLocaleString('vi-VN')}đ`;
}

function statusLabel(status: CustomerPromotion['status'], t: (k: string) => string): string {
  if (status === 'ACTIVE') return t('promo.customerTabActive');
  if (status === 'UPCOMING') return t('promo.tabUpcoming');
  if (status === 'ENDED') return t('promo.tabEnded');
  return t('promo.tabDraft');
}

export function PromotionDetailScreen() {
  const router = useRouter();
  const colors = useDesignColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { preferences, t } = useAccount();
  const isVi = (preferences?.language ?? 'vi') === 'vi';
  const query = useCustomerPromotions();

  if (!query.isEnabled) return <Screen><FeedbackState kind="empty" icon="ticket-percent-outline" message={t('promo.loginToView')} /></Screen>;
  if (query.isPending) return <Screen><FeedbackState kind="loading" /></Screen>;
  if (query.isError) {
    return (
      <Screen>
        <FeedbackState kind="error" message={t('promo.loadError')} onRetry={() => void query.refetch()} />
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
            <Text style={[styles.emptyTitle, { color: colors.ink }]}>{t('promo.notFound')}</Text>
            <Button mode="contained" onPress={() => router.back()}>
              {t('common.back')}
            </Button>
          </Card.Content>
        </Card>
      </Screen>
    );
  }

  const rows: { label: string; value: string; accent?: boolean }[] = [
    { label: t('promo.venue'), value: promo.venueName },
    { label: t('promo.courts'), value: promo.courtScope },
    { label: t('promo.timeWindow'), value: promo.timeWindow },
    { label: t('promo.minOrder'), value: formatVnd(promo.minOrderVnd) },
    { label: t('promo.scheduleLabel'), value: `${formatViDate(promo.startDate)} – ${formatViDate(promo.endDate)}` },
    { label: t('promo.perCustomer'), value: `${promo.perCustomerLimit} ${t('promo.usesUnit')}` },
    { label: t('promo.remainingUses'), value: `${promo.remaining} ${t('promo.usesUnit')}`, accent: true },
  ];

  return (
    <Screen>
      <View style={[styles.heroCard, { backgroundColor: courtMint }]}>
        <View style={styles.heroTop}>
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>{formatDiscountLabel(promo, isVi)}</Text>
          </View>
          <View style={styles.heroStatus}>
            <Text style={styles.heroStatusText}>{statusLabel(promo.status, t)}</Text>
          </View>
        </View>
        <Perforation />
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
        {t('promo.bookNow')}
      </Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 16,
    padding: 20,
    gap: 10,
  },
  heroTop: { flexWrap: 'wrap', gap: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroBadge: {
    backgroundColor: '#0E1613',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroBadgeText: { fontFamily: fontFamily.semibold, fontSize: 12, color: courtMint },
  heroStatus: {
    backgroundColor: 'rgba(14, 22, 19, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroStatusText: { fontFamily: fontFamily.semibold, fontSize: 13, color: '#0E1613' },
  heroTitle: { fontFamily: fontFamily.semibold, fontSize: 24, letterSpacing: -0.5, color: '#0E1613' },
  heroDesc: { fontFamily: fontFamily.regular, fontSize: 14, color: '#2B3A33', lineHeight: 21 },
  card: { borderRadius: radius.photo, overflow: 'hidden' },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 12,
  },
  infoLabel: { fontFamily: fontFamily.regular, fontSize: 14 },
  infoValue: { fontFamily: fontFamily.semibold, fontSize: 15, textAlign: 'right', flexShrink: 1 },
  emptyBox: { alignItems: 'center', paddingVertical: spacing.lg, gap: spacing.md },
  emptyTitle: { fontFamily: fontFamily.semibold, fontSize: 16 },
  cta: { borderRadius: radius.control, paddingVertical: 4 },
});

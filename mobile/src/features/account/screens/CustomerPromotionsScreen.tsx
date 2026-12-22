import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, Icon, Text } from 'react-native-paper';

import { FeedbackState } from '@/components/FeedbackState';
import { Screen } from '@/components/Screen';
import { fontFamily, radius, spacing, useDesignColors } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import { formatViDate } from '../components/CalendarDatePicker';
import type { CustomerPromotion, PromotionStatus } from '../types';
import { useCustomerPromotions } from '../useCustomerPromotions';

function formatShortDiscount(promo: CustomerPromotion, isVi: boolean): string {
  if (promo.discountType === 'PERCENT') {
    return isVi ? `GIẢM ${promo.discountValue}%` : `${promo.discountValue}% OFF`;
  }
  const num = Number(promo.discountValue);
  if (Number.isFinite(num) && num >= 1000) {
    return isVi ? `GIẢM ${Math.round(num / 1000)}K` : `${Math.round(num / 1000)}K OFF`;
  }
  return isVi ? `GIẢM ${promo.discountValue}đ` : `${promo.discountValue}đ OFF`;
}

function formatVnd(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return `${raw}đ`;
  return `${num.toLocaleString('vi-VN')}đ`;
}

export function CustomerPromotionsScreen() {
  const router = useRouter();
  const colors = useDesignColors();
  const { preferences, t } = useAccount();
  const isVi = (preferences?.language ?? 'vi') === 'vi';
  const query = useCustomerPromotions();
  const [tab, setTab] = useState<Exclude<PromotionStatus, 'DRAFT'>>('ACTIVE');

  if (!query.isEnabled) return <Screen><FeedbackState kind="empty" icon="ticket-percent-outline" message={t('promo.loginToView')} /></Screen>;
  if (query.isPending) return <Screen><FeedbackState kind="loading" /></Screen>;
  if (query.isError) {
    return (
      <Screen>
        <FeedbackState kind="error" message={t('promo.loadError')} onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const visiblePromotions = query.data.filter((item) => item.status === tab);

  const tabs: { value: Exclude<PromotionStatus, 'DRAFT'>; label: string }[] = [
    { value: 'ACTIVE', label: t('promo.customerTabActive') },
    { value: 'UPCOMING', label: t('promo.tabUpcoming') },
    { value: 'ENDED', label: t('promo.tabEnded') },
  ];

  return (
    <Screen>
      <View style={styles.tabRow}>
        {tabs.map((item) => {
          const active = tab === item.value;
          return (
            <Pressable
              key={item.value}
              accessibilityRole="button"
              onPress={() => setTab(item.value)}
              style={[
                styles.tabPill,
                {
                  backgroundColor: active ? colors.accent : colors.surface,
                  borderColor: active ? colors.accent : colors.line,
                },
              ]}
            >
              <Text style={[styles.tabText, { color: active ? colors.onAccent : colors.muted }]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {visiblePromotions.length === 0 ? (
        <Card
          mode="outlined"
          style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
        >
          <Card.Content style={styles.emptyBox}>
            <Icon source="ticket-percent-outline" size={34} color={colors.faint} />
            <Text style={[styles.emptyText, { color: colors.muted }]}>{t('promo.empty')}</Text>
          </Card.Content>
        </Card>
      ) : (
        <View style={styles.listGap}>
          {visiblePromotions.map((promo) => (
            <Card
              key={promo.id}
              mode="outlined"
              style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
            >
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({ pathname: '/account/promotion-detail', params: { id: promo.id } })
                }
                style={({ pressed }) => [
                  styles.voucherCard,
                  pressed && { backgroundColor: colors.surface },
                ]}
              >
                <View style={styles.topRow}>
                  <View style={[styles.discountPill, { backgroundColor: colors.accentSoft }]}>
                    <Text style={[styles.discountPillText, { color: colors.accent }]}>
                      {formatShortDiscount(promo, isVi)}
                    </Text>
                  </View>
                  <Text style={[styles.remainText, { color: colors.accent }]}>
                    {t('promo.remainingLabel')} {promo.remaining} {t('promo.usesUnit')}
                  </Text>
                </View>

                <Text style={[styles.title, { color: colors.ink }]} numberOfLines={2}>
                  {promo.title}
                </Text>
                <Text style={[styles.sub, { color: colors.muted }]} numberOfLines={1}>
                  {promo.venueName} · {promo.timeWindow}
                </Text>

                <View style={[styles.divider, { backgroundColor: colors.line }]} />

                <View style={styles.footerRow}>
                  <Text style={[styles.meta, { color: colors.muted }]}>
                    {t('promo.minOrderPrefix')} {formatVnd(promo.minOrderVnd)} · {formatViDate(promo.endDate)}
                  </Text>
                  <View style={styles.detailLink}>
                    <Text style={[styles.detailLinkText, { color: colors.accent }]}>{t('promo.detailLink')}</Text>
                    <Icon source="chevron-right" size={16} color={colors.accent} />
                  </View>
                </View>
              </Pressable>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tabPill: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  tabText: { fontFamily: fontFamily.semibold, fontSize: 14 },
  listGap: { gap: spacing.sm },
  card: { borderRadius: radius.photo, overflow: 'hidden' },
  emptyBox: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
  emptyText: { fontFamily: fontFamily.regular, fontSize: 13, textAlign: 'center' },
  voucherCard: { padding: 16, gap: 8 },
  topRow: { flexWrap: 'wrap', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  discountPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  discountPillText: { fontFamily: fontFamily.semibold, fontSize: 15 },
  remainText: { fontFamily: fontFamily.medium, fontSize: 12 },
  title: { fontFamily: fontFamily.semibold, fontSize: 18 },
  sub: { fontFamily: fontFamily.regular, fontSize: 14 },
  divider: { height: 1, marginVertical: 2 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  meta: { fontFamily: fontFamily.regular, fontSize: 13, flex: 1 },
  detailLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  detailLinkText: { fontFamily: fontFamily.semibold, fontSize: 14 },
});

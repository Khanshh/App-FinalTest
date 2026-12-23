import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Button,
  Card,
  Icon,
  ProgressBar,
  Text,
} from 'react-native-paper';

import { FeedbackState } from '@/components/FeedbackState';
import { Screen } from '@/components/Screen';
import { useSession } from '@/features/auth/SessionProvider';
import { formatVnd } from '@/features/venues/searchLogic';
import { fontFamily, radius, spacing, useDesignColors } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import { formatViDate } from '../components/CalendarDatePicker';
import type { OwnerPromotion, PromotionStatus } from '../types';
import { useOwnerPromotions } from '../useOwnerPromotions';

function formatDiscountBadge(promo: OwnerPromotion, isVi: boolean): string {
  if (promo.discountType === 'PERCENT') {
    return isVi ? `GIẢM ${promo.discountValue}%` : `${promo.discountValue}% OFF`;
  }
  const num = Number(promo.discountValue);
  if (Number.isFinite(num) && num >= 1000) {
    return isVi ? `GIẢM ${Math.round(num / 1000)}K` : `${Math.round(num / 1000)}K OFF`;
  }
  return isVi ? `GIẢM ${promo.discountValue}đ` : `${promo.discountValue}đ OFF`;
}

function statusMeta(status: PromotionStatus, t: (key: string) => string): { label: string; isActive: boolean } {
  if (status === 'ACTIVE') return { label: t('promo.tabActive'), isActive: true };
  if (status === 'UPCOMING') return { label: t('promo.tabUpcoming'), isActive: false };
  if (status === 'ENDED') return { label: t('promo.tabEnded'), isActive: false };
  return { label: t('promo.tabDraft'), isActive: false };
}

export function OwnerPromotionsScreen() {
  const router = useRouter();
  const colors = useDesignColors();
  const { preferences, t } = useAccount();
  const isVi = preferences.language === 'vi';
  const { session } = useSession();
  const query = useOwnerPromotions();
  const [tab, setTab] = useState<PromotionStatus>('ACTIVE');

  const counts = useMemo(() => {
    const items = query.data?.items ?? [];
    return {
      ACTIVE: items.filter((i) => i.status === 'ACTIVE').length,
      UPCOMING: items.filter((i) => i.status === 'UPCOMING').length,
      ENDED: items.filter((i) => i.status === 'ENDED').length,
      DRAFT: items.filter((i) => i.status === 'DRAFT').length,
    };
  }, [query.data]);

  const filtered = useMemo(
    () => query.data?.items.filter((item) => item.status === tab) ?? [],
    [query.data, tab],
  );

  if (!session) return <Screen><FeedbackState kind="empty" icon="ticket-percent-outline" message={t('promo.loginToManage')} /></Screen>;
  if (query.isPending) return <Screen><FeedbackState kind="loading" /></Screen>;
  if (query.isError) {
    return (
      <Screen>
        <FeedbackState kind="error" message={query.error.message} onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const { totalUsed, activeCount, totalDiscountVnd } = query.data;

  const tabs: { value: PromotionStatus; label: string }[] = [
    { value: 'ACTIVE', label: `${t('promo.tabActive')} (${counts.ACTIVE})` },
    { value: 'UPCOMING', label: t('promo.tabUpcoming') },
    { value: 'ENDED', label: t('promo.tabEnded') },
    { value: 'DRAFT', label: t('promo.tabDraft') },
  ];

  return (
    <Screen>
      <View style={[styles.statsStrip, { backgroundColor: colors.raised, borderColor: colors.line }]}>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: colors.ink }]}>{totalUsed}</Text>
          <Text style={[styles.statLabel, { color: colors.muted }]}>{t('promo.statUsed')}</Text>
        </View>
        <View style={[styles.statSep, { backgroundColor: colors.line }]} />
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: colors.accent }]}>{activeCount}</Text>
          <Text style={[styles.statLabel, { color: colors.muted }]}>{t('promo.statApplied')}</Text>
        </View>
        <View style={[styles.statSep, { backgroundColor: colors.line }]} />
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: colors.ink }]}>
            {formatVnd(totalDiscountVnd)}
          </Text>
          <Text style={[styles.statLabel, { color: colors.muted }]}>{t('promo.statTotalDiscount')}</Text>
        </View>
      </View>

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
              <Text
                style={[
                  styles.tabText,
                  { color: active ? colors.onAccent : colors.muted },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {filtered.length === 0 ? (
        <Card
          mode="outlined"
          style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
        >
          <Card.Content style={styles.emptyBox}>
            <Icon source="tag-outline" size={30} color={colors.faint} />
            <Text style={[styles.emptyText, { color: colors.muted }]}>{t('promo.empty')}</Text>
          </Card.Content>
        </Card>
      ) : (
        filtered.map((promo) => {
          const progress = promo.totalQuantity > 0 ? Math.min(1, promo.usedCount / promo.totalQuantity) : 0;
          const meta = statusMeta(promo.status, t);
          return (
            <Card
              key={promo.id}
              mode="outlined"
              style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
            >
              <Card.Content style={styles.cardContent}>
                <View style={styles.cardHeader}>
                  <View style={[styles.discountPill, { backgroundColor: colors.accentSoft }]}>
                    <Text style={[styles.discountPillText, { color: colors.accent }]}>
                      {formatDiscountBadge(promo, isVi)}
                    </Text>
                  </View>
                  <View style={styles.statusRow}>
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: meta.isActive ? colors.accent : colors.faint },
                      ]}
                    />
                    <Text style={[styles.statusText, { color: meta.isActive ? colors.accent : colors.muted }]}>
                      {meta.label}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.cardTitle, { color: colors.ink }]}>{promo.title}</Text>
                <Text style={[styles.cardSub, { color: colors.muted }]}>
                  {promo.venueName} · {promo.courtScope} · {promo.timeWindow}
                </Text>

                <ProgressBar progress={progress} color={colors.accent} style={[styles.progress, { backgroundColor: colors.surface }]} />

                <View style={styles.cardFooter}>
                  <Text style={[styles.footerMeta, { color: colors.muted }]}>
                    {promo.usedCount}/{promo.totalQuantity} {t('promo.usedLabel')} · {formatViDate(promo.startDate)} – {formatViDate(promo.endDate)}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      router.push({ pathname: '/account/create-promotion', params: { id: promo.id } })
                    }
                    style={[styles.editPill, { backgroundColor: colors.surface, borderColor: colors.line }]}
                  >
                    <Text style={[styles.editText, { color: colors.ink }]}>{t('common.edit')}</Text>
                  </Pressable>
                </View>
              </Card.Content>
            </Card>
          );
        })
      )}

      <View style={[styles.noteBox, { backgroundColor: colors.accentSoft }]}>
        <Icon source="information-outline" size={18} color={colors.accent} />
        <Text style={[styles.noteText, { color: colors.ink }]}>{t('promo.publishNote')}</Text>
      </View>

      <Button
        mode="contained"
        icon="plus"
        onPress={() => router.push('/account/create-promotion')}
        style={[styles.cta, { backgroundColor: colors.accent }]}
        textColor={colors.onAccent}
      >
        {t('promo.createNew')}
      </Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  statsStrip: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
  },
  statBox: { flexDirection: 'row-reverse', justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  statSep: { height: 1, margin: 10 },
  statNum: { fontVariant: ['tabular-nums'], fontFamily: fontFamily.semibold, fontSize: 18 },
  statLabel: { fontFamily: fontFamily.regular, fontSize: 12, textAlign: 'center' },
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
  card: { borderRadius: radius.photo },
  cardContent: { gap: 12 },
  cardHeader: { flexWrap: 'wrap', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  discountPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  discountPillText: { fontFamily: fontFamily.semibold, fontSize: 15 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontFamily: fontFamily.medium, fontSize: 12 },
  cardTitle: { fontFamily: fontFamily.semibold, fontSize: 18 },
  cardSub: { fontFamily: fontFamily.regular, fontSize: 14 },
  progress: { height: 8, borderRadius: 4, marginVertical: 2 },
  cardFooter: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  footerMeta: { fontFamily: fontFamily.regular, fontSize: 13, flex: 1 },
  editPill: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  editText: { fontFamily: fontFamily.semibold, fontSize: 12 },
  emptyBox: { paddingVertical: 28, alignItems: 'center', gap: 8 },
  emptyText: { fontFamily: fontFamily.regular, fontSize: 13, textAlign: 'center' },
  noteBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.control },
  noteText: { flex: 1, fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21 },
  cta: { borderRadius: radius.control, minHeight: 52, justifyContent: 'center', paddingVertical: 4 },
});

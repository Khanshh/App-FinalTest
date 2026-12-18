import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Button,
  Card,
  Chip,
  ProgressBar,
  SegmentedButtons,
  Text,
  useTheme,
} from 'react-native-paper';

import { Screen } from '@/components/Screen';
import { FeedbackState } from '@/components/FeedbackState';
import { useSession } from '@/features/auth/SessionProvider';
import { formatVnd } from '@/features/venues/searchLogic';
import { spacing } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import type { OwnerPromotion, PromotionStatus } from '../types';
import { useOwnerPromotions } from '../useOwnerPromotions';

function formatDiscountBadge(promo: OwnerPromotion): string {
  if (promo.discountType === 'PERCENT') return `GIẢM ${promo.discountValue}%`;
  const num = Number(promo.discountValue);
  if (Number.isFinite(num) && num >= 1000) {
    return `GIẢM ${Math.round(num / 1000)}K`;
  }
  return `GIẢM ${promo.discountValue}đ`;
}

export function OwnerPromotionsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useAccount();
  const { session } = useSession();
  const query = useOwnerPromotions();
  const [tab, setTab] = useState<PromotionStatus>('ACTIVE');

  const filtered = useMemo(
    () => query.data?.items.filter((item) => item.status === tab) ?? [],
    [query.data, tab],
  );

  if (!session) return <Screen><FeedbackState kind="empty" message="Đăng nhập để quản lý ưu đãi." /></Screen>;
  if (query.isPending) return <Screen><FeedbackState kind="loading" /></Screen>;
  if (query.isError) return <Screen><FeedbackState kind="error" message={query.error.message}
    onRetry={() => void query.refetch()} /></Screen>;
  const { totalUsed, activeCount, totalDiscountVnd } = query.data;

  return (
    <Screen>
      <View style={styles.statsRow}>
        <View style={[styles.statBox, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
          <Text variant="titleLarge" style={styles.bold}>
            {totalUsed}
          </Text>
          <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('promo.statUsed')}
          </Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
          <Text variant="titleLarge" style={[styles.bold, { color: theme.colors.primary }]}>
            {activeCount}
          </Text>
          <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('promo.statApplied')}
          </Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
          <Text variant="titleLarge" style={styles.bold}>
            {formatVnd(totalDiscountVnd)}
          </Text>
          <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('promo.statTotalDiscount')}
          </Text>
        </View>
      </View>

      <SegmentedButtons
        value={tab}
        onValueChange={(value) => setTab(value as PromotionStatus)}
        density="small"
        buttons={[
          { value: 'ACTIVE', label: t('promo.tabActive') },
          { value: 'UPCOMING', label: t('promo.tabUpcoming') },
          { value: 'ENDED', label: t('promo.tabEnded') },
          { value: 'DRAFT', label: t('promo.tabDraft') },
        ]}
      />

      {filtered.length === 0 ? (
        <Card
          mode="outlined"
          style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
        >
          <Card.Content style={styles.emptyBox}>
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center' }}>
              {t('promo.empty')}
            </Text>
          </Card.Content>
        </Card>
      ) : (
        filtered.map((promo) => {
          const progress = promo.totalQuantity > 0 ? Math.min(1, promo.usedCount / promo.totalQuantity) : 0;
          return (
            <Card
              key={promo.id}
              mode="outlined"
              style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
            >
              <Card.Content style={styles.cardContent}>
                <View style={styles.cardHeader}>
                  <Chip compact style={{ backgroundColor: theme.colors.primaryContainer }}>
                    {formatDiscountBadge(promo)}
                  </Chip>
                  <Text variant="labelSmall" style={{ color: theme.colors.primary }}>
                    • {promo.status}
                  </Text>
                </View>

                <Text variant="titleMedium" style={styles.bold}>
                  {promo.title}
                </Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {promo.venueName} · {promo.courtScope} · {promo.timeWindow}
                </Text>

                <ProgressBar progress={progress} color={theme.colors.primary} style={styles.progress} />

                <View style={styles.cardFooter}>
                  <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    {promo.usedCount}/{promo.totalQuantity} · {promo.startDate} → {promo.endDate}
                  </Text>
                  <Button
                    mode="text"
                    compact
                    onPress={() =>
                      router.push({ pathname: '/account/create-promotion', params: { id: promo.id } })
                    }
                  >
                    {t('common.edit')}
                  </Button>
                </View>
              </Card.Content>
            </Card>
          );
        })
      )}

      <View style={[styles.noteBox, { backgroundColor: theme.colors.primaryContainer }]}>
        <Text variant="bodySmall" style={{ color: theme.colors.onPrimaryContainer }}>
          {t('promo.publishNote')}
        </Text>
      </View>

      <Button
        mode="contained"
        onPress={() => router.push('/account/create-promotion')}
        style={styles.cta}
      >
        {t('promo.createNew')}
      </Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  statsRow: { flexDirection: 'row', gap: spacing.sm },
  statBox: {
    flex: 1,
    minWidth: 0,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: spacing.md,
    alignItems: 'center',
    gap: 2,
  },
  bold: { fontWeight: '700' },
  card: { borderRadius: 16 },
  cardContent: { gap: spacing.xs },
  cardHeader: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'space-between', alignItems: 'center' },
  progress: { height: 6, borderRadius: 999, marginVertical: 4 },
  cardFooter: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'space-between', alignItems: 'center' },
  emptyBox: { paddingVertical: spacing.lg, alignItems: 'center' },
  noteBox: { padding: spacing.md, borderRadius: 12 },
  cta: { borderRadius: 12, paddingVertical: 4 },
});

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Button,
  Card,
  HelperText,
  IconButton,
  SegmentedButtons,
  Snackbar,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';

import { Screen } from '@/components/Screen';
import { FeedbackState } from '@/components/FeedbackState';
import { useSession } from '@/features/auth/SessionProvider';
import { spacing } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import { createOwnerPromotion, updateOwnerPromotion } from '../api';
import type { DiscountType, OwnerPromotion, PromotionStatus } from '../types';
import { ownerPromotionsKey, useOwnerPromotions } from '../useOwnerPromotions';

export function CreatePromotionScreen() {
  const { session } = useSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const query = useOwnerPromotions();
  if (!session) return <Screen><FeedbackState kind="empty" message="Đăng nhập để quản lý ưu đãi." /></Screen>;
  const existing = query.data?.items.find(item => item.id === id);
  if (id && !existing) {
    return <Screen>{query.isPending ? <FeedbackState kind="loading" />
      : query.isError ? <FeedbackState kind="error" message={query.error.message} onRetry={() => void query.refetch()} />
        : <FeedbackState kind="empty" message="Không tìm thấy ưu đãi." />}</Screen>;
  }
  return <PromotionForm key={`${session.userId}:${id ?? ''}`} existing={existing} />;
}

function PromotionForm({ existing }: { existing?: OwnerPromotion }) {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useAccount();
  const { session } = useSession();
  const client = useQueryClient();

  const [title, setTitle] = useState(existing?.title ?? 'Giảm 20% khung giờ sáng');
  const [description, setDescription] = useState(
    existing?.description ?? 'Áp dụng khung giờ sáng cho mọi khách đặt qua ứng dụng.',
  );
  const [discountType, setDiscountType] = useState<DiscountType>(existing?.discountType ?? 'PERCENT');
  const [discountValue, setDiscountValue] = useState(existing?.discountValue ?? '20');
  const [minOrderVnd, setMinOrderVnd] = useState(existing?.minOrderVnd ?? '150000');
  const [venueName, setVenueName] = useState(existing?.venueName ?? 'Tân Bình Arena');
  const [courtScope, setCourtScope] = useState(existing?.courtScope ?? 'Tất cả 6 sân');
  const [timeWindow, setTimeWindow] = useState(existing?.timeWindow ?? '06:00 - 10:00');
  const [totalQuantity, setTotalQuantity] = useState(existing?.totalQuantity ?? 100);
  const [perCustomerLimit, setPerCustomerLimit] = useState(String(existing?.perCustomerLimit ?? 1));
  const [startDate, setStartDate] = useState(existing?.startDate ?? '2026-05-12');
  const [endDate, setEndDate] = useState(existing?.endDate ?? '2026-05-31');
  const [status, setStatus] = useState<PromotionStatus>(existing?.status ?? 'ACTIVE');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  async function handleSubmit() {
    if (!session || saving) return;
    const numericDiscount = Number(discountValue);
    const numericMin = Number(minOrderVnd || '0');
    const numericLimit = Number(perCustomerLimit || '1');
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

    if (
      !title.trim() ||
      !Number.isInteger(numericDiscount) ||
      numericDiscount <= 0 ||
      (discountType === 'PERCENT' && numericDiscount > 100) ||
      !Number.isInteger(numericMin) ||
      numericMin < 0 ||
      !Number.isInteger(numericLimit) ||
      numericLimit <= 0 ||
      !dateRegex.test(startDate.trim()) ||
      !dateRegex.test(endDate.trim()) ||
      endDate.trim() < startDate.trim()
    ) {
      setError(t('promo.invalidError'));
      return;
    }

    setError('');
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        discountType,
        discountValue: String(numericDiscount),
        minOrderVnd: String(numericMin),
        venueName: venueName.trim(),
        courtScope: courtScope.trim(),
        timeWindow: timeWindow.trim(),
        totalQuantity,
        perCustomerLimit: numericLimit,
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        status,
      };
      if (existing) {
        await updateOwnerPromotion(session.accessToken, existing.id, payload);
        setToast(t('promo.updatedToast'));
      } else {
        await createOwnerPromotion(session.accessToken, payload);
        setToast(t('promo.createdToast'));
      }
      void client.invalidateQueries({ queryKey: ownerPromotionsKey(session.userId) });
      setTimeout(() => router.back(), 400);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
      setSaving(false);
    }
  }

  return (
    <Screen>
      <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('promo.sectionInfo')}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        <Card.Content style={styles.formGap}>
          <TextInput
            mode="outlined"
            label={t('promo.nameLabel')}
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            mode="outlined"
            label={t('promo.descLabel')}
            value={description}
            onChangeText={setDescription}
            multiline
          />
          <SegmentedButtons
            value={discountType}
            onValueChange={(value) => setDiscountType(value as DiscountType)}
            buttons={[
              { value: 'PERCENT', label: t('promo.typePercent') },
              { value: 'FIXED', label: t('promo.typeFixed') },
            ]}
          />
          <View style={styles.twoCols}>
            <TextInput
              mode="outlined"
              label={t('promo.discountValue')}
              value={discountValue}
              onChangeText={setDiscountValue}
              keyboardType="number-pad"
              right={<TextInput.Affix text={discountType === 'PERCENT' ? '%' : 'đ'} />}
              style={styles.flexOne}
            />
            <TextInput
              mode="outlined"
              label={t('promo.minOrder')}
              value={minOrderVnd}
              onChangeText={setMinOrderVnd}
              keyboardType="number-pad"
              style={styles.flexOne}
            />
          </View>
        </Card.Content>
      </Card>

      <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('promo.sectionScope')}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        <Card.Content style={styles.formGap}>
          <TextInput mode="outlined" label={t('promo.venue')} value={venueName} onChangeText={setVenueName} />
          <TextInput mode="outlined" label={t('promo.courts')} value={courtScope} onChangeText={setCourtScope} />
          <TextInput mode="outlined" label={t('promo.timeWindow')} value={timeWindow} onChangeText={setTimeWindow} />
        </Card.Content>
      </Card>

      <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('promo.sectionLimit')}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        <Card.Content style={styles.formGap}>
          <View style={styles.stepperRow}>
            <Text variant="bodyLarge">{t('promo.quantity')}</Text>
            <View style={styles.stepperControls}>
              <IconButton
                icon="minus"
                mode="outlined"
                size={18}
                onPress={() => setTotalQuantity((q) => Math.max(1, q - 10))}
              />
              <Text variant="titleMedium" style={styles.qtyText}>
                {totalQuantity}
              </Text>
              <IconButton
                icon="plus"
                mode="outlined"
                size={18}
                onPress={() => setTotalQuantity((q) => q + 10)}
              />
            </View>
          </View>

          <TextInput
            mode="outlined"
            label={t('promo.perCustomer')}
            value={perCustomerLimit}
            onChangeText={setPerCustomerLimit}
            keyboardType="number-pad"
          />

          <View style={styles.twoCols}>
            <TextInput
              mode="outlined"
              label={t('promo.startDate')}
              value={startDate}
              onChangeText={setStartDate}
              style={styles.flexOne}
            />
            <TextInput
              mode="outlined"
              label={t('promo.endDate')}
              value={endDate}
              onChangeText={setEndDate}
              style={styles.flexOne}
            />
          </View>

          <SegmentedButtons
            value={status}
            onValueChange={(value) => setStatus(value as PromotionStatus)}
            density="small"
            buttons={[
              { value: 'ACTIVE', label: t('promo.tabActive') },
              { value: 'UPCOMING', label: t('promo.tabUpcoming') },
              { value: 'DRAFT', label: t('promo.tabDraft') },
            ]}
          />
        </Card.Content>
      </Card>

      <View style={[styles.noteBox, { backgroundColor: theme.colors.primaryContainer }]}>
        <Text variant="bodySmall" style={{ color: theme.colors.onPrimaryContainer }}>
          {t('promo.publishNote')}
        </Text>
      </View>

      {error ? <HelperText type="error">{error}</HelperText> : null}

      <Button
        mode="contained"
        loading={saving}
        disabled={saving}
        onPress={handleSubmit}
        style={styles.cta}
      >
        {existing ? t('promo.updateButton') : t('promo.publishButton')}
      </Button>

      <Snackbar visible={Boolean(toast)} onDismiss={() => setToast('')} duration={2200}>
        {toast}
      </Snackbar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16 },
  formGap: { gap: spacing.sm },
  twoCols: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flexOne: { flexBasis: 145, flexGrow: 1, flexShrink: 1 },
  stepperRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  qtyText: { minWidth: 44, flexShrink: 1, textAlign: 'center', fontWeight: '700' },
  noteBox: { padding: spacing.md, borderRadius: 12 },
  cta: { borderRadius: 14, paddingVertical: 4 },
});

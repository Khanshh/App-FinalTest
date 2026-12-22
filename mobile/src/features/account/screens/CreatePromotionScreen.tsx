import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Button,
  Card,
  Dialog,
  Divider,
  HelperText,
  Icon,
  IconButton,
  Portal,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';

import { FeedbackState } from '@/components/FeedbackState';
import { Screen } from '@/components/Screen';
import { useSession } from '@/features/auth/SessionProvider';
import { useOptionalOwner } from '@/features/owner/OwnerProvider';
import { fontFamily, radius, spacing, useDesignColors } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import { createOwnerPromotion, updateOwnerPromotion } from '../api';
import { CalendarDatePicker, formatViDate, toIsoDate } from '../components/CalendarDatePicker';
import type { DiscountType, OwnerPromotion, PromotionStatus } from '../types';
import { ownerPromotionsKey, useOwnerPromotions } from '../useOwnerPromotions';

const TIME_WINDOW_PRESETS = [
  '06:00 – 10:00',
  '10:00 – 17:00',
  '17:00 – 22:00',
  'Cả ngày (06:00 – 22:00)',
];

function defaultDateRange(): { start: string; end: string } {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14);
  return { start: toIsoDate(now), end: toIsoDate(end) };
}

export function CreatePromotionScreen() {
  const { t } = useAccount();
  const { session } = useSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const query = useOwnerPromotions();
  if (!session) return <Screen><FeedbackState kind="empty" icon="ticket-percent-outline" message={t('promo.loginToManage')} /></Screen>;
  const existing = query.data?.items.find((item) => item.id === id);
  if (id && !existing) {
    return (
      <Screen>
        {query.isPending ? (
          <FeedbackState kind="loading" />
        ) : query.isError ? (
          <FeedbackState kind="error" message={query.error.message} onRetry={() => void query.refetch()} />
        ) : (
          <FeedbackState kind="empty" icon="ticket-percent-outline" message={t('promo.notFound')} />
        )}
      </Screen>
    );
  }
  return <PromotionForm key={`${session.userId}:${id ?? ''}`} existing={existing} />;
}

interface SelectOption {
  label: string;
  subtitle?: string;
  value: string;
}

function PickerDialog({
  visible,
  title,
  options,
  selectedValue,
  closeLabel,
  onSelect,
  onDismiss,
}: {
  visible: boolean;
  title: string;
  options: SelectOption[];
  selectedValue: string;
  closeLabel: string;
  onSelect: (value: string) => void;
  onDismiss: () => void;
}) {
  const colors = useDesignColors();
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} style={[styles.dialog, { backgroundColor: colors.raised }]}>
        <Dialog.Title style={[styles.dialogTitle, { color: colors.ink }]}>{title}</Dialog.Title>
        <Dialog.ScrollArea style={styles.dialogScroll}>
          <ScrollView>
            {options.map((opt, idx) => {
              const selected = opt.value === selectedValue;
              return (
                <View key={`${opt.value}-${idx}`}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      onSelect(opt.value);
                      onDismiss();
                    }}
                    style={({ pressed }) => [
                      styles.optionRow,
                      selected && { backgroundColor: colors.accentSoft },
                      pressed && { opacity: 0.75 },
                    ]}
                  >
                    <View style={styles.optionTextWrap}>
                      <Text
                        style={[
                          styles.optionLabel,
                          { color: selected ? colors.accent : colors.ink },
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {opt.subtitle ? (
                        <Text style={[styles.optionSub, { color: colors.muted }]}>{opt.subtitle}</Text>
                      ) : null}
                    </View>
                    {selected ? <Icon source="check-circle" size={20} color={colors.accent} /> : null}
                  </Pressable>
                  {idx < options.length - 1 ? <Divider style={{ backgroundColor: colors.line }} /> : null}
                </View>
              );
            })}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss} textColor={colors.muted}>
            {closeLabel}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

function SelectRow({
  label,
  value,
  placeholder,
  icon,
  onPress,
}: {
  label: string;
  value: string;
  placeholder: string;
  icon: string;
  onPress: () => void;
}) {
  const colors = useDesignColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.selectRow,
        { backgroundColor: colors.surface, borderColor: colors.line },
        pressed && { opacity: 0.8 },
      ]}
    >
      <View style={[styles.selectIconBox, { backgroundColor: colors.accentSoft }]}>
        <Icon source={icon} size={18} color={colors.accent} />
      </View>
      <View style={styles.selectBody}>
        <Text style={[styles.selectLabel, { color: colors.muted }]}>{label}</Text>
        <Text
          style={[styles.selectValue, { color: value ? colors.ink : colors.faint }]}
          numberOfLines={1}
        >
          {value || placeholder}
        </Text>
      </View>
      <Icon source="chevron-down" size={20} color={colors.muted} />
    </Pressable>
  );
}

function PromotionForm({ existing }: { existing?: OwnerPromotion }) {
  const router = useRouter();
  const colors = useDesignColors();
  const { t } = useAccount();
  const { session } = useSession();
  const ownerCtx = useOptionalOwner();
  const client = useQueryClient();

  const venues = useMemo(() => ownerCtx?.venues ?? [], [ownerCtx?.venues]);
  const defaults = useMemo(() => defaultDateRange(), []);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [discountType, setDiscountType] = useState<DiscountType>(existing?.discountType ?? 'PERCENT');
  const [discountValue, setDiscountValue] = useState(existing?.discountValue ?? '');
  const [minOrderVnd, setMinOrderVnd] = useState(existing?.minOrderVnd ?? '');
  const [venueName, setVenueName] = useState(existing?.venueName ?? venues[0]?.name ?? '');
  const [courtScope, setCourtScope] = useState(
    existing?.courtScope ?? (venues[0] ? `Tất cả ${venues[0].activeCourtCount} sân` : 'Tất cả sân'),
  );
  const [timeWindow, setTimeWindow] = useState(existing?.timeWindow ?? TIME_WINDOW_PRESETS[0]);
  const [totalQuantity, setTotalQuantity] = useState(existing?.totalQuantity ?? 100);
  const [perCustomerLimit, setPerCustomerLimit] = useState(existing?.perCustomerLimit ?? 1);
  const [startDate, setStartDate] = useState(existing?.startDate ?? defaults.start);
  const [endDate, setEndDate] = useState(existing?.endDate ?? defaults.end);
  const [status, setStatus] = useState<PromotionStatus>(existing?.status ?? 'ACTIVE');

  const [venuePickerOpen, setVenuePickerOpen] = useState(false);
  const [courtPickerOpen, setCourtPickerOpen] = useState(false);
  const [timePickerOpen, setTimePickerOpen] = useState(false);
  const [datePickerTarget, setDatePickerTarget] = useState<'start' | 'end' | null>(null);
  const [customVenueMode, setCustomVenueMode] = useState(false);
  const [customTimeMode, setCustomTimeMode] = useState(false);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  // Apply the same defaults before painting a newly loaded venue in the form.
  if (!existing && !venueName && venues.length > 0) {
    const first = venues[0];
    const scope = `Tất cả ${first.activeCourtCount} sân`;
    if (first.name !== venueName || scope !== courtScope) {
      setVenueName(first.name);
      setCourtScope(scope);
    }
  }

  const selectedVenue = useMemo(
    () => venues.find((v) => v.name === venueName) ?? venues[0],
    [venues, venueName],
  );

  const venueOptions = useMemo<SelectOption[]>(() => {
    const list: SelectOption[] = venues.map((v) => ({
      label: v.name,
      subtitle: `${v.activeCourtCount} sân · ${String(v.openingHour).padStart(2, '0')}:00 – ${String(v.closingHour).padStart(2, '0')}:00`,
      value: v.name,
    }));
    list.push({
      label: t('promo.customVenue'),
      subtitle: t('promo.manualInputSub'),
      value: '__CUSTOM__',
    });
    return list;
  }, [venues, t]);

  const courtOptions = useMemo<SelectOption[]>(() => {
    const count = selectedVenue?.activeCourtCount ?? 4;
    const opts: SelectOption[] = [
      { label: `Tất cả ${count} sân`, subtitle: 'Áp dụng toàn bộ sân của cơ sở', value: `Tất cả ${count} sân` },
    ];
    for (let i = 1; i <= Math.min(count, 12); i += 1) {
      opts.push({ label: `Sân ${i}`, value: `Sân ${i}` });
    }
    return opts;
  }, [selectedVenue]);

  const timeOptions = useMemo<SelectOption[]>(() => [
    ...TIME_WINDOW_PRESETS.map((item) => ({ label: item, value: item })),
    { label: t('promo.customTime'), subtitle: '05:30 – 09:00', value: '__CUSTOM__' },
  ], [t]);

  async function handleSubmit(overrideStatus?: PromotionStatus) {
    if (!session || saving) return;
    const numericDiscount = Number(discountValue);
    const numericMin = Number(minOrderVnd || '0');
    const numericLimit = Number(perCustomerLimit || 1);
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    const finalStatus = overrideStatus ?? status;

    if (
      !title.trim() ||
      !venueName.trim() ||
      !courtScope.trim() ||
      !timeWindow.trim() ||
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
        status: finalStatus,
      };
      if (existing) {
        await updateOwnerPromotion(session.accessToken, existing.id, payload);
        setToast(t('promo.updatedToast'));
      } else {
        await createOwnerPromotion(session.accessToken, payload);
        setToast(t('promo.createdToast'));
      }
      void client.invalidateQueries({ queryKey: ownerPromotionsKey(session.userId) });
      void client.invalidateQueries({ queryKey: ['customer-promotions'] });
      setTimeout(() => router.back(), 400);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
      setSaving(false);
    }
  }

  return (
    <Screen>
      <Text style={[styles.sectionLabel, { color: colors.muted }]}>
        {t('promo.sectionInfo').toUpperCase()}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
      >
        <Card.Content style={styles.formGap}>
          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: colors.surface }]}
            label={t('promo.nameLabel')}
            placeholder="Giảm 20% khung giờ sáng"
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: colors.surface }]}
            label={t('promo.descLabel')}
            placeholder="Áp dụng các ngày trong tuần..."
            value={description}
            onChangeText={setDescription}
            multiline
          />

          <View style={[styles.toggleBar, { backgroundColor: colors.surface }]}>
            {([
              { value: 'PERCENT', label: t('promo.typePercent') },
              { value: 'FIXED', label: t('promo.typeFixed') },
            ] as { value: DiscountType; label: string }[]).map((item) => {
              const active = discountType === item.value;
              return (
                <Pressable
                  key={item.value}
                  accessibilityRole="button"
                  onPress={() => setDiscountType(item.value)}
                  style={[
                    styles.toggleItem,
                    active && { backgroundColor: colors.raised, borderColor: colors.accent, borderWidth: 1 },
                  ]}
                >
                  <Text
                    style={[
                      styles.toggleText,
                      { color: active ? colors.accent : colors.muted },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.twoCols}>
            <TextInput
              mode="flat"
              underlineColor="transparent"
              activeUnderlineColor="transparent"
              label={t('promo.discountValue')}
              placeholder={discountType === 'PERCENT' ? '20' : '50000'}
              value={discountValue}
              onChangeText={setDiscountValue}
              keyboardType="number-pad"
              right={<TextInput.Affix text={discountType === 'PERCENT' ? '%' : 'đ'} />}
              style={[styles.softInput, styles.flexOne, { backgroundColor: colors.surface }]}
            />
            <TextInput
              mode="flat"
              underlineColor="transparent"
              activeUnderlineColor="transparent"
              label={t('promo.minOrder')}
              placeholder="150000"
              value={minOrderVnd}
              onChangeText={setMinOrderVnd}
              keyboardType="number-pad"
              right={<TextInput.Affix text="đ" />}
              style={[styles.softInput, styles.flexOne, { backgroundColor: colors.surface }]}
            />
          </View>
        </Card.Content>
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.muted }]}>
        {t('promo.sectionScope').toUpperCase()}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
      >
        <Card.Content style={styles.formGap}>
          <SelectRow
            label={t('promo.venue')}
            value={venueName}
            placeholder={t('promo.selectVenue')}
            icon="storefront-outline"
            onPress={() => setVenuePickerOpen(true)}
          />
          {customVenueMode ? (
            <TextInput
              mode="flat"
              underlineColor="transparent"
              activeUnderlineColor="transparent"
              style={[styles.softInput, { backgroundColor: colors.surface }]}
              label={t('promo.venue')}
              value={venueName}
              onChangeText={setVenueName}
            />
          ) : null}

          <SelectRow
            label={t('promo.courts')}
            value={courtScope}
            placeholder={t('promo.selectCourts')}
            icon="badminton"
            onPress={() => setCourtPickerOpen(true)}
          />

          <SelectRow
            label={t('promo.timeWindow')}
            value={timeWindow}
            placeholder={t('promo.selectTime')}
            icon="clock-outline"
            onPress={() => setTimePickerOpen(true)}
          />
          {customTimeMode ? (
            <TextInput
              mode="flat"
              underlineColor="transparent"
              activeUnderlineColor="transparent"
              style={[styles.softInput, { backgroundColor: colors.surface }]}
              label={t('promo.timeWindow')}
              value={timeWindow}
              onChangeText={setTimeWindow}
            />
          ) : null}
        </Card.Content>
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.muted }]}>
        {t('promo.sectionLimit').toUpperCase()}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
      >
        <Card.Content style={styles.formGap}>
          <View style={styles.stepperRow}>
            <View>
              <Text style={[styles.rowTitle, { color: colors.ink }]}>{t('promo.quantity')}</Text>
              <Text style={[styles.rowSub, { color: colors.muted }]}>{t('promo.totalUsesSub')}</Text>
            </View>
            <View style={styles.stepperControls}>
              <IconButton
                icon="minus"
                mode="outlined"
                size={18}
                onPress={() => setTotalQuantity((q) => Math.max(1, q - 10))}
              />
              <Text style={[styles.qtyText, { color: colors.ink }]}>{totalQuantity}</Text>
              <IconButton
                icon="plus"
                mode="outlined"
                size={18}
                onPress={() => setTotalQuantity((q) => q + 10)}
              />
            </View>
          </View>

          <Divider style={{ backgroundColor: colors.line }} />

          <View style={styles.stepperRow}>
            <View>
              <Text style={[styles.rowTitle, { color: colors.ink }]}>{t('promo.perCustomer')}</Text>
              <Text style={[styles.rowSub, { color: colors.muted }]}>{t('promo.perCustomerSub')}</Text>
            </View>
            <View style={styles.stepperControls}>
              <IconButton
                icon="minus"
                mode="outlined"
                size={18}
                onPress={() => setPerCustomerLimit((n) => Math.max(1, n - 1))}
              />
              <Text style={[styles.qtyText, { color: colors.ink }]}>{perCustomerLimit} {t('promo.usesUnit')}</Text>
              <IconButton
                icon="plus"
                mode="outlined"
                size={18}
                onPress={() => setPerCustomerLimit((n) => n + 1)}
              />
            </View>
          </View>

          <Divider style={{ backgroundColor: colors.line }} />

          <View style={styles.twoCols}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setDatePickerTarget('start')}
              style={({ pressed }) => [
                styles.dateBox,
                styles.flexOne,
                { backgroundColor: colors.surface, borderColor: colors.line },
                pressed && { opacity: 0.8 },
              ]}
            >
              <View style={styles.dateBoxTop}>
                <Icon source="calendar-month-outline" size={16} color={colors.accent} />
                <Text style={[styles.selectLabel, { color: colors.muted }]}>{t('promo.startDate')}</Text>
              </View>
              <Text style={[styles.dateBoxValue, { color: colors.ink }]}>
                {formatViDate(startDate) || t('date.select')}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => setDatePickerTarget('end')}
              style={({ pressed }) => [
                styles.dateBox,
                styles.flexOne,
                { backgroundColor: colors.surface, borderColor: colors.line },
                pressed && { opacity: 0.8 },
              ]}
            >
              <View style={styles.dateBoxTop}>
                <Icon source="calendar-month-outline" size={16} color={colors.accent} />
                <Text style={[styles.selectLabel, { color: colors.muted }]}>{t('promo.endDate')}</Text>
              </View>
              <Text style={[styles.dateBoxValue, { color: colors.ink }]}>
                {formatViDate(endDate) || t('date.select')}
              </Text>
            </Pressable>
          </View>

          <View style={[styles.toggleBar, { backgroundColor: colors.surface }]}>
            {([
              { value: 'ACTIVE', label: t('promo.tabActive') },
              { value: 'UPCOMING', label: t('promo.tabUpcoming') },
              { value: 'DRAFT', label: t('promo.tabDraft') },
            ] as { value: PromotionStatus; label: string }[]).map((item) => {
              const active = status === item.value;
              return (
                <Pressable
                  key={item.value}
                  accessibilityRole="button"
                  onPress={() => setStatus(item.value)}
                  style={[
                    styles.toggleItem,
                    active && { backgroundColor: colors.raised, borderColor: colors.accent, borderWidth: 1 },
                  ]}
                >
                  <Text
                    style={[
                      styles.toggleText,
                      { color: active ? colors.accent : colors.muted },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card.Content>
      </Card>

      <View style={[styles.noteBox, { backgroundColor: colors.accentSoft }]}>
        <Icon source="information-outline" size={18} color={colors.accent} />
        <Text style={[styles.noteText, { color: colors.ink }]}>
          {t('promo.publishNote')}
        </Text>
      </View>

      {error ? <HelperText type="error">{error}</HelperText> : null}

      <View style={styles.footerActions}>
        <Button
          mode="outlined"
          disabled={saving}
          onPress={() => void handleSubmit('DRAFT')}
          style={[styles.draftBtn, { borderColor: colors.line }]}
          textColor={colors.ink}
        >
          {t('promo.tabDraft')}
        </Button>
        <Button
          mode="contained"
          loading={saving}
          disabled={saving}
          onPress={() => void handleSubmit()}
          style={[styles.cta, { backgroundColor: colors.accent }]}
          textColor={colors.onAccent}
        >
          {existing ? t('promo.updateButton') : t('promo.publishButton')}
        </Button>
      </View>

      <PickerDialog
        visible={venuePickerOpen}
        title={t('promo.selectVenue')}
        options={venueOptions}
        selectedValue={venueName}
        closeLabel={t('common.close')}
        onDismiss={() => setVenuePickerOpen(false)}
        onSelect={(val) => {
          if (val === '__CUSTOM__') {
            setCustomVenueMode(true);
            setVenueName('');
          } else {
            setCustomVenueMode(false);
            setVenueName(val);
            const matched = venues.find((v) => v.name === val);
            if (matched) {
              setCourtScope(`Tất cả ${matched.activeCourtCount} sân`);
            }
          }
        }}
      />

      <PickerDialog
        visible={courtPickerOpen}
        title={t('promo.selectCourts')}
        options={courtOptions}
        selectedValue={courtScope}
        closeLabel={t('common.close')}
        onDismiss={() => setCourtPickerOpen(false)}
        onSelect={setCourtScope}
      />

      <PickerDialog
        visible={timePickerOpen}
        title={t('promo.selectTime')}
        options={timeOptions}
        selectedValue={timeWindow}
        closeLabel={t('common.close')}
        onDismiss={() => setTimePickerOpen(false)}
        onSelect={(val) => {
          if (val === '__CUSTOM__') {
            setCustomTimeMode(true);
          } else {
            setCustomTimeMode(false);
            setTimeWindow(val);
          }
        }}
      />

      <CalendarDatePicker
        visible={datePickerTarget !== null}
        title={datePickerTarget === 'start' ? t('date.selectStart') : t('date.selectEnd')}
        value={datePickerTarget === 'start' ? startDate : endDate}
        minDateIso={datePickerTarget === 'end' ? startDate : undefined}
        onDismiss={() => setDatePickerTarget(null)}
        onSelect={(iso) => {
          if (datePickerTarget === 'start') {
            setStartDate(iso);
            if (endDate && endDate < iso) {
              setEndDate(iso);
            }
          } else if (datePickerTarget === 'end') {
            setEndDate(iso);
          }
        }}
      />

      <Snackbar visible={Boolean(toast)} onDismiss={() => setToast('')} duration={2200}>
        {toast}
      </Snackbar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    letterSpacing: 0.8,
    marginTop: spacing.xs,
  },
  card: { borderRadius: radius.photo },
  formGap: { gap: 14 },
  softInput: {
    borderRadius: 12,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    overflow: 'hidden',
  },
  toggleBar: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  toggleItem: {
    minHeight: 48,
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleText: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
  },
  twoCols: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flexOne: { flexBasis: 140, flexGrow: 1, flexShrink: 1 },
  selectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  selectIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectBody: { flex: 1, minWidth: 0, gap: 2 },
  selectLabel: {
    fontFamily: fontFamily.medium,
    fontSize: 12,
  },
  selectValue: {
    fontFamily: fontFamily.semibold,
    fontSize: 15,
  },
  stepperRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  rowTitle: { fontFamily: fontFamily.semibold, fontSize: 14 },
  rowSub: { fontFamily: fontFamily.regular, fontSize: 13 },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  qtyText: { minWidth: 54, textAlign: 'center', fontFamily: fontFamily.semibold, fontSize: 14 },
  dateBox: {
    borderRadius: radius.control,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 12,
    gap: 4,
  },
  dateBoxTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dateBoxValue: { fontFamily: fontFamily.semibold, fontSize: 14 },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radius.control,
  },
  noteText: { flex: 1, fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21 },
  footerActions: { flexWrap: 'wrap', flexDirection: 'row', gap: spacing.sm },
  draftBtn: { minHeight: 52, borderRadius: radius.control, justifyContent: 'center' },
  cta: { flexBasis: 156, flexGrow: 1, minHeight: 52, justifyContent: 'center', borderRadius: radius.control, paddingVertical: 4 },
  dialog: { borderRadius: 20 },
  dialogTitle: { fontFamily: fontFamily.semibold, fontSize: 20 },
  dialogScroll: { maxHeight: 340, paddingHorizontal: 0 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 20,
    gap: 12,
  },
  optionTextWrap: { flex: 1, gap: 2 },
  optionLabel: { fontFamily: fontFamily.semibold, fontSize: 14 },
  optionSub: { fontFamily: fontFamily.regular, fontSize: 12 },
});

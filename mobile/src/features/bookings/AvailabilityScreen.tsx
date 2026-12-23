import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { NetCrossing, PerfectLine } from '@/components/rally/CourtLines';
import { buzz, useQuiet } from '@/components/rally/Flight';
import { type LayoutRectangle, ScrollView, StyleSheet, View } from 'react-native';
import { MotionPressable as Pressable } from '@/components/Motion';
import { Button, Dialog, IconButton, Portal, Text } from 'react-native-paper';
import { DatePickerModal } from 'react-native-paper-dates';

import { FeedbackState } from '@/components/FeedbackState';
import { Screen } from '@/components/Screen';
import { ScreenActionBar } from '@/components/ScreenActionBar';
import { fetchVenueDetail } from '@/features/venues/api';
import { formatVnd } from '@/features/venues/searchLogic';
import type { VenueDetail } from '@/features/venues/types';
import { detailHeading, fontFamily, fontSize, iconSize, radius, spacing, touchTarget, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { bookingsApi, type AvailabilitySlot } from './api';

const zone = 'Asia/Ho_Chi_Minh';
const dateKey = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
});
const dayLabel = new Intl.DateTimeFormat('vi-VN', {
  timeZone: zone, weekday: 'short', day: '2-digit', month: '2-digit',
});
const timeLabel = new Intl.DateTimeFormat('vi-VN', {
  timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const visibleDateCount = 6;
const dateRowMinWidth = visibleDateCount * touchTarget + (visibleDateCount - 1) * spacing.sm;

function followingDay(day: string, offset: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
}

function slotTime(timestamp: string) {
  return timeLabel.format(new Date(timestamp));
}

function leaveSchedule(venueId?: string) {
  if (router.canGoBack()) router.back();
  else if (venueId) router.replace({ pathname: '/venues/[id]', params: { id: venueId } });
  else router.replace('/venues');
}

export function AvailabilityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const venue = useQuery({
    queryKey: ['venue', id],
    queryFn: ({ signal }) => fetchVenueDetail(id, signal),
    enabled: Boolean(id),
  });

  if (id && venue.isSuccess && venue.data.courts.length) {
    return <CourtSchedule key={venue.data.id} venue={venue.data} />;
  }
  return (
    <Screen safeTop>
      <View style={styles.headerRow}>
        <IconButton icon="arrow-left" size={iconSize.regular} style={styles.headerIcon}
          accessibilityLabel="Quay lại" onPress={() => leaveSchedule(id)} />
        <Text variant="titleMedium" style={styles.copy}>Chọn khung giờ</Text>
      </View>
      {!id ? <FeedbackState kind="error" message="Không xác định được cơ sở." /> : null}
      {id && venue.isPending ? <FeedbackState kind="loading" /> : null}
      {venue.isError ? (
        <FeedbackState kind="error" message={venue.error.message} onRetry={() => void venue.refetch()} />
      ) : null}
      {venue.isSuccess ? (
        <FeedbackState kind="empty" message="Cơ sở chưa có sân nhận đặt trên hệ thống." />
      ) : null}
    </Screen>
  );
}

function CourtSchedule({ venue }: { venue: VenueDetail }) {
  const colors = useDesignColors();
  const { contentWidth, effectiveContentWidth, compact } = usePageLayout();
  const scrollDates = compact || contentWidth < dateRowMinWidth;
  const slotWidth = effectiveContentWidth < 220 ? '100%' : compact ? '47%' : '31.5%';
  const today = dateKey.format(new Date());
  const [courtId, setCourtId] = useState(venue.courts[0].id);
  const { date: requested } = useLocalSearchParams<{ date?: string }>();
  const initial = requested && /^\d{4}-\d{2}-\d{2}$/.test(requested)
    && requested >= today && Number.isFinite(Date.parse(requested))
    && dateKey.format(new Date(requested)) === requested ? requested : today;
  const [date, setDate] = useState(initial);
  const [firstDate, setFirstDate] = useState(today);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const quiet = useQuiet();
  const [tiles, setTiles] = useState<Record<string, LayoutRectangle>>({});
  const [obstruction, setObstruction] = useState<string>();
  const [changed, setChanged] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [checkingSelection, setCheckingSelection] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const court = venue.courts.find(item => item.id === courtId) ?? venue.courts[0];
  const day = date < today ? today : date;
  const firstVisibleDay = firstDate < today ? today : firstDate;
  const hourlyRate = `${formatVnd(court.hourlyPriceVnd)}/giờ`;

  const availability = useQuery({
    queryKey: ['court-availability', court.id, day],
    queryFn: ({ signal }) => bookingsApi.availability(court.id, day, signal),
  });
  const slots = availability.data?.slots ?? [];
  const picked = slots.filter(slot => slot.available && selected.includes(slot.startAt));
  const first = picked[0];
  const last = picked.at(-1);
  const ready = picked.length > 0 && picked.length === selected.length && !availability.isError;

  function clearSelection() {
    setSelected([]);
    setNotice('');
    setObstruction(undefined);
    setChanged(false);
    setShowReview(false);
  }

  function selectDate(nextDay: string) {
    if (!quiet) buzz();
    if (nextDay !== day) setTiles({});
    setDate(nextDay);
    clearSelection();
  }

  function chooseCalendarDay(value?: Date) {
    setCalendarOpen(false);
    if (!value) return;
    // The picker returns a date in the device's local calendar.
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const number = String(value.getDate()).padStart(2, '0');
    const nextDay = `${value.getFullYear()}-${month}-${number}`;
    setFirstDate(nextDay);
    selectDate(nextDay);
  }

  function pickSlot(slot: AvailabilitySlot, index: number) {
    setNotice('');
    setObstruction(undefined);
    setChanged(false);
    if (!quiet && (!ready || selected.includes(slot.startAt))) buzz();
    if (selected.includes(slot.startAt)) {
      setSelected(picked.filter(item => item.startAt < slot.startAt).map(item => item.startAt));
      return;
    }
    if (!ready || !first || !last) {
      setSelected([slot.startAt]);
      return;
    }

    const start = Math.min(index, slots.indexOf(first));
    const end = Math.max(index, slots.indexOf(last));
    const range = slots.slice(start, end + 1);
    const blocked = range.find(item => !item.available);
    if (blocked) {
      setObstruction(blocked.startAt);
      if (!quiet) buzz('warn');
      setNotice('Chỉ có thể chọn các khung giờ trống liền nhau.');
      return;
    }
    if (!quiet) buzz();
    setSelected(range.map(item => item.startAt));
  }

  async function review() {
    setCheckingSelection(true);
    try {
      const result = await availability.refetch();
      if (result.isError) return;
      const availableStarts = new Set(result.data?.slots.filter(slot => slot.available).map(slot => slot.startAt));
      if (!selected.every(start => availableStarts.has(start))) {
        setChanged(true);
        if (!quiet) buzz('warn');
        setSelected([]);
        setNotice('Lịch trống vừa thay đổi. Hãy chọn lại khung giờ.');
        return;
      }
      if (!quiet) buzz('hit');
      setShowReview(true);
    } finally {
      setCheckingSelection(false);
    }
  }

  const dateTiles = Array.from({ length: visibleDateCount }, (_, index) => {
    const dayDate = followingDay(firstVisibleDay, index);
    const key = dateKey.format(dayDate);
    const active = key === day;
    const textColor = active ? colors.onAccent : colors.ink;
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={dayLabel.format(dayDate)}
        accessibilityState={{ selected: active, disabled: checkingSelection }}
        disabled={checkingSelection}
        onPress={() => selectDate(key)}
        style={[styles.date, !scrollDates && styles.dateFill,
          { backgroundColor: active ? colors.ink : colors.surface }]}
      >
        <Text style={[styles.dateDay, { color: active ? textColor : colors.muted }]}>{weekdays[dayDate.getUTCDay()]}</Text>
        <Text style={[styles.dateNumber, { color: textColor }]}>{key.slice(8)}</Text>
      </Pressable>
    );
  });

  return (
    <Screen safeTop spacing={12} footer={
      <ScreenActionBar
        label="Tiếp tục"
        disabled={!ready || checkingSelection || availability.isFetching}
        loading={checkingSelection}
        onPress={() => void review()}
        summary={
          <View>
            <Text style={[styles.caption, { color: colors.muted }]}>
              {ready && first && last
                ? `${picked.length} khung · ${slotTime(first.startAt)} – ${slotTime(last.endAt)}`
                : 'Chưa chọn khung giờ'}
            </Text>
            <Text style={[styles.rate, { color: colors.ink }]}>{hourlyRate}</Text>
          </View>
        }
      />
    }>
      <View style={styles.headerRow}>
        <IconButton
          icon="arrow-left"
          size={iconSize.regular}
          style={styles.headerIcon}
          iconColor={colors.ink}
          containerColor={colors.surface}
          accessibilityLabel="Quay lại chi tiết sân"
          onPress={() => leaveSchedule(venue.id)}
        />
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>{venue.name}</Text>
          <Text style={[styles.caption, { color: colors.muted }]}>{court.name}</Text>
        </View>
        <IconButton
          icon="calendar-month-outline"
          size={iconSize.regular}
          style={styles.headerIcon}
          iconColor={colors.ink}
          containerColor={colors.surface}
          accessibilityLabel="Mở lịch chọn ngày"
          disabled={checkingSelection}
          onPress={() => setCalendarOpen(true)}
        />
      </View>
      {scrollDates ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dates}>
          {dateTiles}
        </ScrollView>
      ) : (
        <View style={styles.dates}>{dateTiles}</View>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.courts}>
        {venue.courts.map(item => {
          const active = item.id === court.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active, disabled: checkingSelection }}
              disabled={checkingSelection}
              onPress={() => { setCourtId(item.id); clearSelection(); }}
              style={[styles.court, { maxWidth: contentWidth, backgroundColor: active ? colors.accent : colors.surface }]}
            >
              <Text style={[styles.courtLabel, { color: active ? colors.onAccent : colors.ink }]}>{item.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.legend}>
        {[
          { label: 'Còn trống', color: colors.raised },
          { label: 'Đang chọn', color: colors.accent },
          { label: 'Không khả dụng', color: colors.surface },
        ].map(({ label, color }) => (
          <View key={label} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: color, borderColor: colors.line }]} />
            <Text style={[styles.legendLabel, { color: colors.muted }]}>{label}</Text>
          </View>
        ))}
      </View>
      {availability.isPending ? <FeedbackState kind="loading" message="Đang tải lịch trống…" /> : null}
      {availability.isError ? (
        <FeedbackState kind="error" message="Không tải được lịch trống." onRetry={() => void availability.refetch()} />
      ) : null}
      {availability.isSuccess && !slots.some(slot => slot.available) ? (
        <FeedbackState kind="empty" message="Sân này không còn khung trống trong ngày đã chọn." />
      ) : null}
      {changed && <NetCrossing failed />}
      {notice ? <Text accessibilityLiveRegion="polite" style={{ color: colors.danger }}>{notice}</Text> : null}
      {!availability.isError ? (
        <View style={styles.slots}>
          {slots.map((slot, index) => {
            const active = slot.available && selected.includes(slot.startAt);
            const label = `${slotTime(slot.startAt)} – ${slotTime(slot.endAt)}`;
            const unavailableLabel = Date.parse(slot.startAt) <= availability.dataUpdatedAt ? 'Đã qua' : 'Đã đặt';
            return (
              <Pressable
                key={slot.startAt}
                onLayout={quiet ? undefined : ({ nativeEvent: { layout } }) => {
                  setTiles(previous => {
                    const before = previous[slot.startAt];
                    if (before && before.x === layout.x && before.y === layout.y &&
                        before.width === layout.width && before.height === layout.height) return previous;
                    return { ...previous, [slot.startAt]: layout };
                  });
                }}
                accessibilityRole="button"
                accessibilityLabel={`${label}, ${slot.available ? 'còn trống' : 'không khả dụng'}`}
                accessibilityState={{ selected: active, disabled: !slot.available || checkingSelection }}
                disabled={!slot.available || checkingSelection}
                onPress={() => pickSlot(slot, index)}
                style={[
                  styles.slot,
                  {
                    width: slotWidth,
                    backgroundColor: active ? colors.accent : slot.available ? colors.raised : colors.surface,
                    borderColor: active ? colors.accent : colors.line,
                  },
                ]}
              >
                <Text style={[styles.slotTime, !slot.available && styles.unavailable, { color: active ? colors.onAccent : slot.available ? colors.ink : colors.muted }]}>
                  {active ? '✓ ' : ''}{slotTime(slot.startAt)}
                </Text>
                <Text style={[styles.slotCaption, { color: active ? colors.onAccent : colors.muted }]}>
                  {slot.available ? hourlyRate : unavailableLabel}
                </Text>
              </Pressable>
            );
          })}
          <PerfectLine tiles={tiles} selection={selected} obstruction={obstruction} />
        </View>
      ) : null}

      {calendarOpen ? (
        <DatePickerModal
          locale="vi"
          mode="single"
          label="Chọn ngày chơi"
          withDateFormatInLabel={false}
          placeholder="DD/MM/YYYY"
          date={new Date(`${day}T12:00:00`)}
          validRange={{ startDate: new Date(`${today}T00:00:00`) }}
          visible
          onDismiss={() => setCalendarOpen(false)}
          onConfirm={({ date: value }) => chooseCalendarDay(value)}
        />
      ) : null}

      <Portal>
        <Dialog visible={showReview} onDismiss={() => setShowReview(false)}>
          <Dialog.Title>Xem lại khung giờ</Dialog.Title>
          <Dialog.ScrollArea style={{ paddingHorizontal: 0 }}><ScrollView contentContainerStyle={styles.dialog}>
            <NetCrossing />
            <Text variant="titleMedium">{venue.name} · {court.name}</Text>
            <Text>{dayLabel.format(followingDay(day, 0))}</Text>
            {ready && first && last ? (
              <Text>{slotTime(first.startAt)} – {slotTime(last.endAt)}</Text>
            ) : (
              <Text style={{ color: colors.ink }}>Lịch trống đã thay đổi. Hãy chọn lại khung giờ.</Text>
            )}
            <Text>Giá sân: {hourlyRate}</Text>
            <Text style={{ color: colors.muted }}>Khung giờ chưa được giữ chỗ.</Text>
          </ScrollView></Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setShowReview(false)}>Đóng</Button>
            {ready && first && last ? (
              <Button onPress={() => {
                setShowReview(false);
                router.push({
                  pathname: '/booking/confirm',
                  params: { courtId: court.id, startsAt: first.startAt, endsAt: last.endAt },
                });
              }}>Xác nhận đặt sân</Button>
            ) : null}
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerIcon: { width: touchTarget, height: touchTarget, margin: 0 },
  title: { ...detailHeading },
  copy: { flex: 1, minWidth: 0, gap: spacing.xs },
  caption: { fontSize: fontSize.caption },
  dates: { flexDirection: 'row', gap: spacing.sm },
  date: {
    minWidth: touchTarget, minHeight: 62, alignItems: 'center',
    justifyContent: 'center', gap: spacing.xs, padding: spacing.xs, borderRadius: radius.tile,
  },
  dateFill: { flex: 1 },
  dateDay: { fontSize: fontSize.caption, fontFamily: fontFamily.medium },
  dateNumber: { fontSize: fontSize.heading, fontFamily: fontFamily.semibold },
  courts: { gap: spacing.sm, alignItems: 'center' },
  court: { minHeight: touchTarget, paddingHorizontal: spacing.md, borderRadius: radius.small, justifyContent: 'center' },
  courtLabel: { fontSize: fontSize.body, fontFamily: fontFamily.semibold },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  legendItem: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: spacing.sm, height: spacing.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.small },
  legendLabel: { flexShrink: 1, fontSize: fontSize.caption },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  slot: {
    minHeight: 76, padding: spacing.xs, gap: spacing.xs, alignItems: 'center',
    justifyContent: 'center', borderWidth: 1, borderRadius: radius.tile,
  },
  unavailable: { textDecorationLine: 'line-through' },
  slotTime: { fontVariant: ['tabular-nums'], fontSize: fontSize.heading, fontFamily: fontFamily.semibold },
  slotCaption: { fontSize: fontSize.caption, textAlign: 'center' },
  rate: { fontSize: fontSize.emphasis, fontFamily: fontFamily.semibold },
  dialog: { gap: spacing.sm, padding: spacing.md },
});

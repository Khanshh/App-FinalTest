import { vietnamDateKey } from '@/features/bookings/time';
import { SectionTitle } from '@/components/CourtDetails';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { MotionModal as Modal, MotionPressable } from '@/components/Motion';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Button, Icon, Text, useTheme, type MD3Theme } from 'react-native-paper';
import { detailHeading, fontFamily, radius, touchTarget } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/features/auth/SessionProvider';
import { FeedbackState } from '@/components/FeedbackState';
import { CourtImages } from '../CourtImages';
import { useOwner } from '../OwnerProvider';
import type { OwnerScheduleSlot } from '../types';

const WEEKDAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function buildNextSevenDays(): { iso: string; weekday: string; day: string }[] {
  const today = new Date(vietnamDateKey(new Date()));
  return Array.from({ length: 7 }, (_, offset) => {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() + offset);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return {
      iso: `${yyyy}-${mm}-${dd}`,
      weekday: WEEKDAY_LABELS[d.getUTCDay()],
      day: String(d.getUTCDate()),
    };
  });
}

function formatK(vndStr: string): string {
  const num = Number(vndStr.replace(/[^\d]/g, ''));
  if (!num) return '0k';
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace('.', ',')}tr`;
  }
  return `${Math.round(num / 1000)}k`;
}

export function OwnerVenueScheduleScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { horizontalInset, compact, height } = usePageLayout();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const { venues, loadingVenues, venuesError, reloadVenues, selectedVenueId, setSelectedVenueId, getVenueSchedule } = useOwner();

  const days = useMemo(() => buildNextSevenDays(), []);
  const [selectedDate, setSelectedDate] = useState(days[0].iso);
  const [selectedCourtId, setSelectedCourtId] = useState<string | undefined>(undefined);
  const [selectedSlotTime, setSelectedSlotTime] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const activeVenueId = selectedVenueId || venues[0]?.id;
  const { data: schedule, isFetching: loading, isError, refetch } = useQuery({
    queryKey: ['owner-venue-schedule', session?.userId, activeVenueId, selectedDate, selectedCourtId],
    enabled: Boolean(activeVenueId),
    refetchInterval: 15_000,
    queryFn: () => getVenueSchedule(activeVenueId!, selectedDate, selectedCourtId),
  });

  const currentCourt = schedule?.courts.find(item => item.id === schedule.selectedCourtId);

  useFocusEffect(
    useCallback(() => {
      if (activeVenueId) void refetch({ cancelRefetch: false });
    }, [activeVenueId, refetch]),
  );

  function handleSelectVenue(venueId: string) {
    setSwitcherOpen(false);
    if (venueId !== selectedVenueId) {
      setSelectedVenueId(venueId);
      setSelectedCourtId(undefined);
    }
  }

  function handleSlotPress(slot: OwnerScheduleSlot) {
    setSelectedSlotTime(slot.time);
    if (slot.status === 'BOOKED' && slot.bookingId) {
      router.push({
        pathname: '/owner/bookings/[id]',
        params: { id: slot.bookingId },
      });
    }
  }

  if (!activeVenueId) {
    return (
      <ScrollView style={{ backgroundColor: colors.background }}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: horizontalInset, paddingBottom: insets.bottom }}>
        <Button icon="arrow-left" contentStyle={{ minHeight: touchTarget }} style={{ alignSelf: 'flex-start' }}
          onPress={() => router.back()}>Quay lại</Button>
        {loadingVenues ? <FeedbackState kind="loading" message="Đang tải cơ sở…" />
          : venuesError ? <FeedbackState kind="error" message="Không thể tải cơ sở." />
            : <FeedbackState kind="empty" icon="storefront-outline" message="Chưa có cơ sở để quản lý." />}
        {venuesError && <Button mode="outlined" contentStyle={{ minHeight: touchTarget }} onPress={reloadVenues}>Thử lại</Button>}
      </ScrollView>
    );
  }

  const currentVenue =
    schedule?.venue ?? venues.find((v) => v.id === activeVenueId) ?? venues[0];

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { paddingHorizontal: horizontalInset, paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Icon source="arrow-left" size={20} color={colors.onSurface} />
        </Pressable>

        <Pressable
          onPress={() => setSwitcherOpen(true)}
          style={styles.venueTrigger}
          accessibilityRole="button"
          accessibilityLabel="Chuyển cơ sở"
        >
          <View style={styles.venueTitleRow}>
            <Text style={styles.venueTitle} numberOfLines={2}>
              {currentVenue?.name ?? 'Cơ sở của tôi'}
            </Text>
            <Icon source="chevron-down" size={18} color={colors.onSurface} />
          </View>
          <Text style={styles.venueSubtitle} numberOfLines={2}>
            {currentVenue
              ? `${currentVenue.courtCount} sân · ${currentVenue.district} · ${
                  currentVenue.isActive ? 'Đang hoạt động' : 'Tạm ngưng'
                }`
              : ''}
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingHorizontal: horizontalInset }]} showsVerticalScrollIndicator={false}>
        {isError ? <Text accessibilityRole="alert">Không tải được lịch cơ sở.</Text> : null}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dateStrip}
        >
          {days.map((item) => {
            const active = item.iso === selectedDate;
            return (
              <MotionPressable
                key={item.iso}
                onPress={() => setSelectedDate(item.iso)}
                accessibilityState={{ selected: active }}
                style={[styles.datePill, active && styles.datePillActive]}
                accessibilityRole="button"
              >
                <Text style={[styles.dateWeekday, active && styles.dateTextActive]}>
                  {item.weekday}
                </Text>
                <Text style={[styles.dateDay, active && styles.dateTextActive]}>{item.day}</Text>
              </MotionPressable>
            );
          })}
        </ScrollView>

        <SectionTitle>Lịch theo sân</SectionTitle>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.courtTabs}
        >
          {(schedule?.courts ?? []).map((court) => {
            const active = court.id === (schedule?.selectedCourtId ?? selectedCourtId);
            return (
              <MotionPressable
                key={court.id}
                onPress={() => setSelectedCourtId(court.id)}
                accessibilityState={{ selected: active }}
                style={[styles.courtTab, active && styles.courtTabActive]}
                accessibilityRole="button"
              >
                <Text style={[styles.courtTabText, active && styles.courtTabTextActive]}>
                  {court.name}
                </Text>
              </MotionPressable>
            );
          })}
        </ScrollView>

        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.outlineVariant }]} />
            <Text style={styles.legendText}>Còn trống</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.primary }]} />
            <Text style={styles.legendText}>Đã đặt</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.onSurface }]} />
            <Text style={styles.legendText}>Đang chọn</Text>
          </View>
        </View>

        {loading && !schedule ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <View style={styles.slotGrid}>
            {(schedule?.slots ?? []).map((slot) => {
              const isBooked = slot.status === 'BOOKED';
              const isSelected = selectedSlotTime === slot.time && isBooked;
              return (
                <MotionPressable
                  key={slot.time}
                  disabled={!isBooked || !slot.bookingId}
                  onPress={() => handleSlotPress(slot)}
                  style={[
                    styles.slotTile,
                    compact && styles.compactTile,
                    isBooked && styles.slotTileBooked,
                    isSelected && styles.slotTileSelected,
                  ]}
                  accessibilityLabel={slot.time + (isBooked ? ' · Đã đặt · ' + (slot.customerShortName ?? '') : ' · Còn trống · ' + formatK(slot.priceVnd))}
                  accessibilityState={{ selected: isSelected }}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.slotTime,
                      isBooked && styles.slotTimeLight, isSelected && { color: colors.surface },
                    ]}
                  >
                    {isBooked ? '✓ ' : ''}{slot.time}
                  </Text>
                  <Text
                    style={[
                      styles.slotMeta,
                      isBooked && styles.slotMetaLight, isSelected && { color: colors.surface },
                    ]}
                    numberOfLines={2}
                  >
                    {isBooked ? slot.customerShortName || 'Đã đặt' : formatK(slot.priceVnd)}
                  </Text>
                </MotionPressable>
              );
            })}
          </View>
        )}
        <SectionTitle>Thống kê trong ngày</SectionTitle>
        <View style={[styles.kpiCard, compact && styles.stackedKpis]}>
          <View style={compact ? styles.kpiRow : styles.kpiCol}>
            <Text style={styles.kpiValue}>{schedule?.stats.bookingsCount ?? '—'}</Text>
            <Text style={styles.kpiLabel}>Lượt đặt</Text>
          </View>
          <View style={compact ? styles.kpiRule : styles.kpiDivider} />
          <View style={compact ? styles.kpiRow : styles.kpiCol}>
            <Text style={styles.kpiValue}>
              {schedule ? formatK(schedule.stats.averageRevenueVnd) : '—'}
            </Text>
            <Text style={styles.kpiLabel}>Trung bình</Text>
          </View>
          <View style={compact ? styles.kpiRule : styles.kpiDivider} />
          <View style={compact ? styles.kpiRow : styles.kpiCol}>
            <Text style={styles.kpiValue}>{schedule ? schedule.stats.occupancyPercent + '%' : '—'}</Text>
            <Text style={styles.kpiLabel}>Lấp đầy</Text>
          </View>
        </View>

        {currentCourt && activeVenueId && (
          <CourtImages key={currentCourt.id} court={currentCourt} venueId={activeVenueId} />
        )}

      </ScrollView>

      <View style={[styles.footer, { paddingHorizontal: horizontalInset, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/owner/courts/new',
              params: { venueId: activeVenueId },
            })
          }
          style={({ pressed }) => [styles.addCourtBtn, pressed && { opacity: 0.9 }]}
          accessibilityRole="button"
        >
          <Text style={styles.addCourtBtnText}>Thêm sân mới</Text>
          <Icon source="plus" size={18} color={colors.onPrimary} />
        </Pressable>
      </View>

      <Modal
        visible={switcherOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSwitcherOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSwitcherOpen(false)} />
          <View style={[styles.switcherCard, { maxHeight: height * 0.8, marginBottom: insets.bottom + 8 }]}>
            <ScrollView>
              {venues.map((venue) => {
                const active = venue.id === activeVenueId;
                return (
                  <Pressable
                    key={venue.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => handleSelectVenue(venue.id)}
                    style={[styles.switcherRow, active && styles.switcherRowActive]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.switcherVenueName}>{venue.name}</Text>
                      <Text style={styles.switcherVenueSub}>
                        {venue.courtCount} sân · {venue.district}
                      </Text>
                    </View>
                    {active ? <Icon source="check" size={18} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.switcherDivider} />
            <Pressable
              onPress={() => {
                setSwitcherOpen(false);
                router.push({ pathname: '/owner/apply', params: { mode: 'additional' } });
              }}
              style={styles.switcherAddRow}
              accessibilityRole="button"
            >
              <Icon source="plus" size={18} color={colors.primary} />
              <Text style={styles.switcherAddText}>Đăng ký thêm cơ sở</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const makeStyles = (colors: MD3Theme['colors']) => StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  backButton: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: 24,
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  venueTrigger: { flex: 1 },
  venueTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  venueTitle: { ...detailHeading, flexShrink: 1, color: colors.onSurface },
  venueSubtitle: { fontSize: 13, color: colors.onSurfaceVariant, marginTop: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  dateStrip: { gap: 8, paddingVertical: 2 },
  datePill: {
    minHeight: 64,
    minWidth: 54,
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
    gap: 2,
  },
  datePillActive: { backgroundColor: colors.onSurface },
  dateWeekday: { fontSize: 12, fontFamily: fontFamily.medium, color: colors.onSurfaceVariant },
  dateDay: { fontSize: 16, fontFamily: fontFamily.semibold, color: colors.onSurface },
  dateTextActive: { color: colors.surface },
  kpiCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceVariant,
    borderRadius: 16,
    paddingVertical: 14,
  },
  stackedKpis: { flexDirection: 'column', alignItems: 'stretch', paddingHorizontal: 16, gap: 8 },
  kpiRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  kpiRule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.outlineVariant },
  kpiCol: { flex: 1, alignItems: 'center', gap: 2 },
  kpiDivider: { width: 1, height: 28, backgroundColor: colors.outlineVariant },
  kpiValue: { textAlign: 'center', fontVariant: ['tabular-nums'], fontSize: 20, fontFamily: fontFamily.semibold, color: colors.onSurface },
  kpiLabel: { textAlign: 'center', fontSize: 12, color: colors.onSurfaceVariant },
  courtTabs: { gap: 8 },
  courtTab: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceVariant,
  },
  courtTabActive: { backgroundColor: colors.primary },
  courtTabText: { fontSize: 14, fontFamily: fontFamily.semibold, color: colors.onSurfaceVariant },
  courtTabTextActive: { color: colors.onPrimary },
  legendRow: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 13, color: colors.onSurfaceVariant },
  loadingWrap: { paddingVertical: 40, alignItems: 'center' },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  slotTile: {
    minHeight: 76,
    justifyContent: 'center',
    width: '31%',
    borderRadius: radius.control,
    backgroundColor: colors.surfaceVariant,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 3,
  },
  compactTile: { width: '47%' },
  slotTileBooked: { backgroundColor: colors.primary },
  slotTileSelected: { backgroundColor: colors.onSurface },
  slotTime: { fontVariant: ['tabular-nums'], fontSize: 16, fontFamily: fontFamily.semibold, color: colors.onSurface },
  slotTimeLight: { color: colors.onPrimary },
  slotMeta: { fontSize: 12, color: colors.onSurfaceVariant, fontFamily: fontFamily.medium },
  slotMetaLight: { color: colors.onPrimary },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.surfaceVariant,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.surface,
  },
  addCourtBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radius.control,
    paddingVertical: 15,
  },
  addCourtBtnText: { color: colors.onPrimary, fontFamily: fontFamily.semibold, fontSize: 16 },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(4, 23, 18, 0.45)',
    paddingHorizontal: 20,
  },
  switcherCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 8,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  switcherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
  },
  switcherRowActive: { backgroundColor: colors.surfaceVariant },
  switcherVenueName: { fontSize: 16, fontFamily: fontFamily.semibold, color: colors.onSurface },
  switcherVenueSub: { fontSize: 13, color: colors.onSurfaceVariant },
  switcherDivider: { height: 1, backgroundColor: colors.surfaceVariant, marginVertical: 4 },
  switcherAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  switcherAddText: { fontSize: 14, fontFamily: fontFamily.semibold, color: colors.primary },
});

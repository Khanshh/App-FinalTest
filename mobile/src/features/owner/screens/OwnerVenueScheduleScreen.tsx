import { usePageLayout } from '@/theme/usePageLayout';
import { vietnamDateKey } from '@/features/bookings/time';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Icon, Text, useTheme, type MD3Theme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/features/auth/SessionProvider';
import { VenueReviews } from '@/features/venues/VenueReviews';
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
  const { compact, effectiveContentWidth, height } = usePageLayout();
  const c = theme.colors;
  const styles = makeStyles(c);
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
    return <View style={[styles.root, { paddingTop: insets.top + 20, paddingHorizontal: 18, gap: 16 }]}>
      <Pressable onPress={() => router.back()}><Text>Quay lại</Text></Pressable>
      <Text>{loadingVenues ? 'Đang tải cơ sở…' : venuesError ? 'Không thể tải cơ sở.' : 'Chưa có cơ sở để quản lý.'}</Text>
      {venuesError && <Pressable onPress={reloadVenues}><Text>Thử lại</Text></Pressable>}
    </View>;
  }

  const currentVenue =
    schedule?.venue ?? venues.find((v) => v.id === activeVenueId) ?? venues[0];

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.surface }]}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Icon source="arrow-left" size={20} color={c.onSurface} />
        </Pressable>

        <Pressable
          onPress={() => setSwitcherOpen(true)}
          style={styles.venueTrigger}
          accessibilityRole="button"
          accessibilityLabel="Chuyển cơ sở"
        >
          <View style={styles.venueTitleRow}>
            <Text style={styles.venueTitle} numberOfLines={1}>
              {currentVenue?.name ?? 'Cơ sở của tôi'}
            </Text>
            <Icon source="chevron-down" size={18} color={c.onSurface} />
          </View>
          <Text style={styles.venueSubtitle} numberOfLines={1}>
            {currentVenue
              ? `${currentVenue.courtCount} sân · ${currentVenue.district} · ${
                  currentVenue.isActive ? 'Đang hoạt động' : 'Tạm ngưng'
                }`
              : ''}
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isError ? <Text accessibilityRole="alert">Không tải được lịch cơ sở.</Text> : null}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dateStrip}
        >
          {days.map((item) => {
            const active = item.iso === selectedDate;
            return (
              <Pressable
                key={item.iso}
                onPress={() => setSelectedDate(item.iso)}
                style={[styles.datePill, active && styles.datePillActive]}
                accessibilityRole="button"
              >
                <Text style={[styles.dateWeekday, active && styles.dateTextActive]}>
                  {item.weekday}
                </Text>
                <Text style={[styles.dateDay, active && styles.dateTextActive]}>{item.day}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.kpiCard}>
          <View style={styles.kpiCol}>
            <Text style={styles.kpiValue}>{schedule?.stats.bookingsCount ?? '—'}</Text>
            <Text style={styles.kpiLabel}>Lượt đặt</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiCol}>
            <Text style={styles.kpiValue}>
              {schedule ? formatK(schedule.stats.averageRevenueVnd) : '—'}
            </Text>
            <Text style={styles.kpiLabel}>Trung bình</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiCol}>
            <Text style={styles.kpiValue}>{schedule ? schedule.stats.occupancyPercent + '%' : '—'}</Text>
            <Text style={styles.kpiLabel}>Lấp đầy</Text>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.courtTabs}
        >
          {(schedule?.courts ?? []).map((court) => {
            const active = court.id === (schedule?.selectedCourtId ?? selectedCourtId);
            return (
              <Pressable
                key={court.id}
                onPress={() => setSelectedCourtId(court.id)}
                style={[styles.courtTab, active && styles.courtTabActive]}
                accessibilityRole="button"
              >
                <Text style={[styles.courtTabText, active && styles.courtTabTextActive]}>
                  {court.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {currentCourt && activeVenueId && (
          <CourtImages key={currentCourt.id} court={currentCourt} venueId={activeVenueId} />
        )}

        {!!currentVenue?.activeCourtCount && <VenueReviews key={activeVenueId} venueId={activeVenueId} />}

        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: c.outlineVariant }]} />
            <Text style={styles.legendText}>Còn trống</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: c.primary }]} />
            <Text style={styles.legendText}>Đã đặt</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: c.onSurface }]} />
            <Text style={styles.legendText}>Đang chọn</Text>
          </View>
        </View>

        {loading && !schedule ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color={c.primary} />
          </View>
        ) : (
          <View style={styles.slotGrid}>
            {(schedule?.slots ?? []).map((slot) => {
              const isBooked = slot.status === 'BOOKED';
              const isSelected = selectedSlotTime === slot.time && isBooked;
              return (
                <Pressable
                  key={slot.time}
                  disabled={!isBooked || !slot.bookingId}
                  onPress={() => handleSlotPress(slot)}
                  style={[
                    styles.slotTile,
                    { width: effectiveContentWidth < 200 ? '100%' : compact ? '47%' : '30.5%' },
                    isBooked && styles.slotTileBooked,
                    isSelected && styles.slotTileSelected,
                  ]}
                  accessibilityRole={isBooked && slot.bookingId ? 'button' : 'text'}
                >
                  <Text
                    style={[
                      styles.slotTime,
                      (isBooked || isSelected) && styles.slotTimeLight,
                    ]}
                  >
                    {slot.time}
                  </Text>
                  <Text
                    style={[
                      styles.slotMeta,
                      (isBooked || isSelected) && styles.slotMetaLight,
                    ]}
                    numberOfLines={1}
                  >
                    {isBooked ? slot.customerShortName || 'Đã đặt' : formatK(slot.priceVnd)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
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
          <Icon source="plus" size={18} color={c.onPrimary} />
        </Pressable>
      </View>

      <Modal
        visible={switcherOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSwitcherOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setSwitcherOpen(false)}>
          <Pressable style={[styles.switcherCard, { marginTop: Math.max(insets.top, 24) + 56 }]}>
            <ScrollView style={{ maxHeight: Math.max(100, height - 200) }}>
              {venues.map((venue) => {
                const active = venue.id === activeVenueId;
                return (
                  <Pressable
                    key={venue.id}
                    onPress={() => handleSelectVenue(venue.id)}
                    style={[styles.switcherRow, active && styles.switcherRowActive]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.switcherVenueName}>{venue.name}</Text>
                      <Text style={styles.switcherVenueSub}>
                        {venue.courtCount} sân · {venue.district}
                      </Text>
                    </View>
                    {active ? <Icon source="check" size={18} color={c.primary} /> : null}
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
              <Icon source="plus" size={18} color={c.primary} />
              <Text style={styles.switcherAddText}>Đăng ký thêm cơ sở</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const makeStyles = (c: MD3Theme['colors']) => StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: c.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  venueTrigger: { flex: 1 },
  venueTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  venueTitle: { fontSize: 17, fontWeight: '700', color: c.onSurface },
  venueSubtitle: { fontSize: 12, color: c.onSurfaceVariant, marginTop: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  dateStrip: { gap: 8, paddingVertical: 2 },
  datePill: {
    width: 48,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: c.surfaceVariant,
    alignItems: 'center',
    gap: 2,
  },
  datePillActive: { backgroundColor: c.onSurface },
  dateWeekday: { fontSize: 11, fontWeight: '500', color: c.onSurfaceVariant },
  dateDay: { fontSize: 15, fontWeight: '700', color: c.onSurface },
  dateTextActive: { color: c.surface },
  kpiCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surfaceVariant,
    borderRadius: 16,
    paddingVertical: 14,
  },
  kpiCol: { flex: 1, alignItems: 'center', gap: 2 },
  kpiDivider: { width: 1, height: 28, backgroundColor: c.outlineVariant },
  kpiValue: { fontSize: 18, fontWeight: '700', color: c.onSurface },
  kpiLabel: { fontSize: 11, color: c.onSurfaceVariant },
  courtTabs: { gap: 8 },
  courtTab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: c.surfaceVariant,
  },
  courtTabActive: { backgroundColor: c.primary },
  courtTabText: { fontSize: 13, fontWeight: '600', color: c.onSurfaceVariant },
  courtTabTextActive: { color: c.onPrimary },
  legendRow: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 12, color: c.onSurfaceVariant },
  loadingWrap: { paddingVertical: 40, alignItems: 'center' },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  slotTile: {
    borderRadius: 14,
    backgroundColor: c.surfaceVariant,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 3,
  },
  slotTileBooked: { backgroundColor: c.primary },
  slotTileSelected: { backgroundColor: c.onSurface },
  slotTime: { fontSize: 14, fontWeight: '700', color: c.onSurface },
  slotTimeLight: { color: c.onPrimary },
  slotMeta: { fontSize: 11, color: c.onSurfaceVariant, fontWeight: '500' },
  slotMetaLight: { color: c.onPrimary },
  footer: {
    borderTopWidth: 1,
    borderTopColor: c.surfaceVariant,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: c.surface,
  },
  addCourtBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: c.primary,
    borderRadius: 14,
    paddingVertical: 15,
  },
  addCourtBtnText: { color: c.onPrimary, fontWeight: '700', fontSize: 15 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.25)',
    paddingHorizontal: 20,
  },
  switcherCard: {
    backgroundColor: c.surface,
    borderRadius: 18,
    padding: 8,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
  },
  switcherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
  },
  switcherRowActive: { backgroundColor: c.surfaceVariant },
  switcherVenueName: { fontSize: 15, fontWeight: '700', color: c.onSurface },
  switcherVenueSub: { fontSize: 12, color: c.onSurfaceVariant },
  switcherDivider: { height: 1, backgroundColor: c.surfaceVariant, marginVertical: 4 },
  switcherAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  switcherAddText: { fontSize: 14, fontWeight: '600', color: c.primary },
});

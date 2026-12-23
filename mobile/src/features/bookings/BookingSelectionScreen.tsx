import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Chip, HelperText, Text, TextInput } from 'react-native-paper';
import { DatePickerModal, en, registerTranslation } from 'react-native-paper-dates';

import { fetchVenueDetail, venueDetailKey } from '@/features/venues/api';
import type { VenueDetail } from '@/features/venues/types';
import { SectionTitle } from '@/components/CourtDetails';
import { usePageLayout } from '@/theme/usePageLayout';
import { spacing, useDesignColors } from '@/theme/theme';
import { getBookingQuote } from './api';
import { BookingFrame } from './BookingLayout';
import { bookingRangeInUtc, dateLabel, vietnamDateKey } from './time';

registerTranslation('vi-x-booking', {
  ...en, save: 'Chọn', selectSingle: 'Chọn ngày đặt', previous: 'Trước', next: 'Sau', close: 'Đóng',
});

export function BookingSelectionScreen() {
  const { venueId } = useLocalSearchParams<{ venueId: string }>();
  const detail = useQuery({
    queryKey: venueDetailKey(venueId),
    queryFn: ({ signal }) => fetchVenueDetail(venueId, signal),
    enabled: Boolean(venueId),
  });

  return (
    <BookingFrame title="Chọn sân và khung giờ">
      {detail.isLoading && <ActivityIndicator />}
      {detail.isError && <>
        <HelperText type="error">{detail.error.message}</HelperText>
        <Button onPress={() => void detail.refetch()}>Thử lại</Button>
      </>}
      {!venueId && <HelperText type="error">Chưa chọn cơ sở.</HelperText>}
      {detail.data && detail.data.id === venueId && <SelectionForm key={venueId} venue={detail.data} />}
    </BookingFrame>
  );
}

function pickerDateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function SelectionForm({ venue }: { venue: VenueDetail }) {
  const c = useDesignColors();
  const { compact } = usePageLayout();
  const courts = venue.courts.filter(court => court.venueId === venue.id);
  const [courtId, setCourtId] = useState('');
  const selectedCourt = courts.find(court => court.id === courtId) ?? (courts.length === 1 ? courts[0] : undefined);
  const openingTime = selectedCourt?.openingTime ?? venue.openingTime;
  const closingTime = selectedCourt?.closingTime ?? venue.closingTime;
  const [day, setDay] = useState(() => vietnamDateKey(new Date()));
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [players, setPlayers] = useState('1');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function continueToCheckout() {
    if (request.current) return;
    const playerCount = Number(players);
    let period;
    try {
      if (!selectedCourt) throw new Error('Chọn sân bạn muốn đặt.');
      if (!/^\d+$/.test(players) || playerCount < 1 || playerCount > 2_147_483_647) {
        throw new Error('Số người phải là số nguyên dương hợp lệ.');
      }
      period = bookingRangeInUtc(day, start, end, openingTime, closingTime);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Khung giờ không hợp lệ.');
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError('');
    try {
      const quote = await getBookingQuote({ courtId: selectedCourt.id, ...period }, controller.signal);
      if (controller.signal.aborted) return;
      router.push({ pathname: '/booking/confirm', params: {
        courtId: quote.courtId, startsAt: quote.startsAt, endsAt: quote.endsAt, playerCount: String(playerCount),
      } });
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Không thể kiểm tra khung giờ. Vui lòng thử lại.');
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  if (!courts.length) return <Text>Cơ sở chưa có sân đang hoạt động.</Text>;

  return (
    <View style={styles.form}>
      <View style={{ padding: 16, backgroundColor: c.accentSoft, gap: 6, borderRadius: 16 }}>
      <Text variant="titleLarge">{venue.name}</Text>
      <Text variant="bodyMedium">{venue.address}</Text>
      </View>
      <SectionTitle>Chọn sân</SectionTitle>
      <View style={styles.courts}>
        {courts.map(court => <Chip textStyle={{ marginVertical: 14 }} key={court.id} selected={selectedCourt?.id === court.id}
          disabled={pending} onPress={() => { setCourtId(court.id); setError(''); }}>
          {court.name}
        </Chip>)}
      </View>
      <SectionTitle>Ngày và giờ chơi</SectionTitle>
      <Button contentStyle={{ minHeight: 52 }} mode="outlined" icon="calendar" disabled={pending} onPress={() => setDatePickerOpen(true)}>
        Ngày đặt · {dateLabel(`${day}T00:00:00+07:00`)}
      </Button>
      {datePickerOpen && <DatePickerModal locale="vi-x-booking" mode="single" visible
        date={new Date(`${day}T12:00:00`)} allowEditing={false}
        validRange={{ startDate: new Date(`${vietnamDateKey(new Date())}T00:00:00`) }}
        onDismiss={() => setDatePickerOpen(false)} onConfirm={({ date }) => {
          if (date) { setDay(pickerDateKey(date)); setError(''); }
          setDatePickerOpen(false);
        }} />}
      <Text variant="bodySmall">Giờ Việt Nam · {openingTime}–{closingTime} (HH:mm)</Text>
      <View style={{ flexDirection: compact ? 'column' : 'row', gap: 12 }}>
      <TextInput style={!compact && { flex: 1 }} mode="outlined" label="Giờ bắt đầu" accessibilityLabel="Giờ bắt đầu" value={start} maxLength={5} editable={!pending}
        onChangeText={(value) => { setStart(value); setError(''); }} />
      <TextInput style={!compact && { flex: 1 }} mode="outlined" label="Giờ kết thúc" accessibilityLabel="Giờ kết thúc" value={end} maxLength={5} editable={!pending}
        onChangeText={(value) => { setEnd(value); setError(''); }} />
      </View>
      <TextInput mode="outlined" label="Số người" accessibilityLabel="Số người" keyboardType="number-pad" value={players} editable={!pending}
        onChangeText={(value) => { setPlayers(value); setError(''); }} />
      {error && <HelperText type="error" accessibilityRole="alert">{error}</HelperText>}
      <Button mode="contained" contentStyle={{ minHeight: 52 }} style={{ borderRadius: 12 }} loading={pending} disabled={pending} onPress={() => void continueToCheckout()}>
        Tiếp tục
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
  courts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});

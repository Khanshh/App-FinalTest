import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActivityIndicator, Icon } from 'react-native-paper';
import { FeedbackState } from '@/components/FeedbackState';
import { Screen } from '@/components/Screen';
import { useSession } from '@/features/auth/SessionProvider';
import { formatVnd } from '@/features/venues/searchLogic';
import { fontFamily, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { dateLabel, timeLabel as time, vietnamDateKey } from './time';
import { ApiError } from '@/lib/http';
import { bookingsApi } from './api';
import { useBookingDetail } from './useBookingDetail';

const notes = [
  'Hủy toàn bộ đơn, không hủy riêng từng khung',
  'Khung giờ được trả lại ngay cho người khác',
  'Không thể hoàn tác sau khi hủy',
];

export function BookingCancellationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const client = useQueryClient();
  const query = useBookingDetail(id);
  const booking = query.data;
  const submitting = useRef(false);
  const c = useDesignColors();
  const { column } = usePageLayout();
  const muted = { color: c.muted };
  const ink = { color: c.ink };
  const cancelMutation = useMutation({
    mutationFn: () => bookingsApi.cancel(session!.accessToken, id),
    onError: error => {
      submitting.current = false;
      if (error instanceof ApiError && error.status === 409) {
        void query.refetch();
        void client.invalidateQueries({ queryKey: ['bookings', session?.userId] });
      }
    },
    onSuccess: result => {
      client.setQueryData(['booking-detail', session?.userId, id], result);
      void Promise.all([
        client.invalidateQueries({ queryKey: ['bookings', session?.userId] }),
        client.invalidateQueries({ queryKey: ['court-availability'] }),
        client.invalidateQueries({ queryKey: ['owner-venue-schedule'] }),
        client.invalidateQueries({ queryKey: ['home-venues'] }),
        client.invalidateQueries({ queryKey: ['venue-search'] }),
      ]);
      router.replace('/bookings');
    },
  });
  function back() {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/bookings/detail/[id]', params: { id } });
  }
  const start = booking && new Date(booking.startAt);
  const rows = booking && start ? [
    ['Ngày', (vietnamDateKey(start) === vietnamDateKey(new Date()) ? 'Hôm nay, ' : '') +
      dateLabel(booking.startAt)],
    ['Khung giờ', time(booking.startAt) + ' – ' + time(booking.endAt)],
    ['Sân', booking.courtName],
    ['Số tiền', booking.totalVnd ? formatVnd(booking.totalVnd) : 'Chưa cập nhật'],
  ] : [];
  const disabled = !id || !session || booking?.canCancel !== true || cancelMutation.isPending;
  function confirmCancellation() {
    if (disabled || submitting.current) return;
    submitting.current = true;
    cancelMutation.mutate();
  }
  const footer = booking && <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>
    <View style={[column, styles.footer]}>
      {cancelMutation.isError && <Text accessibilityRole="alert" style={ink}>{cancelMutation.error.message}</Text>}
      {booking.canCancel && <Pressable accessibilityRole="button" disabled={disabled}
        onPress={confirmCancellation} accessibilityLabel="Xác nhận hủy lịch"
        style={[styles.action, { backgroundColor: c.ink, opacity: disabled ? 0.5 : 1 }]}>
        {cancelMutation.isPending ? <ActivityIndicator color={c.background} /> :
          <Text style={[styles.strong, { color: c.background }]}>Xác nhận hủy lịch</Text>}
      </Pressable>}
      <Pressable onPress={back} disabled={cancelMutation.isPending} accessibilityRole="button" style={styles.keep}>
        <Text style={[styles.body, muted]}>Giữ lịch</Text>
      </Pressable>
    </View>
  </View>;
  return <Screen safeTop spacing={12} footer={footer}>
    <Pressable onPress={back} disabled={cancelMutation.isPending} accessibilityRole="button" accessibilityLabel="Quay lại" hitSlop={6}
      style={[styles.back, { backgroundColor: c.surface }]}>
      <Icon source="arrow-left" size={17} color={c.ink} />
    </Pressable>
    <View style={{ gap: 2 }}>
      <Text accessibilityRole="header" style={[styles.title, ink]}>Hủy lịch đặt sân</Text>
      <Text style={[styles.body, muted]}>Kiểm tra thông tin trước khi xác nhận.</Text>
    </View>
    {booking ? <>
      <View style={[styles.card, { backgroundColor: c.surface }]}>
        <Text style={[styles.strong, ink]}>{booking.venueName}</Text>
        <Text style={[styles.small, muted]}>{booking.address || 'Địa chỉ chưa cập nhật'}</Text>
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
        {rows.map(([label, value]) => <View key={label} style={styles.row}>
          <Text style={[styles.body, muted]}>{label}</Text>
          <Text style={[styles.value, ink]}>{value}</Text>
        </View>)}
      </View>
      {!booking.canCancel ? <Text style={ink}>{booking.status === 'CANCELLED'
        ? 'Lịch đặt này đã được hủy.' : 'Lịch đặt này không thể hủy trực tiếp.'}</Text> :
      <View style={[styles.card, { backgroundColor: c.surface }]}>
        <Text style={[styles.heading, muted]}>KHI BẠN HỦY</Text>
        {notes.map(note => <View key={note} style={styles.row}>
          <Text style={[styles.small, muted]}> · </Text>
          <Text style={[styles.small, { flex: 1 }, ink]}>{note}</Text>
        </View>)}
      </View>}
    </> : query.isError ? <FeedbackState kind="error" message="Chưa tải được lịch đặt." onRetry={() => void query.refetch()} />
      : <FeedbackState kind="loading" />}
  </Screen>;
}

const styles = StyleSheet.create({
  back: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  title: { fontFamily: fontFamily.semibold, fontSize: 20, letterSpacing: -0.5 },
  strong: { fontFamily: fontFamily.semibold, fontSize: 14 },
  body: { fontFamily: fontFamily.regular, fontSize: 12.5 },
  small: { fontFamily: fontFamily.regular, fontSize: 11.5 },
  card: { padding: 14, borderRadius: 16, gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  value: { flex: 1, textAlign: 'right', fontFamily: fontFamily.semibold, fontSize: 12.5 },
  heading: { fontFamily: fontFamily.semibold, fontSize: 10.5, letterSpacing: 0.6 },
  footer: { gap: 6, paddingVertical: 12 },
  action: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  keep: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
});

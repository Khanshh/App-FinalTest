import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from 'react-native-paper';
import { FeedbackState } from '@/components/FeedbackState';
import { Screen } from '@/components/Screen';
import { fontFamily, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { useBookingDetail } from './useBookingDetail';

const notes = [
  'Hủy toàn bộ đơn, không hủy riêng từng khung',
  'Khung giờ được trả lại ngay cho người khác',
  'Không thể hoàn tác sau khi hủy',
];
const time = (s: string) => new Date(s).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

export function BookingCancellationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useBookingDetail(id);
  const booking = query.data;
  const c = useDesignColors();
  const { column } = usePageLayout();
  const muted = { color: c.muted };
  const ink = { color: c.ink };
  function back() {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/bookings/detail/[id]', params: { id } });
  }
  const start = booking && new Date(booking.startAt);
  const rows = booking && start ? [
    ['Ngày', (start.toDateString() === new Date().toDateString() ? 'Hôm nay, ' : '') +
      start.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })],
    ['Khung giờ', time(booking.startAt) + ' – ' + time(booking.endAt)],
    ['Sân', booking.courtName], ['Số tiền', 'Chưa cập nhật'],
  ] : [];
  const footer = booking && <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>
    <View style={[column, styles.footer]}>
      <Pressable accessibilityRole="button" disabled={booking.status !== 'CONFIRMED'}
        onPress={() => Alert.alert('Lịch vẫn được giữ', 'Tính năng hủy trực tiếp chưa mở. Bạn có thể liên hệ cơ sở từ màn chi tiết.')}
        style={[styles.action, { backgroundColor: c.ink, opacity: booking.status === 'CONFIRMED' ? 1 : 0.5 }]}>
        <Text style={[styles.strong, { color: c.background }]}>Hủy lịch</Text>
      </Pressable>
      <Pressable onPress={back} accessibilityRole="button" style={styles.keep}>
        <Text style={[styles.body, muted]}>Giữ lịch</Text>
      </Pressable>
    </View>
  </View>;
  return <Screen safeTop spacing={12} footer={footer}>
    <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="Quay lại" hitSlop={6}
      style={[styles.back, { backgroundColor: c.surface }]}>
      <Icon source="arrow-left" size={17} color={c.ink} />
    </Pressable>
    <View style={{ gap: 2 }}>
      <Text accessibilityRole="header" style={[styles.title, ink]}>Xác nhận hủy lịch</Text>
      <Text style={[styles.body, muted]}>Kiểm tra lại trước khi hủy.</Text>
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
      <View style={[styles.card, { backgroundColor: c.surface }]}>
        <Text style={[styles.heading, muted]}>KHI BẠN HỦY</Text>
        {notes.map(note => <View key={note} style={styles.row}>
          <Text style={[styles.small, muted]}> · </Text>
          <Text style={[styles.small, { flex: 1 }, ink]}>{note}</Text>
        </View>)}
      </View>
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

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useTransitions } from '@/components/rally/Transitions';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { MotionPressable as Pressable, MotionModal as Modal } from '@/components/Motion';
import { ActivityIndicator, Icon, useTheme } from 'react-native-paper';
import { FeedbackState } from '@/components/FeedbackState';
import { Screen } from '@/components/Screen';
import { useSession } from '@/features/auth/SessionProvider';
import { formatVnd } from '@/features/venues/searchLogic';
import { detailHeading, fontFamily, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { bookingsApi } from './api';
import { useBookingDetail } from './useBookingDetail';

const notes = [
  'Hủy toàn bộ đơn, không hủy riêng từng khung',
  'Khung giờ được trả lại ngay cho người khác',
  'Không thể hoàn tác sau khi hủy',
];
const time = (s: string) => new Date(s).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

export function BookingCancellationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const client = useQueryClient();
  const transitions = useTransitions();
  const query = useBookingDetail(id);
  const booking = query.data;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const c = useDesignColors();
  const { colors } = useTheme();
  const { column } = usePageLayout();
  const muted = { color: c.muted };
  const ink = { color: c.ink };
  const cancelMutation = useMutation({
    mutationFn: () => bookingsApi.cancel(session!.accessToken, id),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['bookings', session?.userId] }),
        client.invalidateQueries({ queryKey: ['booking-detail', session?.userId, id] }),
        client.invalidateQueries({ queryKey: ['court-availability'] }),
      ]);
      transitions?.finish('cancel');
      setConfirmOpen(false);
      router.replace('/bookings');
    },
  });
  function back() {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/bookings/detail/[id]', params: { id } });
  }
  const start = booking && new Date(booking.startAt);
  const rows = booking && start ? [
    ['Ngày', (start.toDateString() === new Date().toDateString() ? 'Hôm nay, ' : '') +
      start.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })],
    ['Khung giờ', time(booking.startAt) + ' – ' + time(booking.endAt)],
    ['Sân', booking.courtName],
    ['Số tiền', booking.totalVnd ? formatVnd(booking.totalVnd) : 'Chưa cập nhật'],
  ] : [];
  const disabled = !(booking?.canCancel ?? booking?.status === 'CONFIRMED') || cancelMutation.isPending;
  const footer = booking && <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>
    <View style={[column, styles.footer]}>
      <Pressable accessibilityRole="button" disabled={disabled}
        onPress={() => { cancelMutation.reset(); setConfirmOpen(true); }}
        style={[styles.action, { backgroundColor: colors.error, opacity: disabled ? 0.5 : 1 }]}>
        <Text style={[styles.strong, { color: colors.onError }]}>Hủy lịch</Text>
      </Pressable>
      <Pressable onPress={back} disabled={cancelMutation.isPending} accessibilityRole="button" style={styles.keep}>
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
    <Modal visible={confirmOpen} transparent animationType="fade"
      onRequestClose={() => { if (!cancelMutation.isPending) setConfirmOpen(false); }}>
      <ScrollView contentContainerStyle={styles.backdrop}>
        <View style={[styles.dialog, { backgroundColor: c.background, borderColor: c.line }]}>
          <View style={[styles.badge, { backgroundColor: colors.errorContainer }]}>
            <Icon source="calendar-remove-outline" size={30} color={colors.onErrorContainer} />
          </View>
          <Text accessibilityRole="header" style={[styles.dialogTitle, ink]}>Xác nhận hủy lịch?</Text>
          <Text style={[styles.dialogCopy, muted]}>
            Bạn có chắc muốn hủy lịch tại {booking?.venueName} · {booking?.courtName} không? Khung giờ sẽ được trả lại ngay và không thể hoàn tác.
          </Text>
          {cancelMutation.isError && <Text accessibilityRole="alert" style={[styles.small, { color: c.ink, textAlign: 'center' }]}>
            {cancelMutation.error.message}
          </Text>}
          <View style={styles.dialogActions}>
            <Pressable accessibilityRole="button" disabled={cancelMutation.isPending}
              onPress={() => setConfirmOpen(false)}
              style={[styles.dialogBtn, { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }]}>
              <Text style={[styles.strong, ink]}>Giữ lịch của tôi</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={cancelMutation.isPending}
              onPress={() => cancelMutation.mutate()}
              style={[styles.dialogBtn, { backgroundColor: colors.error, opacity: cancelMutation.isPending ? 0.7 : 1 }]}>
              {cancelMutation.isPending ? <ActivityIndicator size={18} color={colors.onError} /> :
                <Text style={[styles.strong, { color: colors.onError }]}>Xác nhận hủy</Text>}
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </Modal>
  </Screen>;
}

const styles = StyleSheet.create({
  back: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  title: { ...detailHeading, flexShrink: 1 },
  strong: { fontFamily: fontFamily.semibold, fontSize: 14 },
  body: { fontFamily: fontFamily.regular, fontSize: 14 },
  small: { fontFamily: fontFamily.regular, fontSize: 12 },
  card: { padding: 16, borderRadius: 16, gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  value: { flex: 1, textAlign: 'right', fontFamily: fontFamily.semibold, fontSize: 14 },
  heading: { fontFamily: fontFamily.semibold, fontSize: 12, letterSpacing: 0.6 },
  footer: { gap: 6, paddingVertical: 12 },
  action: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  keep: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flexGrow: 1, backgroundColor: 'rgba(12, 19, 17, 0.55)', justifyContent: 'center', padding: 24 },
  dialog: { borderRadius: 18, borderWidth: 1, padding: 24, alignItems: 'center', gap: 12 },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  dialogTitle: { fontFamily: fontFamily.semibold, fontSize: 18, textAlign: 'center', letterSpacing: -0.3 },
  dialogCopy: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  dialogActions: { flexDirection: 'column', gap: 10, alignSelf: 'stretch', marginTop: 6 },
  dialogBtn: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

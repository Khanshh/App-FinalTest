import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { MotionPressable as Pressable } from '@/components/Motion';
import { Icon } from 'react-native-paper';
import { FeedbackState } from '@/components/FeedbackState';
import { CourtPass } from '@/components/rally/CourtPass';
import { Screen } from '@/components/Screen';
import { useOptionalTranslation } from '@/features/account/PreferencesProvider';
import { useSession } from '@/features/auth/SessionProvider';
import { messageInboxKey, messagesApi } from '@/features/messages/api';
import { formatVnd } from '@/features/venues/searchLogic';
import { detailHeading, fontFamily, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { useBookingDetail } from './useBookingDetail';
import { dateLabel, timeLabel, vietnamDateKey } from './time';

const statuses = { CONFIRMED: 'bookings.statusConfirmed', CANCELLED: 'bookings.statusCancelled', PENDING_PAYMENT: 'bookings.statusPending' };
const paymentStatuses = { PENDING: 'bookings.statusPending', PAID: 'bookingDetail.paid', EXPIRED: 'bookingDetail.expired' };

export function BookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useDesignColors();
  const { t } = useOptionalTranslation();
  const { column, compact } = usePageLayout();
  const query = useBookingDetail(id);
  const booking = query.data;
  const { session } = useSession();
  const client = useQueryClient();
  const chat = useMutation({
    mutationFn: () => messagesApi.openVenue(session!.accessToken, booking!.venueId!),
    onError: () => Alert.alert(t('bookingDetail.chatError'), t('venues.chatError')),
  });
  const phone = booking?.contactPhone?.trim();
  function contact() {
    if (phone) void Linking.openURL('tel:' + phone.replace(/[^+0-9]/g, '')).catch(() =>
      Alert.alert(t('bookingDetail.contact'), phone));
  }
  const start = booking && new Date(booking.startAt);
  const rows = booking && start ? [
    [t('bookingDetail.code'), booking.bookingCode],
    [t('bookingDetail.date'), (vietnamDateKey(start) === vietnamDateKey(new Date()) ? t('bookings.today') + ', ' : '') + dateLabel(booking.startAt)],
    [t('bookingDetail.time'), `${timeLabel(booking.startAt)} – ${timeLabel(booking.endAt)}`],
    [t('bookingDetail.court'), booking.courtName],
    [t('bookingDetail.amount'), booking.totalVnd ? formatVnd(booking.totalVnd) : t('bookingDetail.unknown')],
    [t('bookingDetail.payment'), booking.paymentStatus ? t(paymentStatuses[booking.paymentStatus]) : t('bookingDetail.unknown')],
  ] : [];
  const allowed = booking?.canCancel === true;
  const footer = booking && Boolean(allowed || booking.canResumePayment || phone) && <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>
    <View style={[column, styles.footer, compact && { flexDirection: 'column' }]}>
      {booking.canResumePayment ? (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/booking/[bookingId]', params: { bookingId: id } })}
          style={[styles.button, { backgroundColor: c.accent }]}>
          <Icon source="qrcode" size={20} color={c.onAccent} /><Text style={[styles.value, { color: c.onAccent }]}>{t('bookings.payNow')}</Text>
        </Pressable>
      ) : allowed && <Pressable accessibilityRole="button" accessibilityLabel={t('bookingCancel.action')} onPress={() => router.push({ pathname: '/bookings/cancel/[id]', params: { id } })}
        style={[styles.button, { borderWidth: 1, borderColor: c.line }]}>
        <Icon source="close" size={15} color={c.ink} /><Text style={[styles.value, { color: c.ink }]}>{t('bookingCancel.action')}</Text>
      </Pressable>}
      {!!phone && <Pressable accessibilityRole="button" onPress={contact}
        style={[styles.button, { backgroundColor: c.surface, flexShrink: 1 }]}>
        <Icon source="phone-outline" size={15} color={c.ink} /><Text style={[styles.value, { color: c.ink }]}>{t('bookingDetail.contact')}</Text>
      </Pressable>}
    </View>
  </View>;
  return <Screen safeTop spacing={12} footer={footer}>
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} hitSlop={6}
        onPress={() => router.canGoBack() ? router.back() : router.replace('/bookings')}
        style={[styles.back, { backgroundColor: c.surface }]}>
        <Icon source="arrow-left" size={17} color={c.ink} />
      </Pressable>
      {booking && <Text style={[styles.badge, { backgroundColor: c.accentSoft, color: c.accent }]}>{t(statuses[booking.status])}</Text>}
    </View>
    {booking ? <>
      <CourtPass expanded>
      <View style={{ gap: 6, padding: 16 }}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{booking.venueName}</Text>
        <Text style={[styles.small, { color: c.muted }]}>{booking.address || t('bookingDetail.noAddress')}</Text>
      </View>
      <View style={[styles.panel, { backgroundColor: c.surface }]}>
        <Text style={[styles.heading, { color: c.muted }]}>{t('bookingDetail.info')}</Text>
        {rows.map(([label, value]) => <View key={label} style={[styles.row, { alignItems: 'flex-start' }]}>
          <Text style={[styles.label, { color: c.muted }]}>{label}</Text>
          <Text selectable style={[styles.value, { flex: 1, textAlign: 'right', color: c.ink }]}>{value}</Text>
        </View>)}
      </View>
      </CourtPass>
      <View style={[styles.policy, { backgroundColor: c.accentSoft }]}>
        <View style={styles.row}><Icon source="clock-outline" size={14} color={c.accent} />
          <Text style={[styles.value, { color: c.accent }]}>{t('bookingCancel.policyTitle')}</Text></View>
        <Text style={[styles.small, { color: c.accent }]}>{
          allowed ? t('bookingCancel.policy')
            : booking.status === 'CANCELLED' ? t('bookingCancel.cancelled')
              : t('bookingCancel.unavailable')
        }</Text>
      </View>
      {booking.venueId && session && <Pressable accessibilityRole="button" disabled={chat.isPending}
        style={[styles.row, { minHeight: 48 }]}
        onPress={() => chat.mutate(undefined, {
          onSuccess: ({ id: conversationId }) => {
            void client.invalidateQueries({ queryKey: messageInboxKey(session.userId, 'customer') });
            router.push({ pathname: '/messages/[conversationId]', params: { conversationId } });
          },
        })}>
        <Icon source="chat-outline" size={18} color={c.accent} />
        <Text style={[styles.value, { color: c.accent }]}>{t('bookingDetail.chat')}</Text>
      </Pressable>}
      <View style={styles.row}><Icon source="phone-outline" size={13} color={c.muted} />
        <Text selectable style={[styles.small, { flex: 1, color: c.muted }]}>{t('bookingDetail.support')} {phone || t('bookingDetail.noPhone')}</Text></View>
    </> : query.isError ? <FeedbackState kind="error" message={t('bookingDetail.loadError')} onRetry={() => void query.refetch()} />
      : <FeedbackState kind="loading" />}
  </Screen>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  back: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  badge: { flexShrink: 1, borderRadius: 20, overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 4, fontSize: 13, fontFamily: fontFamily.semibold },
  title: { ...detailHeading, flexShrink: 1 },
  heading: { fontFamily: fontFamily.semibold, fontSize: 13, letterSpacing: 0.6 },
  panel: { padding: 16, borderRadius: 16, gap: 16 },
  label: { fontFamily: fontFamily.regular, fontSize: 13 },
  value: { flexShrink: 1, fontFamily: fontFamily.semibold, fontSize: 14 },
  small: { fontFamily: fontFamily.regular, fontSize: 13 },
  policy: { padding: 13, gap: 7, borderRadius: 14 },
  footer: { flexDirection: 'row', gap: 10, paddingVertical: 12 },
  stacked: { flexDirection: 'column' },
  button: { flexGrow: 1, flexShrink: 1, minHeight: 50, padding: 8, gap: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
});

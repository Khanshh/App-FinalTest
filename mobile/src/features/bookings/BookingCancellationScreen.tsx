import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActivityIndicator, Dialog, Icon, Portal } from 'react-native-paper';
import { FeedbackState } from '@/components/FeedbackState';
import { Screen } from '@/components/Screen';
import { useSession } from '@/features/auth/SessionProvider';
import { useOptionalTranslation } from '@/features/account/PreferencesProvider';
import { formatVnd } from '@/features/venues/searchLogic';
import { fontFamily, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { dateLabel, timeLabel as time, vietnamDateKey } from './time';
import { ApiError } from '@/lib/http';
import { bookingsApi, type Booking } from './api';
import type { Page } from '@/lib/apiTypes';
import { useBookingDetail } from './useBookingDetail';

const notes = [
  'bookingCancel.whole',
  'bookingCancel.release',
  'bookingCancel.irreversible',
  'bookingCancel.noRefund',
];

type BookingPage = Page<Booking> & { pendingReviewCount: number };
type CancellationIntent = { userId: string; bookingId: string; accessToken: string };

function isInfinitePage(value: BookingPage | InfiniteData<BookingPage>): value is InfiniteData<BookingPage> {
  return 'pages' in value;
}

function withoutBooking(cached: BookingPage | InfiniteData<BookingPage> | undefined, bookingId: string): BookingPage | InfiniteData<BookingPage> | undefined {
  if (!cached) return cached;
  const pages: BookingPage[] = isInfinitePage(cached) ? cached.pages : [cached];
  const removed = pages.reduce((count, page) => count + page.items.filter(item => item.id === bookingId).length, 0);
  const updated = pages.map(page => ({
    ...page, items: page.items.filter(item => item.id !== bookingId),
    totalElements: Math.max(0, page.totalElements - removed),
  }));
  return isInfinitePage(cached) ? { ...cached, pages: updated } : updated[0];
}

export function BookingCancellationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const { t } = useOptionalTranslation();
  const client = useQueryClient();
  const query = useBookingDetail(id);
  const booking = query.data;
  const submitting = useRef(false);
  const active = useRef(true);
  const currentIntent = useRef({ userId: session?.userId, bookingId: id });
  useLayoutEffect(() => {
    currentIntent.current = { userId: session?.userId, bookingId: id };
  }, [id, session?.userId]);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const c = useDesignColors();
  const { column } = usePageLayout();
  const muted = { color: c.muted };
  const ink = { color: c.ink };
  function isCurrent(intent: CancellationIntent) {
    return active.current && currentIntent.current.userId === intent.userId && currentIntent.current.bookingId === intent.bookingId;
  }
  async function finishCancellation(result: Awaited<ReturnType<typeof bookingsApi.cancel>>, intent: CancellationIntent) {
    if (!isCurrent(intent)) return;
    const { userId, bookingId } = intent;
    await client.cancelQueries({ queryKey: ['bookings', userId] });
    if (!isCurrent(intent)) return;
    // Remove the stale card before navigating, including the home screen's upcoming list.
    client.setQueriesData<BookingPage | InfiniteData<BookingPage>>({
      queryKey: ['bookings', userId],
      predicate: cached => cached.queryKey[2] === 'home' || cached.queryKey[2] === 'upcoming' || cached.queryKey[2] === 'past',
    }, cached => withoutBooking(cached, bookingId));
    client.setQueryData(['booking-detail', userId, bookingId], result);
    void Promise.all([
      client.invalidateQueries({ queryKey: ['bookings', userId] }),
      client.invalidateQueries({ queryKey: ['booking-checkout', userId, bookingId] }),
      client.invalidateQueries({ queryKey: ['court-availability'] }),
      client.invalidateQueries({ queryKey: ['owner-venue-schedule'] }),
      client.invalidateQueries({ queryKey: ['owner-venues'] }),
      client.invalidateQueries({ queryKey: ['owner-booking'] }),
      client.invalidateQueries({ queryKey: ['venue-detail'] }),
      client.invalidateQueries({ queryKey: ['venue'] }),
      client.invalidateQueries({ queryKey: ['home-venues'] }),
      client.invalidateQueries({ queryKey: ['venue-search'] }),
    ]);
    router.replace({ pathname: '/bookings', params: { cancelledBookingId: bookingId } });
  }
  const cancelMutation = useMutation({
    mutationFn: (intent: CancellationIntent) => bookingsApi.cancel(intent.accessToken, intent.bookingId),
    onError: async (error, intent) => {
      if (!isCurrent(intent)) return;
      submitting.current = false;
      setConfirming(false);
      if (error instanceof ApiError && error.status === 409) {
        const latest = await query.refetch();
        // A retry after a lost response may find that the first request already succeeded.
        if (error.problem?.code === 'BOOKING_ALREADY_CANCELLED' && latest.data?.status === 'CANCELLED') {
          await finishCancellation(latest.data, intent);
        }
        if (isCurrent(intent)) void client.invalidateQueries({ queryKey: ['bookings', intent.userId] });
      }
    },
    onSuccess: finishCancellation,
  });
  function back() {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/bookings/detail/[id]', params: { id } });
  }
  const start = booking && new Date(booking.startAt);
  const rows = booking && start ? [
    [t('bookingDetail.date'), (vietnamDateKey(start) === vietnamDateKey(new Date()) ? t('bookings.today') + ', ' : '') +
      dateLabel(booking.startAt)],
    [t('bookingDetail.time'), time(booking.startAt) + ' – ' + time(booking.endAt)],
    [t('bookingDetail.court'), booking.courtName],
    [t('bookingDetail.amount'), booking.totalVnd ? formatVnd(booking.totalVnd) : t('bookingDetail.unknown')],
  ] : [];
  const disabled = !id || !session || booking?.canCancel !== true || cancelMutation.isPending;
  function confirmCancellation() {
    if (disabled || submitting.current) return;
    submitting.current = true;
    cancelMutation.mutate({ userId: session!.userId, accessToken: session!.accessToken, bookingId: id });
  }
  const error = cancelMutation.error;
  const errorKey = error instanceof ApiError && (error.kind === 'network' || error.kind === 'timeout')
    ? 'bookingCancel.networkError'
    : error instanceof ApiError && error.status === 401 ? 'bookingCancel.sessionError'
      : error instanceof ApiError && error.status === 409 ? 'bookingCancel.unavailable' : 'bookingCancel.failed';
  const footer = booking && <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>
    <View style={[column, styles.footer]}>
      {cancelMutation.isError && <Text accessibilityRole="alert" style={{ color: c.danger }}>{t(errorKey)}</Text>}
      {booking.canCancel && <Pressable accessibilityRole="button" disabled={disabled}
        onPress={() => setConfirming(true)} accessibilityLabel={t('bookingCancel.action')}
        style={[styles.action, { backgroundColor: c.ink, opacity: disabled ? 0.5 : 1 }]}>
        {cancelMutation.isPending ? <ActivityIndicator color={c.background} /> :
          <Text style={[styles.strong, { color: c.background }]}>{t('bookingCancel.action')}</Text>}
      </Pressable>}
      <Pressable onPress={back} disabled={cancelMutation.isPending} accessibilityRole="button" style={styles.keep}>
        <Text style={[styles.body, muted]}>{t('bookingCancel.keep')}</Text>
      </Pressable>
    </View>
  </View>;
  return <Screen safeTop spacing={12} footer={footer}>
    <Pressable onPress={back} disabled={cancelMutation.isPending} accessibilityRole="button" accessibilityLabel={t('common.back')} hitSlop={6}
      style={[styles.back, { backgroundColor: c.surface }]}>
      <Icon source="arrow-left" size={17} color={c.ink} />
    </Pressable>
    <View style={{ gap: 2 }}>
      <Text accessibilityRole="header" style={[styles.title, ink]}>{t('bookingCancel.title')}</Text>
      <Text style={[styles.body, muted]}>{t('bookingCancel.subtitle')}</Text>
    </View>
    {booking ? <>
      <View style={[styles.card, { backgroundColor: c.surface }]}>
        <Text style={[styles.strong, ink]}>{booking.venueName}</Text>
        <Text style={[styles.small, muted]}>{booking.address || t('bookingDetail.noAddress')}</Text>
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
        {rows.map(([label, value]) => <View key={label} style={styles.row}>
          <Text style={[styles.body, muted]}>{label}</Text>
          <Text style={[styles.value, ink]}>{value}</Text>
        </View>)}
      </View>
      {!booking.canCancel ? <Text style={ink}>{booking.status === 'CANCELLED'
        ? t('bookingCancel.cancelled') : t('bookingCancel.unavailable')}</Text> :
      <View style={[styles.card, { backgroundColor: c.surface }]}>
        <Text style={[styles.heading, muted]}>{t('bookingCancel.notes')}</Text>
        {notes.map(note => <View key={note} style={styles.row}>
          <Text style={[styles.small, muted]}> · </Text>
          <Text style={[styles.small, { flex: 1 }, ink]}>{t(note)}</Text>
        </View>)}
      </View>}
    </> : query.isError ? <FeedbackState kind="error" message={t('bookingCancel.loadError')} onRetry={() => void query.refetch()} />
      : <FeedbackState kind="loading" />}
    <Portal>
      <Dialog visible={confirming} dismissable={!cancelMutation.isPending}
        onDismiss={() => setConfirming(false)}
        style={[styles.dialog, { backgroundColor: c.raised, borderColor: c.line }]}>
        <View style={[styles.dialogIcon, { backgroundColor: c.accentSoft }]}>
          <Icon source="calendar-remove-outline" size={28} color={c.accent} />
        </View>
        <Dialog.Title style={[styles.dialogTitle, ink]}>{t('bookingCancel.dialogTitle')}</Dialog.Title>
        <Dialog.Content>
          <Text style={[styles.dialogBody, muted]}>{t('bookingCancel.dialogBody')}</Text>
        </Dialog.Content>
        <Dialog.Actions style={styles.dialogActions}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('bookingCancel.no')}
            disabled={cancelMutation.isPending} onPress={() => setConfirming(false)}
            style={[styles.dialogButton, { backgroundColor: c.surface, borderColor: c.line }]}>
            <Text style={[styles.strong, ink]}>{t('bookingCancel.no')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('bookingCancel.yes')}
            accessibilityState={{ disabled, busy: cancelMutation.isPending }} disabled={disabled}
            onPress={confirmCancellation} style={[styles.dialogButton, { backgroundColor: c.ink, borderColor: c.ink }]}>
            {cancelMutation.isPending ? <ActivityIndicator color={c.background} /> :
              <Text style={[styles.strong, { color: c.background }]}>{t('bookingCancel.yes')}</Text>}
          </Pressable>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  </Screen>;
}

const styles = StyleSheet.create({
  back: { width: 48, height: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  title: { fontFamily: fontFamily.semibold, fontSize: 20, letterSpacing: -0.5 },
  strong: { fontFamily: fontFamily.semibold, fontSize: 14 },
  body: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19 },
  small: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18 },
  card: { padding: 14, borderRadius: 16, gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  value: { flex: 1, textAlign: 'right', fontFamily: fontFamily.semibold, fontSize: 12.5 },
  heading: { fontFamily: fontFamily.semibold, fontSize: 10.5, letterSpacing: 0.6 },
  footer: { gap: 6, paddingVertical: 12 },
  action: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  keep: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  dialog: { alignSelf: 'center', width: '90%', maxWidth: 420, marginHorizontal: 0, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth },
  dialogIcon: { alignSelf: 'center', marginTop: 24, width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dialogTitle: { fontFamily: fontFamily.semibold, fontSize: 22, textAlign: 'center', marginTop: 16 },
  dialogBody: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 21, textAlign: 'center' },
  dialogActions: { padding: 20, paddingTop: 0, gap: 10 },
  dialogButton: { flex: 1, minHeight: 50, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});

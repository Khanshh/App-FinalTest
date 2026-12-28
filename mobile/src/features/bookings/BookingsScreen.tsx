import { useInfiniteQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, Text as NativeText, View } from 'react-native';
import { MotionPressable as Pressable } from '@/components/Motion';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CourtPass } from '@/components/rally/CourtPass';
import { BottomNav } from '@/components/BottomNav';
import { FeedbackState } from '@/components/FeedbackState';
import { useOptionalTranslation } from '@/features/account/PreferencesProvider';
import { useSession } from '@/features/auth/SessionProvider';
import { pageHeading, fontFamily, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { bookingsApi, type Booking, type Tab } from './api';
import { timeLabel, vietnamDateKey } from './time';

const tabKeys: Record<Tab, string> = { upcoming: 'bookings.upcoming', past: 'bookings.past', cancelled: 'bookings.cancelled' };
const statusKeys = { CONFIRMED: 'bookings.statusConfirmed', PENDING_PAYMENT: 'bookings.statusPending', CANCELLED: 'bookings.statusCancelled' };
function monthLabel(s: string, prefix: string) {
  const [year, m] = vietnamDateKey(new Date(s)).split('-');
  if (!m) return '—';
  return `${prefix} ${m} · ${year}`;
}
function relative(s: string, future: boolean) {
  const minutes = Math.ceil(Math.abs(Date.parse(s) - Date.now()) / 60000);
  if (!Number.isFinite(minutes)) return '';
  const amount = minutes < 60 ? minutes + ' phút' : minutes < 1440 ? Math.floor(minutes / 60) + ' giờ' : Math.floor(minutes / 1440) + ' ngày';
  return future ? 'Còn ' + amount : amount + ' trước';
}

function ScheduleCard({ item }: { item: Booking }) {
  const c = useDesignColors();
  const { t } = useOptionalTranslation();
  const date = new Date(item.startAt);
  const now = new Date();
  const cancelled = item.status === 'CANCELLED';
  const theme = useTheme();
  const badgeColor = cancelled ? theme.colors.error : item.status === 'PENDING_PAYMENT' ? c.warning : c.accent;
  const { compact } = usePageLayout();
  const localDay = vietnamDateKey(date);
  const days = (Date.parse(localDay) - Date.parse(vietnamDateKey(now))) / 86_400_000;
  const weekDay = new Date(localDay).getUTCDay();
  const weekday = weekDay === 0 ? 'CN' : 'Thứ ' + (weekDay + 1);
  const shortDate = localDay.slice(5).split('-').reverse().join('/');
  const when = !localDay ? '—' : days === 0 ? t('bookings.today') : weekday + ', ' + shortDate;
  const timing = days > 0 ? days + ' ngày nữa' : date > now ? relative(item.startAt, true) : t('bookings.ongoing');
  let note = timing;
  if (cancelled) note = item.cancelledAt ? relative(item.cancelledAt, false) : '';
  else if (item.status === 'PENDING_PAYMENT') note = item.canResumePayment ? t('bookings.payNow') : '';
  return <CourtPass><Pressable accessibilityRole="button"
    accessibilityLabel={item.canResumePayment ? `${t('bookings.payNow')} · ${item.venueName} · ${item.courtName}` : undefined}
    onPress={() => {
      if (item.canResumePayment) {
        router.push({ pathname: '/booking/[bookingId]', params: { bookingId: item.id } });
      } else {
        router.push({ pathname: '/bookings/detail/[id]', params: { id: item.id } });
      }
    }}
    style={[styles.scheduleCard, compact && styles.stacked]}>
    <View style={[styles.times, compact && styles.wrap]}>
      <NativeText style={[styles.start, { color: c.ink }]}>{timeLabel(item.startAt)}</NativeText>
      <NativeText style={[styles.small, { color: c.faint }]}>{timeLabel(item.endAt)}</NativeText>
    </View>
    <View style={{ alignSelf: 'stretch', borderColor: c.line, borderStyle: 'dashed', borderWidth: 1 }} />
    <View style={compact ? { gap: 6 } : styles.scheduleDetails}>
      <NativeText style={[styles.venue, { color: c.ink }]}>{item.venueName}</NativeText>
      <NativeText style={[styles.small, { color: c.muted }]}>{when} · {item.courtName}</NativeText>
      <View style={styles.wrap}>
        <View style={[styles.pill, { backgroundColor: c.surface }]}>
          <NativeText style={[styles.statusText, { color: badgeColor }]}>{t(statusKeys[item.status])}</NativeText>
        </View>
        <NativeText style={[styles.extra, { color: c.faint }]}>{note}</NativeText>
      </View>
    </View>
    {!compact && <Icon source="chevron-right" size={20} color={c.faint} />}
  </Pressable></CourtPass>;
}

function PastCard({ item }: { item: Booking }) {
  const c = useDesignColors();
  const { t } = useOptionalTranslation();
  const date = new Date(item.startAt);
  const shortDate = vietnamDateKey(date).slice(5).split('-').reverse().join('/');
  const length = Math.round((Date.parse(item.endAt) - date.getTime()) / 60000);
  const duration = !Number.isFinite(length) ? '—' : length < 60 ? length + ' phút' : Math.floor(length / 60) + 'g' + (length % 60 || '');
  const { compact } = usePageLayout();
  const { review, canReview } = item;
  function openReview() {
    router.push({ pathname: '/bookings/[bookingId]', params: { bookingId: item.id,
      venue: item.venueName, court: item.courtName, start: item.startAt, end: item.endAt, mode: review ? 'read' : 'write' } });
  }
  return <View style={[styles.card, { backgroundColor: c.raised, gap: 12 }]}>
    <Pressable accessibilityRole="button"
      onPress={() => router.push({ pathname: '/bookings/detail/[id]', params: { id: item.id } })}
      style={[styles.row, { gap: 12 }]}>
      <View style={[styles.times, compact && styles.wrap]}>
        <NativeText style={[styles.start, { color: c.ink }]}>{timeLabel(item.startAt)}</NativeText>
        <NativeText style={[styles.small, { color: c.faint }]}>{timeLabel(item.endAt)}</NativeText>
      </View>
      <View style={[styles.divider, { height: 38, backgroundColor: c.line }]} />
      <View style={styles.details}>
        <NativeText style={[styles.venue, { color: c.ink }]}>{item.venueName}</NativeText>
        <NativeText style={[styles.small, { color: c.muted }]}>{shortDate} · {item.courtName} · {duration}</NativeText>
      </View>
    </Pressable>
    <View style={{ height: 1, backgroundColor: c.line }} />
    <View style={[styles.foot, compact && styles.stacked]}>
      <View style={compact ? undefined : styles.details}>{review ? <>
        <View accessible accessibilityLabel={review.rating + ' trên 5 sao'} style={styles.stars}>
          {[1, 2, 3, 4, 5].map(star => <Icon key={star} source="star-outline" size={12} color={star <= review.rating ? c.accent : c.line} />)}
        </View>
        {!!review.comment && <NativeText numberOfLines={1} style={[styles.small, { maxWidth: 210, color: c.muted }]}>{review.comment}</NativeText>}
      </> : <NativeText style={[styles.small, { color: c.faint }]}>{canReview ? t('bookings.notReviewed') : t(statusKeys[item.status])}</NativeText>}</View>
      {(review || canReview) && <Pressable accessibilityRole="button" onPress={openReview} hitSlop={5}
        style={[styles.reviewButton, !review && { backgroundColor: c.accent }]}>
        {!review && <Icon source="star-outline" size={12} color={c.onAccent} />}
        <NativeText style={[styles.actionLabel, { color: review ? c.accent : c.onAccent }]}>{review ? t('bookings.viewReview') : t('bookings.rateNow')}</NativeText>
      </Pressable>}
    </View>
  </View>;

}

export function BookingsScreen() {
  const { cancelledBookingId } = useLocalSearchParams<{ cancelledBookingId?: string }>();
  return <BookingList key={cancelledBookingId ?? 'bookings'} />;
}

function BookingList() {
  const { session } = useSession();
  const [tab, setTab] = useState<Tab>('upcoming');
  const [pending, setPending] = useState(false);
  const c = useDesignColors();
  const { t } = useOptionalTranslation();
  const { column, gap } = usePageLayout({ spacing: tab === 'past' ? 12 : 13 });
  const list = useInfiniteQuery({
    queryKey: ['bookings', session?.userId, tab, pending], enabled: !!session, initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => bookingsApi.list(session!.accessToken, tab, pending, pageParam, signal),
    getNextPageParam: p => (p.page + 1) * p.size < p.totalElements ? p.page + 1 : undefined,
  });
  const items = list.data?.pages.flatMap(p => p.items) ?? [];
  const count = list.data?.pages[0]?.pendingReviewCount ?? 0;
  const dateForGroup = (item: Booking) => item.cancelledAt ?? item.startAt;
  return <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
    <View style={[column, { gap, paddingTop: 8, paddingBottom: gap }]}>
      <Text accessibilityRole="header" style={styles.title}>{t('bookings.title')}</Text>
      <View style={[styles.tabs, { backgroundColor: c.surface }]}>{(Object.keys(tabKeys) as Tab[]).map(key =>
        <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }}
          onPress={() => { setTab(key); setPending(false); }} style={[styles.tab, tab === key && { backgroundColor: c.accent }]}>
          <Text variant="labelMedium" style={[{ color: tab === key ? c.onAccent : c.muted }, {
            textAlign: 'center', fontSize: 13, lineHeight: 19, fontFamily: tab === key ? fontFamily.semibold : fontFamily.medium,
            fontWeight: 'normal', letterSpacing: 0, includeFontPadding: false,
          }]}>{t(tabKeys[key])}</Text>
        </Pressable>)}</View>
      {tab === 'past' && (count > 0 || pending) && <Pressable accessibilityRole="button" onPress={() => setPending(!pending)}
        style={[styles.banner, { backgroundColor: c.accentSoft }]}>
        <Icon source={pending ? 'close' : 'star-outline'} size={14} color={c.accent} />
        <NativeText style={[styles.bannerText, { color: c.accent }]}>{pending ? t('bookings.seeAllPast') : `${count} ${t('bookings.pendingReviewsSuffix')}`}</NativeText>
        <Icon source="chevron-right" size={14} color={c.accent} />
      </Pressable>}
    </View>
    <FlatList key={tab + pending} data={items} keyExtractor={item => item.id} contentContainerStyle={[column, { gap, paddingBottom: gap }]}
      refreshing={list.isRefetching} onRefresh={() => void list.refetch()}
      renderItem={({ item, index }) => <View style={{ gap }}>
        {(!index || monthLabel(dateForGroup(items[index - 1]), t('bookings.monthPrefix')) !== monthLabel(dateForGroup(item), t('bookings.monthPrefix'))) &&
          <Text variant="labelSmall" style={{ letterSpacing: 1.2,
            color: c.faint, fontFamily: fontFamily.semibold, fontWeight: 'normal', fontSize: 12, lineHeight: 17, includeFontPadding: false,
          }}>{monthLabel(dateForGroup(item), t('bookings.monthPrefix'))}</Text>}
        {tab === 'past' ? <PastCard item={item} /> : <ScheduleCard item={item} />}</View>}
      ListEmptyComponent={list.isPending ? <FeedbackState kind="loading" /> : list.isError ? <FeedbackState kind="error" message={list.error.message} onRetry={() => void list.refetch()} /> :
        <FeedbackState kind="empty" message={pending ? t('bookings.allReviewed') : `${t('bookings.emptyPrefix')} ${t(tabKeys[tab]).toLowerCase()}.`} />}
      ListFooterComponent={list.hasNextPage ? <Button loading={list.isFetchingNextPage} disabled={list.isFetching} onPress={() => void list.fetchNextPage()}>
        {list.isFetchNextPageError ? t('bookings.retryLoad') : t('bookings.loadMore')}</Button> : undefined} />
    <BottomNav />
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  scheduleCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16 },
  times: { minWidth: 46, gap: 1 },
  divider: { width: 1, height: 46 },
  scheduleDetails: { flex: 1, minWidth: 0, gap: 4 },
  start: { fontFamily: fontFamily.semibold, fontSize: 20, lineHeight: 28, fontVariant: ['tabular-nums'], letterSpacing: -0.3, includeFontPadding: false },
  small: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 17, includeFontPadding: false },
  venue: { fontFamily: fontFamily.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.2, includeFontPadding: false },
  pill: { borderRadius: 6, paddingVertical: 4, paddingHorizontal: 8 },
  statusText: { fontSize: 12, lineHeight: 17, fontFamily: fontFamily.semibold, includeFontPadding: false },
  extra: { fontSize: 12, lineHeight: 17, fontFamily: fontFamily.regular, includeFontPadding: false },
  title: { ...pageHeading, flexShrink: 1 },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 12, gap: 4 },
  tab: { minHeight: 48, flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 9 },
  card: { borderRadius: 16, padding: 14, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  details: { flex: 1, minWidth: 0, gap: 3 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  reviewButton: { minHeight: 48, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 9, paddingHorizontal: 13, paddingVertical: 7 },
  actionLabel: { fontFamily: fontFamily.semibold, fontSize: 13, lineHeight: 18, includeFontPadding: false },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 11 },
  bannerText: { flex: 1, fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 19, includeFontPadding: false },
});

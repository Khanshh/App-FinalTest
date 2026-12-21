import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Icon, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNav } from '@/components/BottomNav';
import { MotionPressable } from '@/components/Motion';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useOptionalTranslation } from '@/features/account/PreferencesProvider';
import { useCustomerPromotions } from '@/features/account/useCustomerPromotions';
import { useSession } from '@/features/auth/SessionProvider';
import { bookingsApi } from '@/features/bookings/api';
import { dateLabel, timeLabel, vietnamDateKey } from '@/features/bookings/time';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { CourtPhoto } from '@/features/venues/CourtPhoto';
import { searchVenues } from '@/features/venues/api';
import { formatVnd } from '@/features/venues/searchLogic';
import { DEFAULT_VENUE_FILTERS } from '@/features/venues/types';
import { fontFamily, lime, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';

type Props = { fullName?: string; avatarUrl?: string | null; onGuestLogin?: () => void };

function dateOptions(today: string, language: string, todayLabel: string) {
  const weekdays = language === 'en'
    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    : ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return Array.from({ length: 5 }, (_, offset) => {
    const day = new Date(today);
    day.setUTCDate(day.getUTCDate() + offset);
    const key = day.toISOString().slice(0, 10);
    const label = offset === 0 ? todayLabel : weekdays[day.getUTCDay()];
    return { key, label, short: key.slice(8) + '/' + key.slice(5, 7) };
  });
}

export function HomeScreen({ fullName, avatarUrl, onGuestLogin }: Props) {
  const { column, gap, compact, effectiveContentWidth } = usePageLayout({ spacing: 16 });
  const colors = useDesignColors();
  const styles = makeStyles(colors);
  const { session } = useSession();
  const { t, language } = useOptionalTranslation();
  const signedIn = Boolean(session?.accessToken && !onGuestLogin);
  const [now, setNow] = useState(() => new Date());
  const [selection, setSelection] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(interval);
  }, []);
  const today = vietnamDateKey(now);
  const days = dateOptions(today, language, t('bookings.today'));
  const selected = days.find(day => day.key === selection) ?? days[0];
  const dateParam = selected.key === today ? {} : { date: selected.key };
  const upcoming = useQuery({
    queryKey: ['bookings', session?.userId, 'home'],
    enabled: signedIn,
    queryFn: ({ signal }) => bookingsApi.list(session!.accessToken, 'upcoming', false, 0, signal),
  });
  const next = signedIn ? upcoming.data?.items[0] : undefined;
  const offers = useCustomerPromotions();
  const promo = signedIn ? offers.data?.find(item => item.status === 'ACTIVE' && item.remaining > 0
    && item.startDate <= today && item.endDate >= today) : undefined;
  const venues = useQuery({
    queryKey: ['home-venues', 'distance_asc'],
    queryFn: ({ signal }) => searchVenues({ ...DEFAULT_VENUE_FILTERS, sort: 'distance_asc' }, 3, signal),
  });
  const first = venues.data?.[0];
  const openSearch = () => router.push('/venues');
  const showCalendar = () => first ? router.push({
    pathname: '/venues/[id]/availability', params: { id: first.id, date: selected.key },
  }) : openSearch();
  async function refresh() {
    setNow(new Date());
    setRefreshing(true);
    try {
      await Promise.all([venues.refetch(), ...(signedIn ? [upcoming.refetch(), offers.refetch()] : [])]);
    } finally {
      setRefreshing(false);
    }
  }
  const wideDates = effectiveContentWidth < 290;
  const bookingError = signedIn && upcoming.isError && !next;
  const checking = signedIn && upcoming.isLoading;
  const bookingDate = next && (vietnamDateKey(new Date(next.startAt)) === today ? t('bookings.today') : dateLabel(next.startAt));

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={[column, styles.content, { gap }]} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}>
        <View style={styles.row}>
          <MotionPressable style={styles.user} accessibilityRole="button"
            accessibilityLabel={onGuestLogin ? t('home.login') : t('profile.title')}
            onPress={onGuestLogin ?? (() => router.push('/account/profile'))}>
            <ProfileAvatar url={signedIn ? avatarUrl : null} token={session?.accessToken} name={fullName} size={40} />
            <View style={styles.copy}>
              <Text style={styles.small}>{t('home.greeting')}</Text>
              <Text style={styles.heading} numberOfLines={2}>{onGuestLogin ? t('home.guest') : fullName || 'SHUTTLE'}</Text>
            </View>
          </MotionPressable>
          {onGuestLogin ? <MotionPressable accessibilityRole="button" onPress={onGuestLogin} style={styles.signIn}>
            <Text style={styles.price}>{t('home.login')}</Text>
          </MotionPressable> : <NotificationBell />}
        </View>

        <MotionPressable accessibilityRole="button" onPress={openSearch} style={styles.search}>
          <Icon source="magnify" size={20} color={colors.muted} />
          <Text style={styles.searchText}>{t('home.searchPlaceholder')}</Text>
          <View style={styles.filter}><Icon source="tune-variant" size={17} color={colors.accent} /></View>
        </MotionPressable>

        <MotionPressable accessibilityRole="button" style={styles.hero} disabled={checking}
          onPress={next ? () => router.push({ pathname: '/bookings/detail/[id]', params: { id: next.id } })
            : bookingError ? () => void upcoming.refetch() : openSearch}>
          {!next && <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Image source={require('../../../../assets/welcome-pen.jpg')} style={styles.backdrop} />
          </View>}
          <View style={styles.row}>
            <Text style={styles.eyebrow}>{next ? t('home.soon') : t('home.schedule')}</Text>
            {next ? <View style={styles.pill}>
              <View style={styles.dot} />
              <Text style={styles.status}>{next.status === 'PENDING_PAYMENT' ? t('home.pendingPayment') : t('bookings.statusConfirmed')}</Text>
            </View> : <Icon source="badminton" size={20} color={lime} />}
          </View>
          <View style={styles.row}>
            <View style={styles.copy}>
              <Text style={styles.heroTitle}>{next ? next.venueName + ' · ' + next.courtName
                : checking ? t('home.loadingBookings') : bookingError ? t('home.bookingError')
                  : onGuestLogin ? t('home.guestTitle') : t('home.noBookings')}</Text>
              <Text style={styles.heroSub}>{next ? bookingDate + ' · ' + timeLabel(next.startAt) + ' – ' + timeLabel(next.endAt)
                : checking ? t('home.checkingBookings') : bookingError ? t('home.tapRetry')
                  : onGuestLogin ? t('home.guestHint') : t('home.findCourt')}</Text>
            </View>
            <View style={styles.arrow}><Icon source={bookingError ? 'refresh' : 'arrow-right'} size={18} color="#0C1311" /></View>
          </View>
        </MotionPressable>

        <ScrollView horizontal scrollEnabled={wideDates} showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.dates, !wideDates && styles.flex]}>
          {days.map(day => {
            const active = selected.key === day.key;
            return <MotionPressable key={day.key} accessibilityRole="button" accessibilityState={{ selected: active }}
              accessibilityLabel={t('home.selectDate') + ' ' + day.short} onPress={() => setSelection(day.key)}
              style={[styles.date, wideDates && styles.scrollDate, active && styles.selected]}>
              <Text style={[styles.weekday, active && styles.selectedDay]}>{day.label}</Text>
              <Text style={[styles.number, active && styles.selectedNumber]}>{day.short}</Text>
            </MotionPressable>;
          })}
        </ScrollView>

        <View style={styles.row}>
          <Text style={[styles.heading, styles.flex]}>{(first?.distanceKm ?? 0) > 0 ? t('home.nearby') : t('home.explore')}</Text>
          <MotionPressable accessibilityRole="button" onPress={openSearch} style={styles.all} hitSlop={8}>
            <Text style={styles.small}>{t('home.seeAll')}</Text><Icon source="chevron-right" size={16} color={colors.muted} />
          </MotionPressable>
        </View>
        {venues.isLoading && <ActivityIndicator accessibilityLabel={t('home.loadingVenues')} />}
        {venues.data?.map(venue => (
          <MotionPressable key={venue.id} accessibilityRole="button" style={styles.row}
            onPress={() => router.push({ pathname: '/venues/[id]', params: { id: venue.id, ...dateParam } })}>
            <CourtPhoto url={venue.coverUrl} name={venue.name} size={compact ? 62 : 74} />
            <View style={styles.copy}>
              <Text style={styles.venueName} numberOfLines={2}>{venue.name}</Text>
              <Text style={styles.small} numberOfLines={2}>{venue.address}</Text>
              <View style={styles.meta}>
                {venue.reviewCount > 0 && <Text style={styles.rating}>★ {venue.rating.toFixed(1)}</Text>}
                <Text style={styles.small}>{venue.distanceKm > 0 ? venue.distanceKm.toFixed(1) + ' km · ' : ''}{venue.activeCourtCount} {t('home.courtsUnit')}</Text>
                <Text style={styles.price}>{formatVnd(venue.minPriceVnd)}{t('home.perHour')}</Text>
              </View>
            </View>
            {!compact && <Icon source="chevron-right" size={18} color={colors.muted} />}
          </MotionPressable>
        ))}
        {(venues.isError || venues.data?.length === 0) && (
          <MotionPressable accessibilityRole="button" onPress={() => void venues.refetch()} style={styles.empty}>
            <CourtPhoto name="" size={56} />
            <View style={styles.copy}>
              <Text style={styles.venueName}>{venues.isError ? t('home.loadError') : t('home.empty')}</Text>
              <Text style={styles.price}>{venues.isError ? t('home.retry') : t('home.reload')}</Text>
            </View>
            <Icon source="refresh" size={20} color={colors.accent} />
          </MotionPressable>
        )}

        <MotionPressable accessibilityRole="button" style={[styles.promo, compact && styles.stacked]}
          onPress={promo ? () => router.push({ pathname: '/account/promotion-detail', params: { id: promo.id } })
            : first ? showCalendar : onGuestLogin ?? (() => router.replace('/bookings'))}>
          <View style={compact ? styles.stretch : styles.copy}>
            <Text style={styles.promoTitle}>{promo?.title ?? (first ? t('home.selectTime') + ' · ' + selected.short : onGuestLogin ? t('home.join') : t('home.yourBookings'))}</Text>
            <Text style={styles.promoSub}>{promo ? promo.venueName + ' · ' + promo.timeWindow
              : first ? t('home.at') + ' ' + first.name
                : onGuestLogin ? t('home.signInHint') : t('home.bookingsHint')}</Text>
          </View>
          <View style={styles.action}>
            <Text style={styles.actionText}>{promo ? t('home.details') : !first && onGuestLogin ? t('home.login') : t('home.viewSchedule')}</Text>
            <Icon source="arrow-right" color="#FFFFFF" size={15} />
          </View>
        </MotionPressable>
      </ScrollView>
      <BottomNav isGuest={Boolean(onGuestLogin)} />
    </SafeAreaView>
  );
}

const makeStyles = (c: ReturnType<typeof useDesignColors>) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  content: { paddingTop: 8, paddingBottom: 24 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  flex: { flex: 1 },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  user: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  heading: { color: c.ink, fontFamily: fontFamily.semibold, fontSize: 15 },
  small: { color: c.muted, fontSize: 11.5 },
  signIn: { padding: 12, backgroundColor: c.accentSoft, borderRadius: 22 },
  search: { flexDirection: 'row', alignItems: 'center', minHeight: 50, borderRadius: 14,
    backgroundColor: c.surface, paddingHorizontal: 14, paddingVertical: 8, gap: 10 },
  searchText: { flex: 1, color: c.muted, fontSize: 13.5 },
  filter: { width: 30, height: 30, borderRadius: 9, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  hero: { borderRadius: 20, backgroundColor: '#0C1311', padding: 16, gap: 12, overflow: 'hidden' },
  backdrop: { width: '100%', height: '100%', opacity: 0.26 },
  eyebrow: { color: '#B5C5BD', fontSize: 10, letterSpacing: 1.5, fontFamily: fontFamily.semibold },
  pill: { backgroundColor: '#1C2A24', gap: 5, alignItems: 'center', flexDirection: 'row', borderRadius: 20, paddingVertical: 4, paddingHorizontal: 9 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: lime },
  status: { color: lime, fontSize: 10.5, fontFamily: fontFamily.medium },
  heroTitle: { fontFamily: fontFamily.semibold, fontSize: 15, color: '#FFFFFF' },
  heroSub: { color: '#CBDBD2', fontSize: 12 },
  arrow: { width: 34, height: 34, borderRadius: 18, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  dates: { flexDirection: 'row', gap: 8 },
  date: { flex: 1, borderRadius: 12, paddingVertical: 10, gap: 3, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  scrollDate: { flex: 0, minWidth: 66, paddingHorizontal: 8 },
  selected: { backgroundColor: c.ink },
  weekday: { fontSize: 10.5, fontFamily: fontFamily.medium, color: c.muted },
  selectedDay: { color: c.background },
  number: { fontFamily: fontFamily.semibold, fontSize: 12.5, color: c.ink },
  selectedNumber: { color: c.background },
  all: { flexDirection: 'row', gap: 2, alignItems: 'center', minHeight: 28 },
  venueName: { fontFamily: fontFamily.semibold, fontSize: 13.5, color: c.ink },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 4, alignItems: 'center' },
  rating: { fontSize: 11.5, fontFamily: fontFamily.semibold, color: c.ink },
  price: { fontSize: 12, fontFamily: fontFamily.semibold, color: c.accent },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.surface },
  promo: { flexDirection: 'row', gap: 12, padding: 17, alignItems: 'center', borderRadius: 20, minHeight: 96, backgroundColor: lime },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  stretch: { alignSelf: 'stretch', gap: 4 },
  promoTitle: { fontSize: 14, fontFamily: fontFamily.semibold, color: '#0C1311' },
  promoSub: { fontSize: 11.5, color: '#3E4A2E' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#0C1311', borderRadius: 24, paddingVertical: 10, paddingHorizontal: 14 },
  actionText: { fontFamily: fontFamily.semibold, fontSize: 11.5, color: '#FFFFFF' },
});

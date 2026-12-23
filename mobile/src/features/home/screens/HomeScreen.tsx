import { PhotoAnchor, useTransitions } from '@/components/rally/Transitions';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Icon, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CourtMark } from '@/components/CourtDetails';
import { BottomNav } from '@/components/BottomNav';
import { StringTension } from '@/components/rally/StringTension';
import { buzz, useQuiet } from '@/components/rally/Flight';
import { MotionPressable, Reveal } from '@/components/Motion';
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
import { fontFamily, court, courtMint, useDesignColors } from '@/theme/theme';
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
  const { column, gap, compact, contentWidth, effectiveContentWidth } = usePageLayout({ spacing: 16 });
  const colors = useDesignColors();
  const quiet = useQuiet();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const transitions = useTransitions();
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
    if (refreshing) return;
    setNow(new Date());
    setRefreshing(true);
    try {
      await Promise.all([venues.refetch(), ...(signedIn ? [upcoming.refetch(), offers.refetch()] : [])]);
    } finally {
      setRefreshing(false);
    }
  }
  const wideDates = effectiveContentWidth < 330;
  const bookingError = signedIn && upcoming.isError && !next;
  const checking = signedIn && upcoming.isLoading;
  const bookingDate = next && (vietnamDateKey(new Date(next.startAt)) === today ? t('bookings.today') : dateLabel(next.startAt));

  return (
    <SafeAreaView style={styles.screen}>
      <StringTension width={contentWidth} refreshing={refreshing} refresh={refresh} scrollEventThrottle={16} contentContainerStyle={[column, styles.content, { gap }]} showsVerticalScrollIndicator={false}>
        <View style={styles.row}>
          <MotionPressable style={styles.user} accessibilityRole="button"
            accessibilityLabel={onGuestLogin ? t('home.login') : t('profile.title')}
            onPress={onGuestLogin ?? (() => router.push('/account/profile'))}>
            <ProfileAvatar url={signedIn ? avatarUrl : null} token={session?.accessToken} name={fullName} size={46} />
            <View style={styles.copy}>
              <Text style={styles.small}>{t('home.greeting')}</Text>
              <Text style={styles.heading} numberOfLines={2}>{onGuestLogin ? t('home.guest') : fullName || 'SHUTTLE'}</Text>
            </View>
          </MotionPressable>
          {onGuestLogin ? <MotionPressable accessibilityRole="button" onPress={onGuestLogin} style={styles.signIn}>
            <Text style={[styles.price, styles.loginLabel]}>{t('home.login')}</Text>
          </MotionPressable> : <NotificationBell />}
        </View>

        <MotionPressable accessibilityRole="button" onPress={openSearch} style={styles.search}>
          <Icon source="magnify" size={20} color={colors.muted} />
          <Text style={styles.searchText}>{t('home.searchPlaceholder')}</Text>
          <View style={styles.filter}><Icon source="arrow-right" size={17} color={colors.accent} /></View>
        </MotionPressable>

        <MotionPressable accessibilityRole="button" style={styles.hero} disabled={checking}
          onPress={next ? () => router.push({ pathname: '/bookings/detail/[id]', params: { id: next.id } })
            : bookingError ? () => void upcoming.refetch() : openSearch}>
          <CourtMark />
          {next && <View style={[styles.row, styles.heroTop]}>
            <Text style={styles.eyebrow}>{t('home.soon')}</Text>
            <View style={styles.pill}>
              <View style={styles.dot} />
              <Text style={styles.status}>{next.status === 'PENDING_PAYMENT' ? t('home.pendingPayment') : t('bookings.statusConfirmed')}</Text>
            </View>
          </View>}
          <Reveal order={1} style={styles.row}>
            <View style={styles.copy}>
              <Text style={styles.heroTitle} textBreakStrategy="balanced">{next ? next.venueName + ' · ' + next.courtName
                : checking ? t('home.loadingBookings') : bookingError ? t('home.bookingError')
                  : onGuestLogin ? t('home.guestTitle') : t('home.noBookings')}</Text>
              <Text style={styles.heroSub} textBreakStrategy="balanced">{next ? bookingDate + ' · ' + timeLabel(next.startAt) + ' – ' + timeLabel(next.endAt)
                : checking ? t('home.checkingBookings') : bookingError ? t('home.tapRetry')
                  : onGuestLogin ? t('home.guestHint') : t('home.findCourt')}</Text>
            </View>
            <View style={styles.arrow}><Icon source={bookingError ? 'refresh' : 'arrow-right'} size={18} color={court.deep} /></View>
          </Reveal>
        </MotionPressable>

        <Text style={styles.small}>{language === 'en' ? 'Schedule date' : 'Ngày xem lịch sân'}</Text>
        <ScrollView style={styles.dateRail} horizontal scrollEnabled={wideDates} showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.dates, !wideDates && styles.flex]}>
          {days.map(day => {
            const active = selected.key === day.key;
            return <MotionPressable key={day.key} accessibilityRole="button" accessibilityState={{ selected: active }}
              accessibilityLabel={t('home.selectDate') + ' ' + day.short} onPress={() => { if (!quiet) buzz(); setSelection(day.key); }}
              style={[styles.date, wideDates && styles.scrollDate, active && styles.selected]}>
              <Text style={[styles.weekday, active && styles.selectedDay]}>{day.label}</Text>
              <Text style={[styles.number, active && styles.selectedNumber]}>{day.short}</Text>
            </MotionPressable>;
          })}
        </ScrollView>

        <View style={styles.row}>
          <Text accessibilityRole="header" style={[styles.section, styles.flex]}>{(first?.distanceKm ?? 0) > 0 ? t('home.nearby') : t('home.explore')}</Text>
          <MotionPressable accessibilityRole="button" onPress={openSearch} style={styles.all} hitSlop={8}>
            <Text style={styles.small}>{t('home.seeAll')}</Text><Icon source="chevron-right" size={16} color={colors.muted} />
          </MotionPressable>
        </View>
        {venues.isLoading && <ActivityIndicator accessibilityLabel={t('home.loadingVenues')} />}
        {venues.data?.map(venue => (
          <MotionPressable key={venue.id} accessibilityRole="button" style={styles.venue}
            onPress={() => {
              transitions?.start({ id: venue.id, name: venue.name, url: venue.coverUrl });
              router.push({ pathname: '/venues/[id]', params: { id: venue.id, ...dateParam } });
            }}>
            <PhotoAnchor id={venue.id}><CourtPhoto url={venue.coverUrl} name={venue.name} size={compact ? 68 : 88} /></PhotoAnchor>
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
            <Icon source={venues.isError ? 'cloud-alert-outline' : 'magnify-close'} size={30} color={colors.muted} />
            <View style={styles.copy}>
              <Text style={styles.venueName}>{venues.isError ? t('home.loadError') : t('home.empty')}</Text>
              <Text style={styles.price}>{venues.isError ? t('home.retry') : t('home.reload')}</Text>
            </View>
            <Icon source="refresh" size={20} color={colors.accent} />
          </MotionPressable>
        )}

        <MotionPressable accessibilityRole="button" style={[styles.promo, effectiveContentWidth < 350 && styles.stacked]}
          onPress={promo ? () => router.push({ pathname: '/account/promotion-detail', params: { id: promo.id } })
            : first ? showCalendar : onGuestLogin ?? (() => router.replace('/bookings'))}>
          <View style={effectiveContentWidth < 350 ? styles.stretch : styles.copy}>
            <Text style={styles.promoTitle}>{promo?.title ?? (first ? t('home.selectTime') + ' · ' + selected.short : onGuestLogin ? t('home.join') : t('home.yourBookings'))}</Text>
            <Text style={styles.promoSub}>{promo ? promo.venueName + ' · ' + promo.timeWindow
              : first ? t('home.at') + ' ' + first.name
                : onGuestLogin ? t('home.signInHint') : t('home.bookingsHint')}</Text>
          </View>
          <View style={styles.action}>
            <Text style={styles.actionText}>{promo ? t('home.details') : !first && onGuestLogin ? t('home.login') : t('home.viewSchedule')}</Text>
            <Icon source="arrow-right" color={colors.onAccent} size={18} />
          </View>
        </MotionPressable>
      </StringTension>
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
  user: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  heading: { color: c.ink, fontFamily: fontFamily.semibold, fontSize: 19, letterSpacing: -0.4 },
  small: { color: c.muted, fontSize: 13 },
  loginLabel: { textAlign: 'center' },
  signIn: { maxWidth: '45%', paddingVertical: 8, paddingHorizontal: 12, minHeight: 48, justifyContent: 'center', borderWidth: 1, borderColor: c.line, borderRadius: 24 },
  search: { flexDirection: 'row', alignItems: 'center', minHeight: 56, borderRadius: 16, borderWidth: 1, borderColor: c.line,
    backgroundColor: c.raised, paddingHorizontal: 14, paddingVertical: 8, gap: 10 },
  searchText: { flex: 1, color: c.muted, fontSize: 15 },
  filter: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  heroTop: { flexWrap: 'wrap', rowGap: 6 },
  hero: { gap: 12, padding: 18, backgroundColor: court.deep, borderRadius: 18, overflow: 'hidden' },
  eyebrow: { color: court.mint, fontSize: 12, letterSpacing: 1.5, fontFamily: fontFamily.semibold },
  section: { fontFamily: fontFamily.semibold, fontSize: 21, letterSpacing: -0.6, color: c.ink },
  dateRail: { flexGrow: 0, borderBottomColor: c.line, borderBottomWidth: 1, paddingBottom: 14 },
  pill: { backgroundColor: '#1C2A24', gap: 5, alignItems: 'center', flexDirection: 'row', borderRadius: 20, paddingVertical: 4, paddingHorizontal: 9 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: courtMint },
  status: { color: courtMint, fontSize: 12, fontFamily: fontFamily.medium },
  heroTitle: { fontFamily: fontFamily.editorial, fontSize: 22, letterSpacing: -0.7, color: court.white },
  heroSub: { color: court.line, fontSize: 14, lineHeight: 20 },
  arrow: { width: 42, height: 42, borderRadius: 21, backgroundColor: court.mint, alignItems: 'center', justifyContent: 'center' },
  dates: { flexDirection: 'row', gap: 6 },
  date: { flex: 1, borderRadius: 10, minHeight: 62, paddingVertical: 8, gap: 5, alignItems: 'center', justifyContent: 'center' },
  scrollDate: { flex: 0, minWidth: 72, paddingHorizontal: 8 },
  selected: { backgroundColor: c.accent },
  weekday: { fontSize: 12, fontFamily: fontFamily.medium, color: c.muted },
  selectedDay: { color: c.onAccent },
  number: { fontFamily: fontFamily.semibold, fontSize: 14, fontVariant: ['tabular-nums'], color: c.ink },
  selectedNumber: { color: c.onAccent },
  all: { flexDirection: 'row', gap: 2, alignItems: 'center', minHeight: 36 },
  venue: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.raised, padding: 12,
    borderRadius: 16, borderWidth: 1, borderColor: c.line },
  venueName: { fontFamily: fontFamily.semibold, fontSize: 16, color: c.ink },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 4, alignItems: 'center' },
  rating: { fontSize: 13, fontFamily: fontFamily.semibold, color: c.ink },
  price: { fontSize: 14, fontFamily: fontFamily.semibold, color: c.accent },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  promo: { flexDirection: 'row', gap: 12, padding: 17, alignItems: 'center', borderRadius: 16, minHeight: 96, backgroundColor: c.surface },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  stretch: { alignSelf: 'stretch', gap: 4 },
  promoTitle: { fontSize: 16, fontFamily: fontFamily.semibold, color: c.ink },
  promoSub: { fontSize: 13, color: c.muted },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: c.accent, borderRadius: 24, paddingVertical: 12, paddingHorizontal: 14 },
  actionText: { fontFamily: fontFamily.semibold, fontSize: 13, color: c.onAccent },
});

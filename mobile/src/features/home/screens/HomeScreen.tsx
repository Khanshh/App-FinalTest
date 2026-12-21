import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Icon, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNav } from '@/components/BottomNav';
import { MotionPressable, Reveal } from '@/components/Motion';
import { useOptionalTranslation } from '@/features/account/PreferencesProvider';
import { useSession } from '@/features/auth/SessionProvider';
import { bookingsApi } from '@/features/bookings/api';
import { dateLabel, timeLabel } from '@/features/bookings/time';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { searchVenues } from '@/features/venues/api';
import { formatVnd } from '@/features/venues/searchLogic';
import { DEFAULT_VENUE_FILTERS } from '@/features/venues/types';

import { usePageLayout } from '@/theme/usePageLayout';
import { fontFamily, useDesignColors } from '@/theme/theme';

export function HomeScreen({ fullName, onGuestLogin }: { fullName?: string; onGuestLogin?: () => void }) {
  const { column, gap } = usePageLayout({ spacing: 16 });
  const colors = useDesignColors();
  const styles = makeStyles(colors);
  const { session } = useSession();
  const { t } = useOptionalTranslation();
  const upcoming = useQuery({
    queryKey: ['bookings', session?.userId, 'home'],
    enabled: Boolean(session?.accessToken && !onGuestLogin),
    queryFn: ({ signal }) => bookingsApi.list(session!.accessToken, 'upcoming', false, 0, signal),
  });
  const next = !onGuestLogin && session && upcoming.data?.items[0];
  const venues = useQuery({
    queryKey: ['home-venues'],
    queryFn: ({ signal }) => searchVenues(DEFAULT_VENUE_FILTERS, 3, signal),
  });
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={[column, styles.content, { gap }]}>
        <Reveal style={styles.header}>
          <Icon source="account-circle-outline" size={38} color={colors.accent} />
          <View style={styles.greeting}>
            <Text style={styles.subtle}>{t('home.greeting')}</Text>
            {!onGuestLogin && fullName ? <Text style={styles.bold}>{fullName}</Text> : null}
          </View>
          {onGuestLogin ? <View style={styles.guestBadge}>
            <Icon source="account-outline" size={14} color={colors.accent} /><Text style={styles.guestLabel}>{t('home.guest')}</Text>
          </View> : <NotificationBell />}
        </Reveal>

        {onGuestLogin && <MotionPressable accessibilityRole="button" onPress={onGuestLogin} style={styles.guestBanner}>
          <Icon source="information-outline" size={16} color={colors.accent} />
          <Text style={styles.guestCopy}>{t('home.guestBanner')}</Text>
          <Icon source="chevron-right" size={16} color={colors.accent} />
        </MotionPressable>}
        <MotionPressable accessibilityRole="button" onPress={() => router.push('/venues')}>
          <Reveal order={1} style={styles.search}>
            <Icon source="magnify" size={19} color={colors.muted} />
            <Text style={styles.searchText}>{t('home.searchPlaceholder')}</Text>
            <View style={styles.filter}><Icon source="tune-variant" size={18} color={colors.accent} /></View>
          </Reveal>
        </MotionPressable>

        {next && (
          <MotionPressable accessibilityRole="button" onPress={() => router.push({
            pathname: '/bookings/detail/[id]', params: { id: next.id },
          })}>
            <Text style={styles.sectionTitle}>{t('home.upcomingTitle')}</Text>
            <View style={styles.venue}>
              <View style={styles.venueText}>
                <Text style={styles.bold}>{next.venueName} · {next.courtName}</Text>
                <Text style={styles.details}>
                  {dateLabel(next.startAt)} · {timeLabel(next.startAt)} – {timeLabel(next.endAt)}
                </Text>
                {next.status === 'PENDING_PAYMENT' && <Text style={styles.subtle}>{t('home.pendingPayment')}</Text>}
              </View>
            </View>
          </MotionPressable>
        )}

        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>{t('home.venuesTitle')}</Text>
          <MotionPressable accessibilityRole="button" onPress={() => router.push('/venues')}>
            <Text style={styles.subtle}>{t('home.seeAll')}  ›</Text>
          </MotionPressable>
        </View>
        {venues.isLoading && <ActivityIndicator />}
        {venues.isError && <>
          <Text style={styles.empty} accessibilityRole="alert">{t('home.loadError')}</Text>
          <Button onPress={() => void venues.refetch()}>{t('home.retry')}</Button>
        </>}
        {venues.data?.length === 0 && <Text style={styles.empty}>{t('home.empty')}</Text>}
        {venues.data?.map((venue, index) => <MotionPressable key={venue.id} accessibilityRole="button"
          onPress={() => router.push({ pathname: '/venues/[id]', params: { id: venue.id } })}>
          <Reveal order={index + 1} style={styles.venue}>
            <View style={styles.venueText}>
              <Text style={styles.bold}>{venue.name}</Text>
              <Text style={styles.details}>{venue.address} · {venue.activeCourtCount} {t('home.courtsUnit')}</Text>
              <Text style={styles.price}>{formatVnd(venue.minPriceVnd)}{t('home.perHour')}</Text>
            </View>
          </Reveal>
        </MotionPressable>)}
      </ScrollView>
      <BottomNav isGuest={Boolean(onGuestLogin)} />
    </SafeAreaView>
  );
}

const makeStyles = (colors: ReturnType<typeof useDesignColors>) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingTop: 2, paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  guestBadge: { flexDirection: 'row', gap: 4, alignItems: 'center', borderRadius: 20,
    paddingHorizontal: 10, paddingVertical: 5, backgroundColor: colors.accentSoft },
  guestLabel: { fontSize: 12, color: colors.accent },
  guestBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12,
    minHeight: 48, borderRadius: 12, backgroundColor: colors.accentSoft },
  guestCopy: { flex: 1, fontSize: 13, color: colors.accent },
  greeting: { flex: 1, gap: 2 },
  subtle: { color: colors.muted, fontSize: 11 },
  bold: { color: colors.ink, fontSize: 14, fontFamily: fontFamily.semibold },
  search: { flexDirection: 'row', alignItems: 'center', minHeight: 50, borderRadius: 14, backgroundColor: colors.surface,
    paddingHorizontal: 14, paddingVertical: 8, gap: 10 },
  searchText: { flex: 1, color: colors.muted, fontSize: 13.5 },
  filter: { width: 30, height: 30, borderRadius: 9, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  sectionTitle: { color: colors.ink, fontSize: 15, fontFamily: fontFamily.semibold },
  venue: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  venueText: { flex: 1, minWidth: 0, gap: 5 },
  details: { color: colors.muted, fontSize: 11 },
  price: { color: colors.accent, fontSize: 12, fontFamily: fontFamily.semibold },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 40 },
});

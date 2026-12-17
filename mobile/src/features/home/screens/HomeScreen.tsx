import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Icon, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNav } from '@/components/BottomNav';
import { MotionPressable, Reveal } from '@/components/Motion';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { searchVenues } from '@/features/venues/api';
import { formatVnd } from '@/features/venues/searchLogic';
import { DEFAULT_VENUE_FILTERS } from '@/features/venues/types';
import { venueImageFor } from '@/features/venues/venueImages';

import { usePageLayout } from '@/theme/usePageLayout';
import { fontFamily, lime, useDesignColors } from '@/theme/theme';

const coverInk = '#0C1311';
export function HomeScreen({ fullName, onGuestLogin }: { fullName?: string; onGuestLogin?: () => void }) {
  const { column, compact, gap, contentWidth } = usePageLayout({ spacing: 16 });
  const colors = useDesignColors();
  const styles = makeStyles(colors);
  const thumbnail = Math.min(88, Math.round(contentWidth * 0.21));
  const venues = useQuery({
    queryKey: ['home-venues'],
    queryFn: ({ signal }) => searchVenues(DEFAULT_VENUE_FILTERS, 3, signal),
  });
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={[column, styles.content, { gap }]}>
        <Reveal style={styles.header}>
          <Image source={require('../../../../assets/home-demo/avatar.jpg')} style={styles.avatar} />
          <View style={styles.greeting}>
            <Text style={styles.subtle}>Chào buổi sáng</Text>
            {!onGuestLogin && fullName ? <Text style={styles.bold}>{fullName}</Text> : null}
          </View>
          {onGuestLogin ? <View style={styles.guestBadge}>
            <Icon source="account-outline" size={14} color={colors.accent} /><Text style={styles.guestLabel}>Khách</Text>
          </View> : <NotificationBell />}
        </Reveal>

        {onGuestLogin && <MotionPressable accessibilityRole="button" onPress={onGuestLogin} style={styles.guestBanner}>
          <Icon source="information-outline" size={16} color={colors.accent} />
          <Text style={styles.guestCopy}>Đang xem với tư cách khách. Đăng nhập để đặt sân.</Text>
          <Icon source="chevron-right" size={16} color={colors.accent} />
        </MotionPressable>}
        <MotionPressable accessibilityRole="button" onPress={() => router.push('/venues')}>
          <Reveal order={1} style={styles.search}>
            <Icon source="magnify" size={19} color={colors.muted} />
            <Text style={styles.searchText}>Tìm sân, khu vực, quận...</Text>
            <View style={styles.filter}><Icon source="tune-variant" size={18} color={colors.accent} /></View>
          </Reveal>
        </MotionPressable>

        {__DEV__ ? <>
          {!onGuestLogin && <View style={styles.upcoming}>
            <View style={styles.rowBetween}>
              <Text style={styles.upcomingLabel}>SẮP DIỄN RA</Text>
              <Text style={styles.badge}>● Còn 2 giờ</Text>
            </View>
            <View style={styles.rowBetween}>
              <View style={styles.venueText}><Text style={styles.upcomingTitle}>Tân Bình Arena · Sân 3</Text>
                <Text style={styles.upcomingDetail}>Hôm nay · 18:00 – 19:30</Text></View>
              <View style={styles.arrow}><Icon source="arrow-top-right" size={18} color={coverInk} /></View>
            </View>
          </View>}
          <View style={styles.dates}>
            {['Hôm nay|12/05', 'T2|13/05', 'T3|14/05', 'T4|15/05'].map((date, index) => {
              const [day, number] = date.split('|');
              return <View key={date} style={[styles.date, index === 0 && styles.selectedDate]}>
                <Text style={[styles.dateLabel, index === 0 && styles.selectedLabel]}>{day}</Text>
                <Text style={[styles.dateNumber, index === 0 && styles.selectedNumber]}>{number}</Text>
              </View>;
            })}
          </View>
          <View style={[styles.promo, compact && styles.stackedPromo]}>
            <View style={compact ? styles.promoCopy : styles.venueText}><Text style={styles.promoTitle}>Giờ sáng giảm 20%</Text>
              <Text style={styles.promoDetails}>Áp dụng 06:00 – 10:00 các ngày trong tuần</Text></View>
            <View style={styles.promoButton}><Text style={styles.promoButtonText}>Dùng ngay  →</Text></View>
          </View>
        </> : null}
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Cơ sở sân cầu lông</Text>
          <MotionPressable accessibilityRole="button" onPress={() => router.push('/venues')}>
            <Text style={styles.subtle}>Xem tất cả  ›</Text>
          </MotionPressable>
        </View>
        {venues.isLoading && <ActivityIndicator />}
        {venues.isError && <>
          <Text style={styles.empty} accessibilityRole="alert">Không thể tải danh sách sân.</Text>
          <Button onPress={() => void venues.refetch()}>Thử lại</Button>
        </>}
        {venues.data?.length === 0 && <Text style={styles.empty}>Chưa có dữ liệu sân</Text>}
        {venues.data?.map((venue, index) => <MotionPressable key={venue.id} accessibilityRole="button"
          onPress={() => router.push({ pathname: '/venues/[id]', params: { id: venue.id } })}>
          <Reveal order={index + 1} style={styles.venue}>
            <Image source={venueImageFor(venue.id)} style={[styles.venueImage, { width: thumbnail }]} />
            <View style={styles.venueText}>
              <Text style={styles.bold}>{venue.name}</Text>
              <Text style={styles.details}>{venue.address} · {venue.activeCourtCount} sân</Text>
              <Text style={styles.price}>{formatVnd(venue.minPriceVnd)}/giờ</Text>
            </View>
          </Reveal>
        </MotionPressable>)}
      </ScrollView>
      <BottomNav active="home" isGuest={Boolean(onGuestLogin)} />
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
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface },
  greeting: { flex: 1, gap: 2 },
  subtle: { color: colors.muted, fontSize: 11 },
  bold: { color: colors.ink, fontSize: 14, fontFamily: fontFamily.semibold },
  search: { flexDirection: 'row', alignItems: 'center', minHeight: 50, borderRadius: 14, backgroundColor: colors.surface,
    paddingHorizontal: 14, paddingVertical: 8, gap: 10 },
  searchText: { flex: 1, color: colors.muted, fontSize: 13.5 },
  filter: { width: 30, height: 30, borderRadius: 9, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  upcoming: { backgroundColor: coverInk, borderRadius: 20, padding: 16, gap: 11 },
  rowBetween: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  upcomingLabel: { color: '#9CAAA5', letterSpacing: 1.4, fontSize: 10 },
  badge: { color: lime, backgroundColor: '#26352F', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12, fontSize: 10 },
  upcomingTitle: { color: '#FFF', fontSize: 14, fontFamily: fontFamily.semibold },
  upcomingDetail: { color: '#ABB8B3', fontSize: 11, marginTop: 4 },
  arrow: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#FFF', justifyContent: 'center', alignItems: 'center' },
  dates: { flexDirection: 'row', gap: 8 },
  date: { flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 9, paddingHorizontal: 2, borderRadius: 12,
    backgroundColor: colors.surface, gap: 3 },
  selectedDate: { backgroundColor: colors.ink },
  dateLabel: { color: colors.muted, fontSize: 10, textAlign: 'center' },
  selectedLabel: { color: colors.background },
  dateNumber: { color: colors.ink, fontSize: 13, fontFamily: fontFamily.semibold },
  selectedNumber: { color: colors.background },
  sectionTitle: { color: colors.ink, fontSize: 15, fontFamily: fontFamily.semibold },
  venue: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  venueImage: { aspectRatio: 1, borderRadius: 15 },
  venueText: { flex: 1, minWidth: 0, gap: 5 },
  details: { color: colors.muted, fontSize: 11 },
  price: { color: colors.accent, fontSize: 12, fontFamily: fontFamily.semibold },
  promo: { backgroundColor: lime, borderRadius: 20, paddingVertical: 16, paddingHorizontal: 18,
    flexDirection: 'row', alignItems: 'center', gap: 12 },
  stackedPromo: { flexDirection: 'column', alignItems: 'flex-start' },
  promoCopy: { gap: 5 },
  promoTitle: { color: coverInk, fontSize: 14, fontFamily: fontFamily.semibold },
  promoDetails: { color: '#465537', fontSize: 11, lineHeight: 16 },
  promoButton: { backgroundColor: coverInk, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20 },
  promoButtonText: { color: '#FFF', fontSize: 10, fontFamily: fontFamily.semibold },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 40 },
});

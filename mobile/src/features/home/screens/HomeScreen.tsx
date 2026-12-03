import type { PropsWithChildren } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NotificationBell } from '@/features/notifications/NotificationBell';

const green = '#07805F';
const ink = '#0E1613';
const muted = '#6D7C77';
const demoVenues = [
  { name: 'Tân Bình Arena', details: '1.2 km · 6 sân', image: require('../../../../assets/home-demo/tan-binh.jpg') },
  { name: 'Phú Nhuận Sport', details: '2.4 km · 4 sân', image: require('../../../../assets/home-demo/phu-nhuan.jpg') },
];
const tabs = [
  ['home-outline', 'Trang chủ'], ['magnify', 'Tìm sân'], ['calendar-check-outline', 'Lịch đặt'],
  ['chat-outline', 'Tin nhắn'], ['account-outline', 'Tài khoản'],
];

export function HomeScreen({ children }: PropsWithChildren) {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Image source={require('../../../../assets/home-demo/avatar.jpg')} style={styles.avatar} />
          <View style={styles.greeting}>
            <Text style={styles.subtle}>Chào buổi sáng</Text>
            <Text style={styles.bold}>{__DEV__ ? 'Nguyễn Minh' : 'Chào mừng bạn'}</Text>
          </View>
          <NotificationBell />
        </View>

        <View style={styles.search}>
          <Icon source="magnify" size={19} color={muted} />
          <Text style={styles.searchText}>Tìm sân, khu vực, quận...</Text>
          <View style={styles.filter}><Icon source="tune-variant" size={18} color={green} /></View>
        </View>

        {__DEV__ ? <>
          <Text style={styles.demo}>Dữ liệu minh họa</Text>
          <View style={styles.upcoming}>
            <View style={styles.rowBetween}>
              <Text style={styles.upcomingLabel}>SẮP DIỄN RA</Text>
              <Text style={styles.badge}>● Còn 2 giờ</Text>
            </View>
            <View style={styles.rowBetween}>
              <View><Text style={styles.upcomingTitle}>Tân Bình Arena · Sân 3</Text>
                <Text style={styles.upcomingDetail}>Hôm nay · 18:00 – 19:30</Text></View>
              <View style={styles.arrow}><Icon source="arrow-top-right" size={18} color={ink} /></View>
            </View>
          </View>
          <View style={styles.dates}>
            {['Hôm nay|12/05', 'T2|13/05', 'T3|14/05', 'T4|15/05'].map((date, index) => {
              const [day, number] = date.split('|');
              return <View key={date} style={[styles.date, index === 0 && styles.selectedDate]}>
                <Text style={[styles.dateLabel, index === 0 && styles.selectedLabel]}>{day}</Text>
                <Text style={[styles.dateNumber, index === 0 && styles.selectedNumber]}>{number}</Text>
              </View>;
            })}
          </View>
          <View style={styles.rowBetween}><Text style={styles.sectionTitle}>Sân gần bạn</Text><Text style={styles.subtle}>Xem tất cả  ›</Text></View>
          {demoVenues.map(venue => <View style={styles.venue} key={venue.name}>
            <Image source={venue.image} style={styles.venueImage} />
            <View style={styles.venueText}>
              <Text style={styles.bold}>{venue.name}</Text>
              <Text style={styles.details}><Text style={styles.rating}>☆ 4.9</Text>   {venue.details}</Text>
              <Text style={styles.price}>140k</Text>
            </View>
          </View>)}
          <View style={styles.promo}>
            <View style={styles.promoText}><Text style={styles.bold}>Giờ sáng giảm 20%</Text>
              <Text style={styles.promoDetails}>Áp dụng 06:00 – 10:00 các ngày trong tuần</Text></View>
            <View style={styles.promoButton}><Text style={styles.promoButtonText}>Dùng ngay  →</Text></View>
          </View>
        </> : <Text style={styles.empty}>Chưa có dữ liệu sân</Text>}
        {children}
      </ScrollView>
      <View style={styles.nav}>
        {tabs.map(([icon, label], index) => <View key={label} style={styles.navItem} accessibilityLabel={`${label}${index ? ', chưa khả dụng' : ''}`}>
          <Icon source={icon} size={22} color={index === 0 ? green : muted} />
          <Text style={[styles.navText, index === 0 && styles.navActive]}>{label}</Text>
        </View>)}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF' },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F3F5F4' },
  greeting: { flex: 1, gap: 2 },
  subtle: { color: muted, fontSize: 11 },
  bold: { color: ink, fontSize: 14, fontWeight: '700' },
  search: { flexDirection: 'row', alignItems: 'center', height: 50, borderRadius: 14, backgroundColor: '#F4F6F5', paddingHorizontal: 14, gap: 10 },
  searchText: { flex: 1, color: '#98A6A1', fontSize: 13 },
  filter: { width: 30, height: 30, borderRadius: 9, backgroundColor: '#E7F4EF', alignItems: 'center', justifyContent: 'center' },
  demo: { color: muted, fontSize: 10, marginBottom: -10 },
  upcoming: { backgroundColor: ink, borderRadius: 20, padding: 16, gap: 14 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  upcomingLabel: { color: '#9CAAA5', letterSpacing: 1.4, fontSize: 10 },
  badge: { color: '#D2F16A', backgroundColor: '#26352F', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12, fontSize: 10 },
  upcomingTitle: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  upcomingDetail: { color: '#ABB8B3', fontSize: 11, marginTop: 4 },
  arrow: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#FFF', justifyContent: 'center', alignItems: 'center' },
  dates: { flexDirection: 'row', gap: 8 },
  date: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: '#F3F5F4' },
  selectedDate: { backgroundColor: ink },
  dateLabel: { color: '#98A6A1', fontSize: 10 },
  selectedLabel: { color: '#A9B6B1' },
  dateNumber: { color: ink, fontSize: 13, fontWeight: '700', marginTop: 2 },
  selectedNumber: { color: '#FFF' },
  sectionTitle: { color: ink, fontSize: 15, fontWeight: '700' },
  venue: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  venueImage: { width: 72, height: 72, borderRadius: 15 },
  venueText: { gap: 5 },
  details: { color: muted, fontSize: 11 },
  rating: { color: ink, fontWeight: '600' },
  price: { color: green, fontSize: 12, fontWeight: '700' },
  promo: { backgroundColor: '#D7F36C', borderRadius: 20, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 8 },
  promoText: { flex: 1, gap: 6 },
  promoDetails: { color: '#465537', fontSize: 11, lineHeight: 16 },
  promoButton: { backgroundColor: ink, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20 },
  promoButtonText: { color: '#FFF', fontSize: 10, fontWeight: '600' },
  empty: { color: muted, textAlign: 'center', marginTop: 40 },
  nav: { borderTopWidth: 1, borderTopColor: '#E7EBE9', flexDirection: 'row', paddingTop: 10, paddingBottom: 5 },
  navItem: { flex: 1, alignItems: 'center', gap: 4 },
  navText: { color: muted, fontSize: 9 },
  navActive: { color: green, fontWeight: '700' },
});

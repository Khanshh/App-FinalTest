import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Icon, Snackbar, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useOwner } from '../OwnerProvider';
import type { OwnerBookingDetail } from '../types';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KH';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatVnd(value: string): string {
  const digits = value.replace(/[^\d]/g, '');
  if (!digits) return '0đ';
  return `${digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

function formatDisplayDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const todayIso = new Date().toISOString().slice(0, 10);
  const formatted = `${parts[2]}/${parts[1]}/${parts[0]}`;
  return iso === todayIso ? `Hôm nay, ${formatted}` : formatted;
}

function formatTimelineTime(iso: string | null): string {
  if (!iso) return 'Đang chờ';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} · ${hh}:${min}`;
}

export function OwnerBookingDetailScreen() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { getBookingDetail } = useOwner();

  const [detail, setDetail] = useState<OwnerBookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!id) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const result = await getBookingDetail(id);
        if (active) setDetail(result);
      } catch {
        if (active) setDetail(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [getBookingDetail, id]);

  async function handleCall() {
    if (!detail?.customerPhone) return;
    const telUrl = `tel:${detail.customerPhone.replace(/\s+/g, '')}`;
    try {
      await Linking.openURL(telUrl);
    } catch {
      setNotice(`Số điện thoại khách: ${detail.customerPhone}`);
    }
  }

  async function handleSms() {
    if (!detail?.customerPhone) return;
    const smsUrl = `sms:${detail.customerPhone.replace(/\s+/g, '')}`;
    try {
      await Linking.openURL(smsUrl);
    } catch {
      setNotice(`Nhắn tin tới ${detail.customerName}`);
    }
  }

  const statusLabel =
    detail?.status === 'CONFIRMED'
      ? 'Đã xác nhận'
      : detail?.status === 'PENDING'
        ? 'Chờ thanh toán'
        : detail?.status === 'CANCELLED'
          ? 'Đã hủy'
          : 'Hoàn thành';

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.surface }]}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Icon source="arrow-left" size={20} color="#111827" />
        </Pressable>
        <Text variant="titleMedium" style={styles.headerTitle}>
          Chi tiết lượt đặt
        </Text>
        <View style={styles.statusPill}>
          <Text style={styles.statusPillText}>{statusLabel}</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color="#176B50" />
        </View>
      ) : !detail ? (
        <View style={styles.loadingWrap}>
          <Text>Không tìm thấy lượt đặt.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.customerCard}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarInitials}>{initialsOf(detail.customerName)}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.customerName}>{detail.customerName}</Text>
              <Text style={styles.customerPhone}>{detail.customerPhone}</Text>
            </View>
            <Pressable
              onPress={handleCall}
              style={styles.actionCircle}
              accessibilityRole="button"
              accessibilityLabel="Gọi điện cho khách"
            >
              <Icon source="phone-outline" size={18} color="#176B50" />
            </Pressable>
            <Pressable
              onPress={handleSms}
              style={styles.actionCircle}
              accessibilityRole="button"
              accessibilityLabel="Nhắn tin cho khách"
            >
              <Icon source="message-text-outline" size={18} color="#111827" />
            </Pressable>
          </View>

          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Cơ sở</Text>
              <Text style={styles.infoValue}>{detail.venueName}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Sân</Text>
              <Text style={styles.infoValue}>
                {detail.courtName} · {detail.courtCategory}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Ngày</Text>
              <Text style={styles.infoValue}>{formatDisplayDate(detail.bookingDate)}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Khung giờ</Text>
              <Text style={[styles.infoValue, { color: '#176B50' }]}>
                {detail.startTime} - {detail.endTime}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Số người</Text>
              <Text style={styles.infoValue}>
                {detail.playerCount === null ? 'Chưa cập nhật' : `${detail.playerCount} người`}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Mã đặt sân</Text>
              <Text style={styles.infoValue}>{detail.bookingCode}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Thanh toán</Text>
              <Text style={styles.infoValue}>
                {detail.paymentStatus === 'PAID' ? 'Đã thanh toán'
                  : detail.paymentStatus === 'REFUNDED' ? 'Đã hoàn tiền'
                  : detail.paymentStatus === 'PENDING' ? 'Chờ thanh toán' : 'Chưa có dữ liệu'}
                {detail.totalPriceVnd === null ? '' : ` · ${formatVnd(detail.totalPriceVnd)}`}
              </Text>
            </View>

            {detail.customerNote ? (
              <>
                <View style={styles.divider} />
                <View style={{ gap: 4 }}>
                  <Text style={styles.noteLabel}>Ghi chú của khách</Text>
                  <Text style={styles.noteBody}>{detail.customerNote}</Text>
                </View>
              </>
            ) : null}
          </View>

          <View style={styles.paymentBanner}>
            <Icon source="check-decagram-outline" size={18} color="#176B50" />
            <Text style={styles.paymentBannerText}>
              {detail.paymentStatus === 'PAID'
                ? 'Đã thanh toán đủ — không cần thu tiền tại sân.'
                : 'Vui lòng đối soát thanh toán trước khi khách vào sân.'}
            </Text>
          </View>

          <View style={styles.timelineCard}>
            <View style={styles.timelineHeader}>
              <Text style={styles.timelineHeaderTitle}>Lịch sử lượt đặt</Text>
              <Text style={styles.timelineHeaderCode}>{detail.bookingCode}</Text>
            </View>
            {detail.timeline.map((ev) => {
              const iconName =
                ev.key === 'BOOKED'
                  ? 'calendar-check-outline'
                  : ev.key === 'PAID'
                    ? 'credit-card-check-outline'
                    : 'bell-ring-outline';
              return (
                <View key={ev.key} style={styles.timelineRow}>
                  <Icon source={iconName} size={16} color="#4B5563" />
                  <Text style={styles.timelineLabel}>{ev.label}</Text>
                  <Text style={styles.timelineTime}>{formatTimelineTime(ev.timestamp)}</Text>
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}

      <Snackbar visible={Boolean(notice)} onDismiss={() => setNotice('')} duration={2200}>
        {notice}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontWeight: '700', color: '#111827', fontSize: 18 },
  statusPill: {
    backgroundColor: '#E9F5EF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusPillText: { fontSize: 11, fontWeight: '700', color: '#176B50' },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 14 },
  customerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F3F4F6',
    borderRadius: 16,
    padding: 14,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { fontSize: 15, fontWeight: '700', color: '#176B50' },
  customerName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  customerPhone: { fontSize: 12, color: '#6B7280' },
  actionCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCard: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    padding: 16,
    gap: 12,
    backgroundColor: '#FFFFFF',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  infoLabel: { fontSize: 13, color: '#6B7280' },
  infoValue: { fontSize: 13, fontWeight: '700', color: '#111827', textAlign: 'right' },
  divider: { height: 1, backgroundColor: '#F3F4F6', marginVertical: 2 },
  noteLabel: { fontSize: 12, color: '#6B7280' },
  noteBody: { fontSize: 13, color: '#111827', lineHeight: 19 },
  paymentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#E9F5EF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  paymentBannerText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#176B50' },
  timelineCard: {
    backgroundColor: '#F3F4F6',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  timelineHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timelineHeaderTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  timelineHeaderCode: { fontSize: 12, color: '#6B7280' },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  timelineLabel: { flex: 1, fontSize: 13, color: '#374151' },
  timelineTime: { fontSize: 12, color: '#6B7280' },
});

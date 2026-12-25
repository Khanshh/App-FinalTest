import { SectionTitle } from '@/components/CourtDetails';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Icon, Snackbar, Text, useTheme, type MD3Theme } from 'react-native-paper';
import { detailHeading, fontFamily, radius, touchTarget } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { messagesApi, messageInboxKey } from '@/features/messages/api';
import { useOwner } from '../OwnerProvider';
import { useSession } from '@/features/auth/SessionProvider';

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
  const { colors } = theme;
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { horizontalInset } = usePageLayout();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { getBookingDetail } = useOwner();

  const { session } = useSession();
  const [notice, setNotice] = useState('');
  const key = ['owner-booking', session?.userId, id];
  const { data: detail, isLoading: loading } = useQuery({
    queryKey: key,
    enabled: Boolean(session && id),
    queryFn: () => getBookingDetail(id!),
    refetchInterval: query => query.state.data?.status === 'PENDING' ? 5_000 : false,
    retry: false,
  });
  async function handleCall() {
    if (!detail?.customerPhone) return;
    const telUrl = `tel:${detail.customerPhone.replace(/\s+/g, '')}`;
    try {
      await Linking.openURL(telUrl);
    } catch {
      setNotice(`Số điện thoại khách: ${detail.customerPhone}`);
    }
  }

  const client = useQueryClient();
  const chat = useMutation({
    mutationFn: () => messagesApi.openVenue(session!.accessToken, detail!.venueId, detail!.id),
    onError: error => setNotice(error.message),
  });

  const statusLabel =
    detail?.status === 'CONFIRMED'
      ? 'Đã xác nhận'
      : detail?.status === 'PENDING'
        ? 'Chờ xác nhận'
        : detail?.status === 'CANCELLED'
          ? 'Đã hủy'
          : detail ? 'Hoàn thành' : '';

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { paddingHorizontal: horizontalInset, paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Icon source="arrow-left" size={20} color={colors.onSurface} />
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
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : !detail ? (
        <View style={styles.loadingWrap}>
          <Text>Không tìm thấy lượt đặt.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.content, { paddingHorizontal: horizontalInset, paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
          <View style={[styles.customerCard, { backgroundColor: colors.primaryContainer }]}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarInitials}>{initialsOf(detail.customerName)}</Text>
            </View>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 120, gap: 2 }}>
              <Text style={styles.customerName}>{detail.customerName}</Text>
              <Text style={styles.customerPhone}>{detail.customerPhone}</Text>
            </View>
            {!!detail.customerPhone && <Pressable
              onPress={handleCall}
              style={styles.actionCircle}
              accessibilityRole="button"
              accessibilityLabel="Gọi điện cho khách"
            >
              <Icon source="phone-outline" size={18} color={colors.primary} />
            </Pressable>}
            <Pressable
              disabled={chat.isPending}
              onPress={() => chat.mutate(undefined, {
                onSuccess: ({ id: conversationId }) => {
                  void client.invalidateQueries({ queryKey: messageInboxKey(session!.userId, 'owner') });
                  router.push({ pathname: '/messages/[conversationId]', params: { conversationId } });
                },
              })}
              style={styles.actionCircle}
              accessibilityRole="button"
              accessibilityLabel="Nhắn tin cho khách"
            >
              <Icon source="message-text-outline" size={18} color={colors.onSurface} />
            </Pressable>
          </View>

          <SectionTitle>Thông tin đặt sân</SectionTitle>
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
              <Text style={[styles.infoValue, { color: colors.primary, fontSize: 18, fontVariant: ['tabular-nums'] }]}>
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
            <Icon source="check-decagram-outline" size={18} color={colors.primary} />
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
                  <Icon source={iconName} size={16} color={colors.onSurfaceVariant} />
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

const makeStyles = (colors: MD3Theme['colors']) => StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  backButton: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: 24,
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { ...detailHeading, flex: 1, color: colors.onSurface },
  statusPill: {
    maxWidth: '36%',
    backgroundColor: colors.primaryContainer,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusPillText: { fontSize: 12, fontFamily: fontFamily.semibold, color: colors.primary },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 16 },
  customerCard: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surfaceVariant,
    borderRadius: 16,
    padding: 14,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { fontSize: 16, fontFamily: fontFamily.semibold, color: colors.primary },
  customerName: { fontSize: 18, fontFamily: fontFamily.semibold, color: colors.onSurface },
  customerPhone: { fontSize: 15, color: colors.onSurfaceVariant },
  actionCircle: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: 24,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCard: {
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: 16,
    padding: 16,
    gap: 12,
    backgroundColor: colors.surface,
  },
  infoRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  infoLabel: { fontSize: 14, color: colors.onSurfaceVariant },
  infoValue: { flexShrink: 1, fontSize: 14, fontFamily: fontFamily.semibold, color: colors.onSurface, textAlign: 'right' },
  divider: { height: 1, backgroundColor: colors.surfaceVariant, marginVertical: 2 },
  noteLabel: { fontSize: 13, color: colors.onSurfaceVariant },
  noteBody: { fontSize: 14, color: colors.onSurface, lineHeight: 19 },
  paymentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.primaryContainer,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  paymentBannerText: { flex: 1, fontSize: 13, fontFamily: fontFamily.semibold, color: colors.primary },
  timelineCard: {
    backgroundColor: colors.surfaceVariant,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  timelineHeader: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timelineHeaderTitle: { flexShrink: 1, fontSize: 14, fontFamily: fontFamily.semibold, color: colors.onSurface },
  timelineHeaderCode: { flexShrink: 1, fontSize: 13, color: colors.onSurfaceVariant },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  timelineLabel: { flex: 1, fontSize: 14, color: colors.onSurface },
  timelineTime: { fontSize: 13, color: colors.onSurfaceVariant },
});

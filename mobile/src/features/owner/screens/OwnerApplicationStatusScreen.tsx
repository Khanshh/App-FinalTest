import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Icon, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useOwner } from '../OwnerProvider';

function formatVnd(value: string): string {
  const digits = value.replace(/[^\d]/g, '');
  if (!digits) return '0đ';
  return `${digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} · ${hh}:${min}`;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function OwnerApplicationStatusScreen() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { latestApplication, autoApproveApplication } = useOwner();
  const [approving, setApproving] = useState(false);
  const triggeredIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!__DEV__ || !latestApplication || latestApplication.status !== 'PENDING') return;
    if (triggeredIdRef.current === latestApplication.id) return;

    const appId = latestApplication.id;
    const timer = setTimeout(() => {
      triggeredIdRef.current = appId;
      setApproving(true);
      void autoApproveApplication(appId).finally(() => {
        setApproving(false);
      });
    }, 2000);

    return () => clearTimeout(timer);
  }, [autoApproveApplication, latestApplication]);

  if (!latestApplication) {
    return (
      <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
          <Pressable
            onPress={() => router.back()}
            style={styles.backButton}
            accessibilityRole="button"
          >
            <Icon source="arrow-left" size={20} color="#111827" />
          </Pressable>
          <Text
            variant="titleMedium"
            style={[styles.headerTitle, { color: theme.colors.onBackground }]}
          >
            Hồ sơ của bạn
          </Text>
        </View>
        <View style={styles.emptyWrap}>
          <Icon source="file-document-outline" size={44} color="#9CA3AF" />
          <Text style={[styles.emptyTitle, { color: theme.colors.onSurfaceVariant }]}>
            Bạn chưa gửi hồ sơ chủ sân
          </Text>
          <Pressable
            onPress={() => router.replace('/owner/apply')}
            style={styles.primaryBtn}
            accessibilityRole="button"
          >
            <Text style={styles.primaryBtnText}>Đăng ký làm chủ sân</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const isPending = latestApplication.status === 'PENDING';
  const isApproved = latestApplication.status === 'APPROVED';
  const isRejected = latestApplication.status === 'REJECTED';

  const statusHeadline = isApproved
    ? 'Hồ sơ đã được duyệt'
    : isRejected
      ? 'Hồ sơ cần bổ sung thông tin'
      : approving
        ? 'Hệ thống đang tự động duyệt...'
        : 'Đang chờ hệ thống duyệt';

  const statusIcon = isApproved
    ? 'check-circle-outline'
    : isRejected
      ? 'alert-circle-outline'
      : 'timer-sand';

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Icon source="arrow-left" size={20} color="#111827" />
        </Pressable>
        <Text
          variant="titleMedium"
          style={[styles.headerTitle, { color: theme.colors.onBackground }]}
        >
          Hồ sơ của bạn
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.statusCard, isApproved && styles.statusCardApproved]}>
          <View style={styles.statusIconCircle}>
            {approving ? (
              <ActivityIndicator size="small" color="#176B50" />
            ) : (
              <Icon
                source={statusIcon}
                size={22}
                color={isRejected ? '#C62828' : '#176B50'}
              />
            )}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.statusTitle}>{statusHeadline}</Text>
            <Text style={styles.statusSubtitle}>
              Mã #{latestApplication.applicationCode} · {formatShortDate(latestApplication.createdAt)}
            </Text>
          </View>
        </View>

        {isRejected && latestApplication.rejectionReason ? (
          <View style={styles.rejectionBox}>
            <Icon source="information-outline" size={18} color="#C62828" />
            <Text style={styles.rejectionText}>
              Lý do từ chối: {latestApplication.rejectionReason}
            </Text>
          </View>
        ) : null}

        <View style={styles.timelineCard}>
          <View style={styles.timelineRow}>
            <View style={styles.timelineTrack}>
              <View style={[styles.dotFilled, { backgroundColor: '#176B50' }]} />
              <View style={[styles.lineSegment, { backgroundColor: '#176B50' }]} />
            </View>
            <View style={styles.timelineBody}>
              <Text style={styles.timelineTitle}>Đã gửi hồ sơ</Text>
              <Text style={styles.timelineSub}>{formatDateTime(latestApplication.createdAt)}</Text>
            </View>
          </View>

          <View style={styles.timelineRow}>
            <View style={styles.timelineTrack}>
              <View
                style={[
                  styles.dotRing,
                  {
                    borderColor: '#176B50',
                    backgroundColor: isPending ? '#FFFFFF' : '#176B50',
                  },
                ]}
              />
              <View
                style={[
                  styles.lineSegment,
                  { backgroundColor: isApproved ? '#176B50' : '#E5E7EB' },
                ]}
              />
            </View>
            <View style={styles.timelineBody}>
              <Text style={styles.timelineTitle}>
                {isApproved ? 'Hệ thống đã xét duyệt' : 'Hệ thống đang tự động xét duyệt'}
              </Text>
              <Text style={styles.timelineSub}>
                {isApproved && latestApplication.reviewedAt
                  ? formatDateTime(latestApplication.reviewedAt)
                  : 'Tự động duyệt ngay sau khi kiểm tra hồ sơ'}
              </Text>
            </View>
          </View>

          <View style={styles.timelineRow}>
            <View style={styles.timelineTrack}>
              <View
                style={[
                  styles.dotRing,
                  {
                    borderColor: isApproved ? '#176B50' : '#D1D5DB',
                    backgroundColor: isApproved ? '#176B50' : '#FFFFFF',
                  },
                ]}
              />
            </View>
            <View style={styles.timelineBodyLast}>
              <Text style={[styles.timelineTitle, !isApproved && { color: '#6B7280' }]}>
                {isApproved ? 'Đã kích hoạt quyền Chủ sân' : 'Kết quả duyệt'}
              </Text>
              <Text style={styles.timelineSub}>
                {isApproved
                  ? 'Cơ sở ban đầu đã được tạo, bạn có thể quản lý sân ngay.'
                  : 'Thông báo kết quả và kích hoạt tài khoản chủ sân'}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Tên cơ sở</Text>
            <Text style={styles.summaryValue}>{latestApplication.venueName}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Chủ đăng ký</Text>
            <Text style={styles.summaryValue}>{latestApplication.applicantName}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Giá sân</Text>
            <Text style={styles.summaryValue}>
              {formatVnd(latestApplication.hourlyPriceVnd)} / giờ
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Địa chỉ</Text>
            <Text style={[styles.summaryValue, styles.summaryValueMultiline]}>
              {latestApplication.address}
            </Text>
          </View>
        </View>

        {!isApproved ? (
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/owner/apply',
                params: { editId: latestApplication.id },
              })
            }
            style={styles.editButton}
            accessibilityRole="button"
          >
            <Icon source="pencil-outline" size={16} color="#111827" />
            <Text style={styles.editButtonText}>Sửa hồ sơ</Text>
          </Pressable>
        ) : null}

        <View style={[styles.noticeBar, isApproved && styles.noticeBarApproved]}>
          <Icon
            source={isApproved ? 'check-decagram-outline' : 'bell-outline'}
            size={16}
            color={isApproved ? '#176B50' : '#6B7280'}
          />
          <Text style={[styles.noticeText, isApproved && { color: '#176B50', fontWeight: '600' }]}>
            {isApproved
              ? 'Hồ sơ đã được hệ thống tự động duyệt! Bạn đã có quyền Chủ sân.'
              : 'Hệ thống sẽ tự động duyệt hồ sơ ngay sau khi bạn xem lại thông tin.'}
          </Text>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            paddingBottom: Math.max(insets.bottom, 16),
            backgroundColor: theme.colors.surface,
            borderTopColor: theme.colors.outlineVariant,
          },
        ]}
      >
        {isApproved ? (
          <View style={{ gap: 10 }}>
            <Pressable
              onPress={() => router.replace('/owner/venues')}
              style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
            >
              <Text style={styles.primaryBtnText}>Vào Quản lý sân</Text>
              <Icon source="storefront-outline" size={18} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={() => router.replace('/account')}
              style={styles.secondaryBtn}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryBtnText}>Về tài khoản</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => router.replace('/account')}
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <Text style={styles.primaryBtnText}>Về tài khoản</Text>
            <Icon source="account-outline" size={18} color="#FFFFFF" />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
  headerTitle: { fontWeight: '700', fontSize: 18 },
  content: { paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F3F4F6',
    borderRadius: 16,
    padding: 14,
  },
  statusCardApproved: {
    backgroundColor: '#E9F5EF',
  },
  statusIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTitle: { fontWeight: '700', fontSize: 15, color: '#111827' },
  statusSubtitle: { fontSize: 12, color: '#6B7280' },
  rejectionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FDECEC',
    borderRadius: 12,
    padding: 12,
  },
  rejectionText: { flex: 1, fontSize: 13, color: '#8E1B1B' },
  timelineCard: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    padding: 16,
    backgroundColor: '#FFFFFF',
  },
  timelineRow: { flexDirection: 'row', gap: 12 },
  timelineTrack: { alignItems: 'center', width: 18 },
  dotFilled: { width: 12, height: 12, borderRadius: 6, marginTop: 3 },
  dotRing: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, marginTop: 3 },
  lineSegment: { width: 2, flex: 1, minHeight: 28, marginVertical: 3 },
  timelineBody: { flex: 1, paddingBottom: 16, gap: 2 },
  timelineBodyLast: { flex: 1, gap: 2 },
  timelineTitle: { fontWeight: '700', fontSize: 14, color: '#111827' },
  timelineSub: { fontSize: 12, color: '#6B7280', lineHeight: 17 },
  summaryCard: {
    backgroundColor: '#F3F4F6',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
  },
  summaryLabel: { fontSize: 13, color: '#6B7280' },
  summaryValue: { fontSize: 13, fontWeight: '700', color: '#111827', textAlign: 'right' },
  summaryValueMultiline: { flex: 1 },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 14,
    paddingVertical: 13,
    backgroundColor: '#FFFFFF',
  },
  editButtonText: { fontSize: 14, fontWeight: '600', color: '#111827' },
  noticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  noticeBarApproved: {
    backgroundColor: '#E9F5EF',
    borderColor: '#C6E7D6',
  },
  noticeText: { flex: 1, fontSize: 12, color: '#6B7280' },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#176B50',
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 20,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  secondaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 14,
    paddingVertical: 13,
    backgroundColor: '#FFFFFF',
  },
  secondaryBtnText: { color: '#111827', fontWeight: '600', fontSize: 14 },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 14,
  },
  emptyTitle: { fontSize: 15, fontWeight: '600' },
});

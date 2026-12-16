import { router } from 'expo-router';
import type { PropsWithChildren, ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions, type ImageSourcePropType, type TextProps } from 'react-native';
import { Button, Icon } from 'react-native-paper';

import { Screen } from '@/components/Screen';
import { usePageLayout } from '@/theme/usePageLayout';
import { fontFamily, useDesignColors } from '@/theme/theme';
import { formatVnd } from '@/features/venues/searchLogic';
import { venueImageFor } from '@/features/venues/venueImages';
import type { BookingQuote, Checkout } from './api';
import { dateLabel, timeLabel } from './time';

type Tone = 'ink' | 'muted' | 'faint' | 'accent' | 'onAccent';

export const previewQr: ImageSourcePropType = require('../../../assets/booking-preview-qr.png');

export function BookingText({ size = 12, strong = false, tone = 'ink', style, ...props }: TextProps & {
  size?: number; strong?: boolean; tone?: Tone;
}) {
  const colors = useDesignColors();
  return <Text {...props} style={[
    { color: colors[tone], fontSize: size, fontFamily: strong ? fontFamily.semibold : fontFamily.regular,
      includeFontPadding: false },
    style,
  ]} />;
}

export function BookingFrame({ title, action, footer, children }: PropsWithChildren<{
  title: string; action?: ReactNode; footer?: ReactNode;
}>) {
  return (
    <Screen safeTop spacing={12} footer={footer}>
      <View style={styles.header}>
        <RoundIcon icon="arrow-left" label="Quay lại" onPress={() => {
          if (router.canGoBack()) router.back();
          else router.replace('/home');
        }} />
        <BookingText accessibilityRole="header" strong size={16} style={styles.headerTitle}>{title}</BookingText>
        {action}
      </View>
      {children}
    </Screen>
  );
}

export function RoundIcon({ icon, label, onPress }: { icon: string; label: string; onPress?: () => void }) {
  const colors = useDesignColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!onPress}
      accessibilityState={{ disabled: !onPress }} hitSlop={5} onPress={onPress}
      style={[styles.roundIcon, { backgroundColor: colors.surface }]}>
      <Icon source={icon} size={17} color={colors.ink} />
    </Pressable>
  );
}

function Divider() {
  const colors = useDesignColors();
  return <View style={[styles.divider, { backgroundColor: colors.line }]} />;
}

function Detail({ label, children }: PropsWithChildren<{ label: string }>) {
  return <View style={styles.detail}>
    <BookingText tone="muted" size={10}>{label}</BookingText>
    {children}
  </View>;
}

function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? (rest ? `${hours} giờ ${rest} phút` : `${hours} giờ`) : `${minutes} phút`;
}

export function BookingSummary({ quote, players, onPlayersChange, busy, preview }: {
  quote: BookingQuote; players: string; onPlayersChange: (value: string) => void;
  busy: boolean; preview: boolean;
}) {
  const colors = useDesignColors();
  return (
    <View style={[styles.summary, { backgroundColor: colors.surface }]}>
      <View style={styles.summaryTop}>
        <Image source={venueImageFor(quote.venue.id)} style={styles.thumb} />
        <View style={styles.grow}>
          <BookingText strong size={14}>{quote.venue.name}</BookingText>
          <BookingText tone="muted" size={11} style={styles.subtitle}>
            {[quote.court.name, quote.court.description].filter(Boolean).join(' · ')}
          </BookingText>
        </View>
        <View style={[styles.badge, { backgroundColor: colors.background }]}>
          <BookingText tone="accent" strong size={10}>{preview ? 'Đã giữ chỗ' : 'Chưa giữ chỗ'}</BookingText>
        </View>
      </View>
      {quote.venue.address && <BookingText tone="muted" size={11}>{quote.venue.address}</BookingText>}
      <Divider />
      <View style={styles.detailsRow}>
        <Detail label="Ngày"><BookingText strong>{dateLabel(quote.startsAt)}</BookingText></Detail>
        <Detail label="Giờ"><BookingText strong>{timeLabel(quote.startsAt)} – {timeLabel(quote.endsAt)}</BookingText></Detail>
      </View>
      <View style={styles.detailsRow}>
        <Detail label="Thời lượng"><BookingText strong>{durationLabel(quote.durationMinutes)}</BookingText></Detail>
        <Detail label="Số người">
          <View style={styles.playerRow}>
            <TextInput accessibilityLabel="Số người" keyboardType="number-pad" returnKeyType="done"
              value={players} onChangeText={onPlayersChange} editable={!busy} selectionColor={colors.accent}
              style={[styles.player, { color: colors.ink, borderBottomColor: colors.line }]} />
            <BookingText strong>người</BookingText>
          </View>
        </Detail>
      </View>
      <Detail label="Đơn giá"><BookingText strong>{formatVnd(quote.hourlyPriceVnd)}/giờ</BookingText></Detail>
    </View>
  );
}

export function Booker({ name, phone }: { name: string; phone?: string }) {
  const colors = useDesignColors();
  const words = name.trim().split(/\s+/);
  const initials = (words.length > 1 ? words[0][0] + words[words.length - 1][0] : name.slice(0, 2)).toUpperCase();
  return (
    <>
      <BookingText strong size={13}>Người đặt sân</BookingText>
      <View style={[styles.booker, { borderColor: colors.line }]}>
        <View style={[styles.avatar, { backgroundColor: colors.accentSoft }]}>
          <BookingText strong tone="accent" size={11}>{initials}</BookingText>
        </View>
        <View style={styles.grow}>
          <BookingText strong size={13}>{name}</BookingText>
          {phone && <BookingText tone="muted" size={11}>{phone}</BookingText>}
        </View>
      </View>
    </>
  );
}

export function CheckoutDetails({ preview, onQr }: { preview: boolean; onQr: () => void }) {
  const colors = useDesignColors();
  return (
    <>
      <View accessible accessibilityRole="button" accessibilityState={{ disabled: true }}
        accessibilityLabel="Thêm mã ưu đãi, chưa khả dụng" style={[styles.voucher, { borderColor: colors.line }]}>
        <View style={[styles.voucherIcon, { backgroundColor: colors.accentSoft }]}>
          <Icon source="ticket-percent-outline" size={15} color={colors.accent} />
        </View>
        <BookingText tone="muted" size={13} style={styles.grow}>Thêm mã ưu đãi</BookingText>
        <Icon source="chevron-right" size={16} color={colors.faint} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Mã QR thanh toán" onPress={onQr}
        style={[styles.qrPreview, { backgroundColor: colors.surface }]}>
        <View style={styles.qrThumbnail}>
          {preview
            ? <Image source={previewQr} style={styles.thumbnailImage} />
            : <Icon source="qrcode" size={36} color="#0E1613" />}
        </View>
        <View style={styles.grow}>
          <BookingText strong size={13}>Mã QR thanh toán</BookingText>
          <BookingText tone="muted" size={10} style={styles.subtitle}>
            {preview ? 'Hiệu lực 10 phút · SHT 2849' : 'Hiệu lực 10 phút sau khi giữ chỗ'}
          </BookingText>
        </View>
        <Icon source="chevron-right" size={16} color={colors.faint} />
      </Pressable>
    </>
  );
}

export function BookingFooter({ total, label, disabled, busy, preview, onPress }: {
  total: string; label: string; disabled: boolean; busy: boolean; preview: boolean; onPress: () => void;
}) {
  const colors = useDesignColors();
  const { column, contentWidth } = usePageLayout();
  const { fontScale } = useWindowDimensions();
  const compact = contentWidth / fontScale < 272;
  return (
    <View style={[styles.footer, { borderColor: colors.line, backgroundColor: colors.background }]}>
      <View style={[column, styles.footerRow, compact && styles.footerCompact]}>
        <View style={[styles.total, !compact && styles.grow]}>
          <BookingText tone="muted" size={11}>Tổng cộng</BookingText>
          <View style={styles.amountRow}>
            <BookingText strong size={19} style={styles.totalAmount}>{formatVnd(total)}</BookingText>
            {preview && <BookingText tone="muted" size={10}>đã gồm phí</BookingText>}
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled, busy }} disabled={disabled}
          onPress={onPress} style={[
            styles.payButton, { backgroundColor: colors.accent },
            compact ? styles.payWide : { width: Math.min(150, contentWidth * 0.48) },
            disabled && styles.disabled,
          ]}>
          <BookingText strong tone="onAccent" size={14} style={styles.payLabel}>{busy ? 'Đang giữ chỗ…' : label}</BookingText>
          <Icon source="qrcode" size={17} color={colors.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

export function PaymentAmount({ amount, remaining }: { amount: string; remaining: number }) {
  const colors = useDesignColors();
  const minutes = String(Math.floor(remaining / 60)).padStart(2, '0');
  const seconds = String(remaining % 60).padStart(2, '0');
  return (
    <View style={styles.paymentAmount}>
      <BookingText tone="muted" strong size={11} style={styles.amountLabel}>SỐ TIỀN CẦN THANH TOÁN</BookingText>
      <BookingText strong size={30} style={styles.paymentTotal}>{formatVnd(amount)}</BookingText>
      <View style={[styles.countdown, { backgroundColor: colors.accentSoft }]}>
        <Icon source="timer-outline" size={13} color={colors.accent} />
        <BookingText tone="accent" strong size={11} style={styles.growIfNeeded}>
          {remaining > 0 ? `Mã hết hạn sau ${minutes}:${seconds}` : 'Đang kiểm tra trạng thái giữ chỗ…'}
        </BookingText>
      </View>
    </View>
  );
}

export function QrCard({ source, error, onError, onRetry }: {
  source: ImageSourcePropType; error: boolean; onError: () => void; onRetry: () => void;
}) {
  const colors = useDesignColors();
  const { contentWidth } = usePageLayout();
  const qrSize = Math.min(200, contentWidth - 32);
  return (
    <View style={[styles.qrCard, { backgroundColor: colors.surface }]}>
      {error ? <>
        <BookingText tone="muted" style={styles.centerText}>Chưa tải được QR. Dùng thông tin chuyển khoản bên dưới.</BookingText>
        <Button onPress={onRetry}>Tải lại QR</Button>
      </>
        : <View style={[styles.qrBox, { width: qrSize, height: qrSize }]}>
          <Image source={source} resizeMode="contain" accessibilityLabel="Mã QR thanh toán"
            style={{ width: qrSize - 24, height: qrSize - 24 }} onError={onError} />
        </View>}
      <BookingText tone="muted" size={11} style={styles.centerText}>
        Quét mã bằng app ngân hàng. Đơn tự xác nhận khi nhận được giao dịch.
      </BookingText>
    </View>
  );
}

export function BookingOrderDetails({ checkout }: { checkout: Checkout }) {
  const colors = useDesignColors();
  const { quote } = checkout;
  return (
    <View style={[styles.summary, { backgroundColor: colors.surface }]}>
      <Detail label="Mã đặt sân"><BookingText strong>{checkout.bookingCode}</BookingText></Detail>
      <BookingText strong size={14}>{quote.venue.name} · {quote.court.name}</BookingText>
      <BookingText>{dateLabel(quote.startsAt)} · {timeLabel(quote.startsAt)} – {timeLabel(quote.endsAt)}</BookingText>
    </View>
  );
}

function CopyRow({ label, value, actionLabel, onCopy, disabled }: {
  label: string; value: string; actionLabel: string; onCopy: () => void; disabled: boolean;
}) {
  const colors = useDesignColors();
  return (
    <View style={styles.copyRow}>
      <BookingText tone="muted">{label}</BookingText>
      <BookingText strong selectable style={styles.copyValue}>{value}</BookingText>
      <Pressable accessibilityLabel={actionLabel} accessibilityRole="button" disabled={disabled}
        accessibilityState={{ disabled }} hitSlop={4} onPress={onCopy} style={styles.copyAction}>
        <View style={[styles.copyIcon, { backgroundColor: colors.background }]}>
          <Icon source="content-copy" size={13} color={colors.muted} />
        </View>
      </Pressable>
    </View>
  );
}

export function PaymentDetails({ payment, disabled, onCopy }: {
  payment: NonNullable<Checkout['payment']>;
  disabled: boolean; onCopy: (value: string, message: string) => void;
}) {
  const colors = useDesignColors();
  return (
    <View style={[styles.paymentInfo, { backgroundColor: colors.surface }]}>
      <CopyRow label="Ngân hàng" value={payment.bankName} disabled={disabled} actionLabel="Sao chép ngân hàng"
        onCopy={() => onCopy(payment.bankName, 'Đã sao chép ngân hàng.')} />
      <CopyRow label="Số tài khoản" value={payment.accountNumber} disabled={disabled} actionLabel="Sao chép số tài khoản"
        onCopy={() => onCopy(payment.accountNumber, 'Đã sao chép số tài khoản.')} />
      <CopyRow label="Chủ tài khoản" value={payment.recipientName} disabled={disabled} actionLabel="Sao chép chủ tài khoản"
        onCopy={() => onCopy(payment.recipientName, 'Đã sao chép chủ tài khoản.')} />
      <CopyRow label="Số tiền (VND)" value={formatVnd(payment.amountVnd)} disabled={disabled} actionLabel="Sao chép số tiền"
        onCopy={() => onCopy(payment.amountVnd, 'Đã sao chép số tiền.')} />
      <CopyRow label="Nội dung" value={payment.reference} disabled={disabled} actionLabel="Sao chép nội dung"
        onCopy={() => onCopy(payment.reference, 'Đã sao chép nội dung.')} />
      <Divider />
      <View style={styles.securityNote}>
        <Icon source="shield-check-outline" size={14} color={colors.accent} />
        <BookingText tone="muted" size={11} style={styles.grow}>Giao dịch được xác thực tự động.</BookingText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerTitle: { flex: 1, letterSpacing: -0.3 },
  grow: { flex: 1, minWidth: 0 },
  growIfNeeded: { flexShrink: 1, minWidth: 0 },
  roundIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  summary: { borderRadius: 18, padding: 14, gap: 11 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 48, height: 48, borderRadius: 11 },
  subtitle: { marginTop: 3 },
  badge: { borderRadius: 7, paddingVertical: 4, paddingHorizontal: 7, maxWidth: '28%' },
  divider: { height: StyleSheet.hairlineWidth },
  detailsRow: { flexDirection: 'row', gap: 10 },
  detail: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'flex-start' },
  playerRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 3 },
  player: { fontFamily: fontFamily.semibold, fontSize: 12, minWidth: 32, minHeight: 24,
    paddingHorizontal: 3, paddingVertical: 0, borderBottomWidth: 1 },
  booker: { borderWidth: 1, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12,
    flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  voucher: { minHeight: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 7,
    flexDirection: 'row', alignItems: 'center', gap: 10 },
  voucherIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  qrPreview: { borderRadius: 16, padding: 12, gap: 12, flexDirection: 'row', alignItems: 'center' },
  qrThumbnail: { width: 64, height: 64, borderRadius: 10, backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center' },
  thumbnailImage: { width: 56, height: 56 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth },
  footerRow: { minHeight: 76, paddingTop: 12, paddingBottom: 12, flexDirection: 'row', gap: 12,
    alignItems: 'center' },
  footerCompact: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
  total: { minWidth: 0, gap: 2 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 5 },
  totalAmount: { letterSpacing: -0.5 },
  payButton: { minHeight: 52, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 10, gap: 7,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  payWide: { width: '100%' },
  payLabel: { flexShrink: 1, textAlign: 'center' },
  disabled: { opacity: 0.55 },
  paymentAmount: { alignItems: 'center', paddingTop: 2, gap: 6 },
  amountLabel: { letterSpacing: 0.6, textAlign: 'center' },
  paymentTotal: { letterSpacing: -1, textAlign: 'center' },
  countdown: { borderRadius: 8, paddingVertical: 4, paddingHorizontal: 9, flexDirection: 'row',
    alignItems: 'center', gap: 5, maxWidth: '100%' },
  qrCard: { borderRadius: 20, padding: 16, gap: 12, alignItems: 'center' },
  qrBox: { borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  paymentInfo: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, gap: 5 },
  copyRow: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 36 },
  copyValue: { flex: 1, minWidth: 0, textAlign: 'right' },
  copyAction: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  copyIcon: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  securityNote: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 5, paddingBottom: 3 },
});

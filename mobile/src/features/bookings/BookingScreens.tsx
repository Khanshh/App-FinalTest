import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Clipboard, Image, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Card, Text, TextInput, useTheme } from 'react-native-paper';

import { Screen } from '@/components/Screen';
import { fetchAccountProfile } from '@/features/account/api';
import { useSession } from '@/features/auth/SessionProvider';
import { formatVnd } from '@/features/venues/searchLogic';
import { ApiError } from '@/lib/http';
import {
  getBookingQuote, holdBooking, readCheckout,
  type BookingQuote, type BookingSelection,
} from './api';
import { dateLabel, timeLabel } from './time';

const checkoutKey = (userId: string, id: string) => ['booking-checkout', userId, id];

function Failure({ message }: { message: string }) {
  const theme = useTheme();
  return <Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{message}</Text>;
}

function Summary({ quote }: { quote: BookingQuote }) {
  return (
    <Card mode="outlined">
      <Card.Content style={styles.section}>
        <Text variant="titleLarge">{quote.venue.name}</Text>
        <Text variant="titleMedium">{quote.court.name}</Text>
        {quote.court.description && <Text>{quote.court.description}</Text>}
        {quote.venue.address && <Text>{quote.venue.address}</Text>}
        <Text>{dateLabel(quote.startsAt)} · {timeLabel(quote.startsAt)} – {timeLabel(quote.endsAt)}</Text>
        <Text>{quote.durationMinutes} phút · {formatVnd(quote.hourlyPriceVnd)}/giờ</Text>
      </Card.Content>
    </Card>
  );
}

export function ConfirmBooking() {
  const selection = useLocalSearchParams<{ courtId: string; startsAt: string; endsAt: string }>();
  const { courtId, startsAt, endsAt } = selection;
  const request: BookingSelection = { courtId, startsAt, endsAt };
  const { session } = useSession();
  const client = useQueryClient();
  const profile = useQuery({
    queryKey: ['booking-profile', session?.userId],
    queryFn: () => fetchAccountProfile(session!.accessToken),
    enabled: Boolean(session),
  });
  const queryKey = ['booking-quote', courtId, startsAt, endsAt];
  const quoteQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => getBookingQuote(request, signal),
    enabled: Boolean(courtId && startsAt && endsAt),
    staleTime: Infinity,
  });
  const [playerCount, setPlayerCount] = useState('1');
  const [notice, setNotice] = useState('');
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const busy = useRef(false);
  const quote = quoteQuery.data;
  const create = useMutation({
    mutationFn: ({ price, key, token, people }: {
      price: string; key: string; token: string; people: number;
    }) => holdBooking(request, people, price, key, token),
  });

  async function viewQr() {
    if (!quote || busy.current) return;
    if (!session) {
      router.push({ pathname: '/', params: {
        screen: 'login', bookingCourtId: courtId, bookingStartsAt: startsAt, bookingEndsAt: endsAt,
      } });
      return;
    }
    const people = Number(playerCount);
    if (!/^\d+$/.test(playerCount) || !Number.isSafeInteger(people) || people < 1) {
      setNotice('Nhập số người là số nguyên dương.');
      return;
    }
    busy.current = true;
    setNotice('');
    const fingerprint = [session.userId, courtId, startsAt, endsAt, quote.totalVnd, people].join('|');
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}` };
    }
    try {
      const checkout = await create.mutateAsync({
        price: quote.totalVnd, key: attempt.current.key, token: session.accessToken, people,
      });
      client.setQueryData(checkoutKey(session.userId, checkout.id), checkout);
      router.replace({ pathname: '/booking/[bookingId]', params: { bookingId: checkout.id } });
    } catch (error) {
      if (error instanceof ApiError && error.problem?.code === 'BOOKING_PRICE_CHANGED') {
        const updated = error.problem.context?.quote as BookingQuote | undefined;
        if (updated) client.setQueryData(queryKey, updated);
      }
      setNotice(error instanceof Error ? error.message : 'Không thể giữ sân.');
    } finally {
      busy.current = false;
    }
  }

  return (
    <Screen>
      <Text variant="headlineSmall">Xác nhận đặt sân</Text>
      {!(courtId && startsAt && endsAt) && <Failure message="Chưa có thông tin khung giờ đã chọn." />}
      {quoteQuery.isPending && quoteQuery.fetchStatus === 'fetching' && <ActivityIndicator />}
      {quoteQuery.error && <Failure message={quoteQuery.error.message} />}
      {quote && <>
        <Summary quote={quote} />
        {session && <>
          <Text variant="titleMedium">Người đặt sân</Text>
          <Text>{profile.data?.fullName || session.email}</Text>
          {profile.data?.phone && <Text>{profile.data.phone}</Text>}
        </>}
        <TextInput mode="outlined" label="Số người" keyboardType="number-pad" value={playerCount}
          onChangeText={setPlayerCount} editable={!create.isPending} />
        <Text variant="titleMedium">Tổng cộng</Text>
        <Text variant="headlineMedium">{formatVnd(quote.totalVnd)}</Text>
        {notice && <Failure message={notice} />}
        <Button mode="contained" icon="qrcode" loading={create.isPending}
          disabled={create.isPending || quoteQuery.isError} onPress={() => void viewQr()}>
          {session ? 'Xem mã QR' : 'Đăng nhập để thanh toán'}
        </Button>
      </>}
    </Screen>
  );
}

export function BookingPayment() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const { session } = useSession();
  const [now, setNow] = useState(Date.now);
  const [imageError, setImageError] = useState(false);
  const [copied, setCopied] = useState('');
  const query = useQuery({
    queryKey: checkoutKey(session?.userId ?? '', bookingId),
    queryFn: ({ signal }) => readCheckout(bookingId, session!.accessToken, signal),
    enabled: Boolean(bookingId && session),
    refetchInterval: ({ state }) => state.data?.status === 'HELD' ? 3000 : false,
  });
  const checkout = query.data;

  useEffect(() => {
    if (checkout?.status !== 'HELD') return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [checkout?.status]);

  if (!session) {
    return <Screen><Text>Đăng nhập để xem đơn của bạn.</Text>
      <Button onPress={() => router.replace({ pathname: '/', params: { screen: 'login' } })}>Đăng nhập</Button>
    </Screen>;
  }
  if (!checkout) {
    return <Screen>{query.error ? <>
      <Failure message={query.error.message} /><Button onPress={() => void query.refetch()}>Thử lại</Button>
    </> : <ActivityIndicator />}</Screen>;
  }
  const payment = checkout.payment;
  const remaining = Math.max(0, Math.ceil((
    Date.parse(checkout.holdExpiresAt) - Date.parse(checkout.serverTime)
    - Math.max(0, now - query.dataUpdatedAt)
  ) / 1000));
  return (
    <Screen>
      {checkout.status === 'CONFIRMED' ? <>
        <Text variant="titleLarge" accessibilityLiveRegion="polite">Đã xác nhận thanh toán</Text>
        <Text>Mã đặt sân {checkout.bookingCode}</Text>
      </> : checkout.status === 'EXPIRED' ? <>
        <Text variant="headlineSmall">Đã hết hạn giữ chỗ</Text>
        <Text>Nếu bạn đã chuyển tiền, hãy giữ lại mã giao dịch để đối soát.</Text>
      </> : payment && <>
        <View style={styles.center}>
          <Text variant="labelLarge">Số tiền cần thanh toán</Text>
          <Text variant="headlineMedium">{formatVnd(payment.amountVnd)}</Text>
          <Text>{remaining > 0
            ? `Mã hết hạn sau ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`
            : 'Đang kiểm tra trạng thái giữ chỗ…'}</Text>
        </View>
        {remaining > 0 && <Card mode="outlined">
          <Card.Content style={styles.center}>
            {imageError
              ? <Text>Chưa tải được QR. Dùng thông tin chuyển khoản bên dưới.</Text>
              : <Image source={{ uri: payment.qrImageUrl }} style={styles.qr}
                accessibilityLabel="Mã QR thanh toán" onError={() => setImageError(true)} />}
            <Text>Quét mã bằng ứng dụng ngân hàng.</Text>
          </Card.Content>
        </Card>}
        <Text variant="titleMedium">Người nhận</Text>
        <Text>{payment.recipientName} · {payment.bankName} · {payment.accountNumber}</Text>
        <Button onPress={() => {
          Clipboard.setString(payment.accountNumber); setCopied('Đã sao chép số tài khoản.');
        }} disabled={remaining === 0}>Sao chép số tài khoản</Button>
        <Text variant="titleMedium">Nội dung chuyển khoản</Text>
        <Text selectable>{payment.reference}</Text>
        <Button onPress={() => {
          Clipboard.setString(payment.reference); setCopied('Đã sao chép nội dung.');
        }} disabled={remaining === 0}>Sao chép nội dung</Button>
        {copied && <Text accessibilityLiveRegion="polite">{copied}</Text>}
        {query.error && <Failure message={query.error.message} />}
        <Text>Ứng dụng tự cập nhật khi ngân hàng xác nhận giao dịch.</Text>
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: 10, paddingVertical: 12 },
  section: { gap: 6 },
  qr: { width: 220, height: 220, backgroundColor: '#FFFFFF' },
});

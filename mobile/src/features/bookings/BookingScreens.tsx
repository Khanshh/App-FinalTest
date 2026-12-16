import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Clipboard, Linking, View } from 'react-native';
import { ActivityIndicator, Button, Text, useTheme } from 'react-native-paper';

import { fetchAccountProfile } from '@/features/account/api';
import { useSession } from '@/features/auth/SessionProvider';
import { ApiError } from '@/lib/http';
import {
  getBookingQuote, holdBooking, readCheckout,
  type BookingQuote, type BookingSelection, type Checkout,
} from './api';
import {
  BankChips, Booker, BookingFooter, BookingFrame, BookingSummary, BookingText,
  CheckoutDetails, PaymentAmount, PaymentDetails, QrCard, RoundIcon, previewQr,
} from './BookingLayout';
import { createBookingPreview } from './previewData';

const checkoutKey = (userId: string, id: string) => ['booking-checkout', userId, id];

function Failure({ message }: { message: string }) {
  const theme = useTheme();
  return <Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{message}</Text>;
}

export function ConfirmBooking() {
  const { courtId, startsAt, endsAt, preview, playerCount: selectedPlayers } = useLocalSearchParams<{
    courtId: string; startsAt: string; endsAt: string; preview?: string; playerCount?: string;
  }>();
  const isPreview = __DEV__ && preview === '1';
  const [sample] = useState(() => isPreview ? createBookingPreview() : null);
  const request: BookingSelection = { courtId, startsAt, endsAt };
  const { session } = useSession();
  const client = useQueryClient();
  const profile = useQuery({
    queryKey: ['booking-profile', session?.userId],
    queryFn: () => fetchAccountProfile(session!.accessToken),
    enabled: Boolean(session) && !isPreview,
  });
  const queryKey = ['booking-quote', courtId, startsAt, endsAt];
  const quoteQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => getBookingQuote(request, signal),
    enabled: !isPreview && Boolean(courtId && startsAt && endsAt),
    staleTime: Infinity,
  });
  const [playerCount, setPlayerCount] = useState(sample ? String(sample.playerCount) : selectedPlayers ?? '1');
  const [notice, setNotice] = useState('');
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const busy = useRef(false);
  const quote = isPreview ? sample?.quote : quoteQuery.data;
  const create = useMutation({
    mutationFn: ({ price, key, token, people }: {
      price: string; key: string; token: string; people: number;
    }) => holdBooking(request, people, price, key, token),
  });

  async function viewQr() {
    if (!quote || busy.current) return;
    if (isPreview) {
      router.push({ pathname: '/booking/[bookingId]', params: { bookingId: 'preview' } });
      return;
    }
    if (!session) {
      router.push({ pathname: '/', params: {
        screen: 'login', bookingCourtId: courtId, bookingStartsAt: startsAt, bookingEndsAt: endsAt,
        bookingPlayerCount: playerCount,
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

  const disabled = create.isPending || quoteQuery.isError;
  const footer = quote && <BookingFooter total={quote.totalVnd}
    label={session || isPreview ? 'Xem mã QR' : 'Đăng nhập'}
    disabled={disabled} busy={create.isPending} preview={isPreview} onPress={() => void viewQr()} />;
  return (
    <BookingFrame title="Xác nhận đặt sân" footer={footer}>
      {!isPreview && !(courtId && startsAt && endsAt) && <Failure message="Chưa có thông tin khung giờ đã chọn." />}
      {quoteQuery.isPending && quoteQuery.fetchStatus === 'fetching' && <ActivityIndicator />}
      {quoteQuery.error && <Failure message={quoteQuery.error.message} />}
      {quote && <>
        <BookingSummary quote={quote} players={playerCount} onPlayersChange={setPlayerCount}
          busy={create.isPending} preview={isPreview} />
        <Booker name={isPreview ? 'Nguyễn Minh' : profile.data?.fullName || session?.email || 'Khách'}
          phone={isPreview ? '+84 912 345 678' : profile.data?.phone} />
        <CheckoutDetails preview={isPreview} onQr={() => { if (!disabled) void viewQr(); }} />
        {notice && <Failure message={notice} />}
        {isPreview && <BookingText tone="muted" size={10}>Xem thử · Dữ liệu minh họa</BookingText>}
      </>}
    </BookingFrame>
  );
}

export function BookingPayment() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const isPreview = __DEV__ && bookingId === 'preview';
  const { session } = useSession();
  const [sample] = useState(() => isPreview ? createBookingPreview() : null);
  const [previewStatus, setPreviewStatus] = useState<Checkout['status']>('HELD');
  const [now, setNow] = useState(Date.now);
  const [imageError, setImageError] = useState(false);
  const [copied, setCopied] = useState('');
  const [downloadError, setDownloadError] = useState('');
  const query = useQuery({
    queryKey: checkoutKey(session?.userId ?? '', bookingId),
    queryFn: ({ signal }) => readCheckout(bookingId, session!.accessToken, signal),
    enabled: !isPreview && Boolean(bookingId && session),
    refetchInterval: ({ state }) => state.data?.status === 'HELD' ? 3000 : false,
  });
  const checkout = isPreview && sample ? { ...sample, status: previewStatus } : query.data;

  useEffect(() => {
    if (checkout?.status !== 'HELD') return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [checkout?.status]);

  if (!session && !isPreview) {
    return <BookingFrame title="Thanh toán bằng QR"><Text>Đăng nhập để xem đơn của bạn.</Text>
      <Button onPress={() => router.replace({ pathname: '/', params: { screen: 'login' } })}>Đăng nhập</Button>
    </BookingFrame>;
  }
  if (!checkout) {
    return <BookingFrame title="Thanh toán bằng QR">{query.error ? <>
      <Failure message={query.error.message} /><Button onPress={() => void query.refetch()}>Thử lại</Button>
    </> : <ActivityIndicator />}</BookingFrame>;
  }
  const payment = checkout.payment;
  const remainingMs = isPreview
    ? Date.parse(checkout.holdExpiresAt) - now
    : Date.parse(checkout.holdExpiresAt) - Date.parse(checkout.serverTime)
      - Math.max(0, now - query.dataUpdatedAt);
  const remaining = Math.max(0, Math.ceil(remainingMs / 1000));
  const status = isPreview && previewStatus === 'HELD' && remaining === 0 ? 'EXPIRED' : checkout.status;
  const action = status === 'HELD' && payment ? <RoundIcon icon="download-outline" label="Mở ảnh QR để tải"
    onPress={!isPreview && remaining > 0 ? () => {
      void Linking.openURL(payment.qrImageUrl).catch(() => setDownloadError('Không thể mở ảnh QR.'));
    } : undefined} /> : undefined;

  return (
    <BookingFrame title="Thanh toán bằng QR" action={action}>
      {status === 'CONFIRMED' ? <>
        <Text variant="titleLarge" accessibilityLiveRegion="polite">Đã xác nhận thanh toán</Text>
        <Text>Mã đặt sân {checkout.bookingCode}</Text>
      </> : status === 'EXPIRED' ? <>
        <Text variant="headlineSmall">Đã hết hạn giữ chỗ</Text>
        {!isPreview && <Text>Nếu bạn đã chuyển tiền, hãy giữ lại mã giao dịch để đối soát.</Text>}
      </> : payment && <>
        <PaymentAmount amount={payment.amountVnd} remaining={remaining} />
        {remaining > 0 && <QrCard source={isPreview ? previewQr : { uri: payment.qrImageUrl }}
          error={imageError} onError={() => setImageError(true)} />}
        <BankChips preview={isPreview} />
        <PaymentDetails payment={payment} disabled={remaining === 0} onCopy={(value, message) => {
          Clipboard.setString(value);
          setCopied(message);
        }} />
        {copied && <BookingText tone="accent" accessibilityLiveRegion="polite">{copied}</BookingText>}
        {downloadError && <Failure message={downloadError} />}
        {query.error && <Failure message={query.error.message} />}
        {isPreview && <View>
          <BookingText tone="muted" size={10}>Mã này chỉ để xem giao diện.</BookingText>
          <Button mode="outlined" onPress={() => setPreviewStatus('CONFIRMED')}>Mô phỏng xác nhận</Button>
          <Button onPress={() => setPreviewStatus('EXPIRED')}>Mô phỏng hết hạn</Button>
        </View>}
      </>}
    </BookingFrame>
  );
}

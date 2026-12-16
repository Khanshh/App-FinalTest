import { focusManager, skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
  Booker, BookingFooter, BookingFrame, BookingOrderDetails, BookingSummary, BookingText,
  CheckoutDetails, PaymentAmount, PaymentDetails, QrCard, RoundIcon, previewQr,
} from './BookingLayout';
import { parseBookingConfirmParams, type BookingConfirmParams } from './confirmRoute';
import { createBookingPreview } from './previewData';
import { formatVnd } from '@/features/venues/searchLogic';

const checkoutKey = (userId: string, id: string) => ['booking-checkout', userId, id];
const subscribeToForeground = (onChange: () => void) => focusManager.subscribe(onChange);
const isForeground = () => focusManager.isFocused();

type HoldAttempt = { key: string; price: string; people: number };
// A failed response can leave an active hold. Keep its original payload across screen remounts.
const unresolvedHolds = new Map<string, HoldAttempt>();

function Failure({ message }: { message: string }) {
  const theme = useTheme();
  return <Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{message}</Text>;
}

export function ConfirmBooking() {
  const { courtId, startsAt, endsAt, preview, playerCount: selectedPlayers } = useLocalSearchParams<{
    courtId?: string | string[]; startsAt?: string | string[]; endsAt?: string | string[];
    preview?: string; playerCount?: string | string[];
  }>();
  if (__DEV__ && preview === '1') return <ConfirmBookingContent isPreview />;
  const { params, error } = parseBookingConfirmParams({ courtId, startsAt, endsAt, playerCount: selectedPlayers });
  if (!params) {
    return <BookingFrame title="Xác nhận đặt sân"><Failure message={error} /></BookingFrame>;
  }
  const key = [params.courtId, params.startsAt, params.endsAt, params.playerCount].join('|');
  return <ConfirmBookingContent key={key} params={params} />;
}

function ConfirmBookingContent({ isPreview = false, params }: { isPreview?: boolean; params?: BookingConfirmParams }) {
  const [sample] = useState(() => isPreview ? createBookingPreview() : null);
  const request = params && { courtId: params.courtId, startsAt: params.startsAt, endsAt: params.endsAt };
  const { session, signOut } = useSession();
  const client = useQueryClient();
  const profile = useQuery({
    queryKey: ['booking-profile', session?.userId],
    queryFn: () => fetchAccountProfile(session!.accessToken),
    enabled: Boolean(session) && !isPreview,
  });
  const queryKey = ['booking-quote', request?.courtId, request?.startsAt, request?.endsAt];
  const quoteQuery = useQuery({
    queryKey,
    queryFn: !isPreview && request ? ({ signal }) => getBookingQuote(request, signal) : skipToken,
    staleTime: 10_000,
    retry: false,
  });
  const [playerCount, setPlayerCount] = useState(sample ? String(sample.playerCount) : params?.playerCount ?? '1');
  const [notice, setNotice] = useState('');
  const [rejectedToken, setRejectedToken] = useState<string>();
  const busy = useRef(false);
  const quote = isPreview ? sample?.quote : quoteQuery.data;
  const intent = session && request ? [session.userId, request.courtId,
    new Date(request.startsAt).toISOString(), new Date(request.endsAt).toISOString()].join('|') : '';
  const pending = unresolvedHolds.get(intent);
  const needsLogin = Boolean(rejectedToken && rejectedToken === session?.accessToken);
  const create = useMutation({
    mutationFn: ({ selection, hold, token }: {
      selection: BookingSelection; hold: HoldAttempt; token: string;
    }) => holdBooking(selection, hold.people, hold.price, hold.key, token),
  });

  function openLogin() {
    if (!request) return;
    router.push({ pathname: '/', params: {
      screen: 'login', bookingCourtId: request.courtId, bookingStartsAt: request.startsAt, bookingEndsAt: request.endsAt,
      bookingPlayerCount: pending ? String(pending.people) : playerCount,
    } });
  }

  async function viewQr() {
    if (busy.current) return;
    if (isPreview) {
      router.push({ pathname: '/booking/[bookingId]', params: { bookingId: 'preview' } });
      return;
    }
    if (!request) return;
    if (!session) {
      openLogin();
      return;
    }
    if (needsLogin) return;
    const existing = unresolvedHolds.get(intent);
    if (!existing && (!quote || quoteQuery.isError || quoteQuery.isFetching)) return;
    const people = existing?.people ?? Number(playerCount);
    if (!existing && (!/^\d+$/.test(playerCount) || people < 1 || people > 2_147_483_647)) {
      setNotice('Nhập số người là số nguyên dương.');
      return;
    }
    const hold = existing ?? {
      price: quote!.totalVnd, people,
      key: `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`,
    };
    busy.current = true;
    setNotice('');
    unresolvedHolds.set(intent, hold);
    try {
      const checkout = await create.mutateAsync({ selection: request, hold, token: session.accessToken });
      unresolvedHolds.delete(intent);
      client.setQueryData(checkoutKey(session.userId, checkout.id), checkout);
      router.replace({ pathname: '/booking/[bookingId]', params: { bookingId: checkout.id } });
    } catch (error) {
      busy.current = false;
      if (error instanceof ApiError && error.status === 401) {
        setRejectedToken(session.accessToken);
        setNotice('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.');
        return;
      }
      if (error instanceof ApiError && error.status && error.status >= 400 && error.status < 500 &&
          ![408, 429].includes(error.status)) {
        unresolvedHolds.delete(intent);
        if (error.problem?.code === 'BOOKING_PRICE_CHANGED') {
          const updated = error.problem.context?.quote as BookingQuote | undefined;
          if (updated) client.setQueryData(queryKey, updated);
          else void quoteQuery.refetch();
          setNotice('Giá sân đã thay đổi. Kiểm tra tổng tiền mới rồi xác nhận lại.');
          return;
        }
        if (['BOOKING_SLOT_UNAVAILABLE', 'BOOKING_TIME_INVALID'].includes(error.problem?.code ?? '')) {
          void quoteQuery.refetch();
        }
        setNotice(error.message);
        return;
      }
      setNotice('Chưa xác định được kết quả giữ sân. Hãy thử lại cùng yêu cầu.');
    }
  }

  const disabled = create.isPending || needsLogin || (!pending && (quoteQuery.isError || quoteQuery.isFetching));
  const total = pending?.price ?? quote?.totalVnd;
  const label = isPreview ? 'Xem mã QR' : !session ? 'Đăng nhập'
    : pending && !create.isPending ? 'Thử lại giữ sân' : 'Xác nhận và thanh toán';
  const footer = total && <BookingFooter total={total} label={label}
    disabled={disabled} busy={create.isPending} preview={isPreview} onPress={() => void viewQr()} />;
  return (
    <BookingFrame title="Xác nhận đặt sân" footer={footer}>
      {quoteQuery.isFetching && <ActivityIndicator accessibilityLabel="Đang tải báo giá" />}
      {quoteQuery.error && <>
        <Failure message={quoteQuery.error.message} />
        <Button onPress={() => void quoteQuery.refetch()}>Thử lại báo giá</Button>
      </>}
      {notice && <Failure message={notice} />}
      {needsLogin && <Button onPress={() => {
        void signOut().then(openLogin);
      }}>Đăng nhập lại</Button>}
      {quote && <>
        <BookingSummary quote={quote} players={pending ? String(pending.people) : playerCount} onPlayersChange={setPlayerCount}
          busy={create.isPending || Boolean(pending)} preview={isPreview} />
        <Booker name={isPreview ? 'Nguyễn Minh' : profile.data?.fullName || session?.email || 'Khách'}
          phone={isPreview ? '+84 912 345 678' : profile.data?.phone} />
        <CheckoutDetails preview={isPreview} onQr={() => { if (!disabled) void viewQr(); }} />
        {isPreview && <BookingText tone="muted" size={10}>Xem thử · Dữ liệu minh họa</BookingText>}
      </>}
    </BookingFrame>
  );
}

export function BookingPayment() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  if (typeof bookingId !== 'string' || !bookingId) {
    return <BookingFrame title="Thanh toán bằng QR"><Failure message="Chưa có mã đơn đặt sân." /></BookingFrame>;
  }
  return <BookingPaymentContent key={bookingId} bookingId={bookingId} />;
}

function BookingPaymentContent({ bookingId }: { bookingId: string }) {
  const isPreview = __DEV__ && bookingId === 'preview';
  const { session } = useSession();
  const [sample] = useState(() => isPreview ? createBookingPreview() : null);
  const [previewStatus, setPreviewStatus] = useState<Checkout['status']>('HELD');
  const [now, setNow] = useState(Date.now);
  const [imageError, setImageError] = useState(false);
  const [copied, setCopied] = useState('');
  const [downloadError, setDownloadError] = useState('');
  const [focused, setFocused] = useState(false);
  const foreground = useSyncExternalStore(subscribeToForeground, isForeground, isForeground);
  const visible = focused && foreground;
  const checkedDeadline = useRef<number>(0);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const query = useQuery({
    queryKey: checkoutKey(session?.userId ?? '', bookingId),
    queryFn: ({ signal }) => readCheckout(bookingId, session!.accessToken, signal),
    enabled: ({ state }) => !isPreview && visible && Boolean(session) &&
      (!state.data || state.data.status === 'HELD'),
    retry: false,
    refetchInterval: ({ state }) => visible && state.data?.status === 'HELD' ? 3000 : false,
  });
  const { refetch } = query;
  const checkout = isPreview && sample ? { ...sample, status: previewStatus } : query.data;
  const payment = checkout?.payment;
  const deadline = checkout ? Math.min(Date.parse(checkout.holdExpiresAt),
    payment ? Date.parse(payment.expiresAt) : Infinity) : 0;
  // Keep the server deadline and translate it to the device clock using the last response.
  const localDeadline = isPreview || !checkout ? deadline
    : query.dataUpdatedAt + (deadline - Date.parse(checkout.serverTime));
  const remaining = Math.max(0, Math.ceil((localDeadline - now) / 1000));

  useEffect(() => {
    if (!visible || checkout?.status !== 'HELD') return;
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const time = Date.now();
      setNow(time);
      if (time < localDeadline) timer = setTimeout(tick, Math.min(500, localDeadline - time));
    }
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [checkout?.status, localDeadline, visible]);

  useEffect(() => {
    if (isPreview || !visible || checkout?.status !== 'HELD' || !deadline ||
        remaining > 0 || checkedDeadline.current === deadline) return;
    checkedDeadline.current = deadline;
    void refetch({ cancelRefetch: false });
  }, [checkout?.status, deadline, isPreview, refetch, remaining, visible]);

  if (!session && !isPreview) {
    return <BookingFrame title="Thanh toán bằng QR"><Text>Đăng nhập để xem đơn của bạn.</Text>
      <Button onPress={() => router.replace({ pathname: '/', params: { screen: 'login' } })}>Đăng nhập</Button>
    </BookingFrame>;
  }
  if (!checkout) {
    return <BookingFrame title="Thanh toán bằng QR">{query.error ? <>
      <Failure message={query.error.message} /><Button onPress={() => void refetch({ cancelRefetch: false })}>Thử lại</Button>
    </> : <ActivityIndicator />}</BookingFrame>;
  }
  const status = isPreview && previewStatus === 'HELD' && remaining === 0 ? 'EXPIRED' : checkout.status;
  const action = status === 'HELD' && payment ? <RoundIcon icon="download-outline" label="Mở ảnh QR để tải"
    onPress={!isPreview && remaining > 0 ? () => {
      if (Date.now() >= localDeadline) return;
      void Linking.openURL(payment.qrImageUrl).catch(() => setDownloadError('Không thể mở ảnh QR.'));
    } : undefined} /> : undefined;

  return (
    <BookingFrame title="Thanh toán bằng QR" action={action}>
      {status === 'CONFIRMED' ? <>
        <Text variant="titleLarge" accessibilityLiveRegion="polite">Đã xác nhận thanh toán</Text>
        <BookingOrderDetails checkout={checkout} />
        <Text>{checkout.playerCount} người · {formatVnd(checkout.quote.totalVnd)} đã thanh toán</Text>
        {!isPreview && <Button mode="contained" onPress={() => router.replace('/home')}>Về trang chủ</Button>}
      </> : status === 'EXPIRED' ? <>
        <Text variant="headlineSmall">Đã hết hạn giữ chỗ</Text>
        {!isPreview && <>
          <BookingOrderDetails checkout={checkout} />
          <Text>Nếu bạn đã chuyển tiền, hãy giữ lại mã giao dịch để đối soát.</Text>
          <Button mode="contained" onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/home');
          }}>Quay lại</Button>
        </>}
      </> : payment && <>
        <BookingOrderDetails checkout={checkout} />
        <PaymentAmount amount={payment.amountVnd} remaining={remaining} />
        {remaining > 0 && <QrCard source={isPreview ? previewQr : { uri: payment.qrImageUrl }}
          error={imageError} onError={() => setImageError(true)} onRetry={() => setImageError(false)} />}
        <PaymentDetails payment={payment} disabled={remaining === 0} onCopy={(value, message) => {
          if (Date.now() >= localDeadline) return;
          Clipboard.setString(value);
          setCopied(message);
        }} />
        {copied && <BookingText tone="accent" accessibilityLiveRegion="polite">{copied}</BookingText>}
        {downloadError && <Failure message={downloadError} />}
        {query.error && <>
          <Failure message={query.error.message} />
          <Button onPress={() => void refetch({ cancelRefetch: false })}>Tải lại đơn đặt sân</Button>
        </>}
        {isPreview && <View>
          <BookingText tone="muted" size={10}>Mã này chỉ để xem giao diện.</BookingText>
          <Button mode="outlined" onPress={() => setPreviewStatus('CONFIRMED')}>Mô phỏng xác nhận</Button>
          <Button onPress={() => setPreviewStatus('EXPIRED')}>Mô phỏng hết hạn</Button>
        </View>}
      </>}
    </BookingFrame>
  );
}

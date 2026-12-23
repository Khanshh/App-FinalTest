import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { MotionButton as Button } from '@/components/Motion';
import { fontFamily, radius } from '@/theme/theme';
import { HomeScreen } from '@/features/home/screens/HomeScreen';
import { ApiError } from '@/lib/http';
import {
  completePasswordReset, login, requestPasswordReset, requestRegistration,
  verifyPasswordReset, verifyRegistration,
} from './api';
import { AuthPage, Field, Welcome, PrimaryButton } from './AuthUI';
import { emptyCode, OtpField } from './OtpField';
import { useSession } from './SessionProvider';

const gmail = /^[a-z0-9]+(\.[a-z0-9]+)*(\+[a-z0-9._-]+)?@gmail\.com$/;

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function errorText(error: unknown) {
  const message = error instanceof Error ? error.message : 'Vui lòng thử lại.';
  return error instanceof ApiError && error.retryAfter
    ? `${message} Thử lại sau ${error.retryAfter} giây.` : message;
}

function useCountdown() {
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (deadline <= now) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [deadline, now]);
  return {
    seconds: Math.max(0, Math.ceil((deadline - now) / 1000)),
    wait(seconds: number) { setNow(Date.now()); setDeadline(Date.now() + seconds * 1000); },
  };
}

interface BookingReturn {
  bookingCourtId?: string;
  bookingStartsAt?: string;
  bookingEndsAt?: string;
  bookingPlayerCount?: string;
}

export default function LoginFlow() {
  const { screen, bookingCourtId, bookingStartsAt, bookingEndsAt, bookingPlayerCount } = useLocalSearchParams<{
    screen?: string;
    bookingCourtId?: string;
    bookingStartsAt?: string;
    bookingEndsAt?: string;
    bookingPlayerCount?: string;
  }>();
  const { session } = useSession();
  const booking = { bookingCourtId, bookingStartsAt, bookingEndsAt, bookingPlayerCount };
  if (session) {
    if (bookingCourtId && bookingStartsAt && bookingEndsAt) {
      return <Redirect href={{ pathname: '/booking/confirm', params: {
        courtId: bookingCourtId, startsAt: bookingStartsAt, endsAt: bookingEndsAt,
        playerCount: bookingPlayerCount,
      } }} />;
    }
    return <Redirect href="/home" />;
  }
  if (screen === 'login') return <LoginScreen booking={booking} />;
  if (screen === 'register') return <RegisterScreen booking={booking} />;
  if (screen === 'forgot') return <ForgotPasswordScreen booking={booking} />;
  if (screen === 'guest') {
    return <HomeScreen onGuestLogin={() => go('login')} />;
  }
  return <Welcome onLogin={() => go('login')} onRegister={() => go('register')} onGuest={() => go('guest')} />;
}

function go(screen: 'login' | 'register' | 'forgot' | 'guest', booking?: BookingReturn) {
  router.replace({ pathname: '/', params: { screen, ...booking } });
}

function ErrorMessage({ value }: { value: string }) {
  const { colors } = useTheme();
  return value ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>{value}</Text> : null;
}

function LoginScreen({ booking }: { booking: BookingReturn }) {
  const { colors } = useTheme();
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    const address = normalizeEmail(email);
    if (!gmail.test(address) || !password) {
      setError('Nhập Gmail và mật khẩu hợp lệ.');
      return;
    }
    setBusy(true); setError('');
    try {
      await signIn(await login(address, password));
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  return <AuthPage title="Đăng nhập" subtitle="Nhập Gmail và mật khẩu của bạn." onBack={() => router.replace('/')} backLabel="Quay lại màn chào">
    <Field label="Gmail" value={email} onChangeText={setEmail} email />
    <Field label="Mật khẩu" value={password} onChangeText={setPassword} secure />
    <ErrorMessage value={error} />
    <PrimaryButton disabled={busy} loading={busy} onPress={submit}>Đăng nhập</PrimaryButton>
    <View style={styles.recovery}>
      <Button compact onPress={() => go('forgot', booking)}>Quên mật khẩu?</Button>
      <Text style={[styles.hint, { color: colors.onSurfaceVariant }]}>Tài khoản OTP cũ cũng đặt mật khẩu tại đây.</Text>
    </View>
    <Button mode="outlined" style={{ borderRadius: radius.control }} contentStyle={{ minHeight: 50 }} onPress={() => go('register', booking)}>Tạo tài khoản mới</Button>
  </AuthPage>;
}

function RegisterScreen({ booking }: { booking: BookingReturn }) {
  const { colors } = useTheme();
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sentPassword, setSentPassword] = useState('');
  const [digits, setDigits] = useState(emptyCode);
  const otp = digits.join('');
  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [rejectedOtp, setRejectedOtp] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const countdown = useCountdown();

  function resetToDetails() {
    setStep('details'); setDigits(emptyCode()); setRejectedOtp(null); setLocked(false); setError('');
  }

  async function send() {
    const address = normalizeEmail(email);
    if (!gmail.test(address) || password.length < 8 || !password.trim()) {
      setError('Nhập Gmail hợp lệ và mật khẩu ít nhất 8 ký tự.');
      return;
    }
    setBusy(true); setError('');
    try {
      const result = await requestRegistration(address, password);
      setRejectedOtp(null); setSentPassword(password);
      setEmail(address); setStep('otp'); setDigits(emptyCode()); setLocked(false); countdown.wait(result.resendAfterSeconds);
    } catch (err) {
      if (err instanceof ApiError && err.problem?.code === 'OTP_RESEND_WAIT' && err.retryAfter) {
        setEmail(address); setLocked(false); countdown.wait(err.retryAfter);
        if (step === 'otp' || sentPassword === password) setStep('otp');
      } else if (err instanceof ApiError && err.problem?.code === 'OTP_LOCKED' && err.retryAfter) {
        setLocked(true); countdown.wait(err.retryAfter);
      }
      setError(errorText(err));
    } finally { setBusy(false); }
  }

  async function verify() {
    if (otp.length !== 6) return;
    setBusy(true); setError('');
    try {
      await signIn(await verifyRegistration(email, otp), 'registration');
    } catch (err) {
      if (err instanceof ApiError && ['OTP_INVALID', 'OTP_LOCKED'].includes(err.problem?.code ?? '')) {
        setRejectedOtp(otp);
      }
      if (err instanceof ApiError && err.problem?.code === 'OTP_LOCKED' && err.retryAfter) {
        setLocked(true); countdown.wait(err.retryAfter);
      }
      setError(errorText(err));
    } finally { setBusy(false); }
  }

  return <AuthPage key={step} onBack={() => step === 'otp' ? resetToDetails() : go('login', booking)}
    backLabel={step === 'otp' ? 'Quay lại nhập Gmail' : undefined}
    progress={step === 'details' ? [1, 3] : [2, 3]} title={step === 'details' ? 'Đăng ký' : 'Xác minh Gmail'}
    subtitle={step === 'details' ? 'Dùng Gmail và mật khẩu có ít nhất 8 ký tự.' : `Nhập mã 6 số đã gửi đến ${email}.`}>
    {step === 'details' ? <>
      <Field label="Gmail" value={email} onChangeText={setEmail} email />
      <Field label="Mật khẩu" value={password} onChangeText={setPassword} secure newPassword />
      <ErrorMessage value={error} />
      <PrimaryButton disabled={busy} loading={busy} onPress={send}>Gửi mã OTP</PrimaryButton>
      <TouchableRipple accessibilityRole="button" accessibilityLabel="Đặt mật khẩu cho tài khoản cũ"
        accessibilityHint="Dành cho bạn từng đăng nhập bằng mã OTP."
        onPress={() => go('forgot', booking)} style={[styles.legacyCard, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
        <View style={styles.legacyRow}>
          <View style={[styles.keyTile, { backgroundColor: colors.primaryContainer }]}>
            <Icon source="key-outline" size={21} color={colors.primary} />
          </View>
          <View style={styles.legacyCopy}>
            <Text variant="titleSmall" style={[styles.legacyTitle, { color: colors.onSurface }]}>Đặt mật khẩu cho tài khoản cũ</Text>
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>Dành cho bạn từng đăng nhập bằng mã OTP.</Text>
          </View>
          <Icon source="chevron-right" size={20} color={colors.primary} />
        </View>
      </TouchableRipple>
    </> : <>
      <OtpField registration invalid={otp === rejectedOtp} digits={digits} onChange={setDigits} />
      <ErrorMessage value={error} />
      <PrimaryButton disabled={busy || otp.length !== 6 || (locked && countdown.seconds > 0)} loading={busy} onPress={verify}>
        Xác nhận đăng ký
      </PrimaryButton>
      <Button disabled={busy || countdown.seconds > 0} onPress={send}>
        {countdown.seconds ? `Gửi lại sau ${countdown.seconds} giây` : 'Gửi lại mã'}
      </Button>
      <Button onPress={resetToDetails}>Đổi Gmail</Button>
    </>}
  </AuthPage>;
}

function ForgotPasswordScreen({ booking }: { booking: BookingReturn }) {
  const [email, setEmail] = useState('');
  const [digits, setDigits] = useState(emptyCode);
  const otp = digits.join('');
  const [newPassword, setNewPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [step, setStep] = useState<'email' | 'otp' | 'password'>('email');
  const [rejectedOtp, setRejectedOtp] = useState<string | null>(null);
  const [resetExpired, setResetExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const countdown = useCountdown();

  function resetToEmail() {
    setStep('email'); setDigits(emptyCode()); setRejectedOtp(null); setResetToken(''); setResetExpired(false); setLocked(false); setError('');
  }

  async function send() {
    const address = normalizeEmail(email);
    if (!gmail.test(address)) { setError('Nhập địa chỉ Gmail hợp lệ.'); return; }
    setBusy(true); setError('');
    try {
      const result = await requestPasswordReset(address);
      setRejectedOtp(null);
      setEmail(address); setStep('otp'); setDigits(emptyCode()); setLocked(false); countdown.wait(result.resendAfterSeconds);
    } catch (err) {
      if (err instanceof ApiError && err.problem?.code === 'OTP_RESEND_WAIT' && err.retryAfter) {
        setEmail(address); setLocked(false); countdown.wait(err.retryAfter); setStep('otp');
      } else if (err instanceof ApiError && err.problem?.code === 'OTP_LOCKED' && err.retryAfter) {
        setLocked(true); countdown.wait(err.retryAfter);
      }
      setError(errorText(err));
    } finally { setBusy(false); }
  }

  async function verify() {
    if (otp.length !== 6) return;
    setBusy(true); setError('');
    try {
      const result = await verifyPasswordReset(email, otp);
      setResetExpired(false); setResetToken(result.resetToken); setStep('password');
    } catch (err) {
      if (err instanceof ApiError && ['OTP_INVALID', 'OTP_LOCKED'].includes(err.problem?.code ?? '')) {
        setRejectedOtp(otp);
      }
      if (err instanceof ApiError && err.problem?.code === 'OTP_LOCKED' && err.retryAfter) {
        setLocked(true); countdown.wait(err.retryAfter);
      }
      setError(errorText(err));
    } finally { setBusy(false); }
  }

  async function complete() {
    if (newPassword.length < 8 || !newPassword.trim()) { setError('Mật khẩu phải có ít nhất 8 ký tự.'); return; }
    setBusy(true); setError('');
    try {
      await completePasswordReset(resetToken, newPassword);
      setResetToken(''); setNewPassword(''); go('login', booking);
    } catch (err) {
      if (err instanceof ApiError && err.problem?.code === 'RESET_INVALID') setResetExpired(true);
      setError(errorText(err));
    } finally { setBusy(false); }
  }

  return <AuthPage key={step} onBack={() => step === 'email' ? go('login', booking) : resetToEmail()}
    backLabel={step === 'email' ? undefined : 'Quay lại nhập Gmail'}
    progress={[{ email: 1, otp: 2, password: 3 }[step], 3]}
    title={{ email: 'Quên mật khẩu', otp: 'Nhập mã xác minh', password: 'Đặt mật khẩu mới' }[step]} subtitle={step === 'email'
    ? 'Nhập Gmail để nhận mã xác minh.' : step === 'otp'
      ? `Nhập mã 6 số đã gửi đến ${email}.` : 'Chọn mật khẩu mới có ít nhất 8 ký tự.'}>
    {step === 'email' && <>
      <Field label="Gmail" value={email} onChangeText={setEmail} email />
      <ErrorMessage value={error} />
      <PrimaryButton disabled={busy} loading={busy} onPress={send}>Gửi mã OTP</PrimaryButton>
    </>}
    {step === 'otp' && <>
      <OtpField registration invalid={otp === rejectedOtp} digits={digits} onChange={setDigits} />
      <ErrorMessage value={error} />
      <PrimaryButton disabled={busy || otp.length !== 6 || (locked && countdown.seconds > 0)} loading={busy} onPress={verify}>
        Xác minh Gmail
      </PrimaryButton>
      <Button disabled={busy || countdown.seconds > 0} onPress={send}>
        {countdown.seconds ? `Gửi lại sau ${countdown.seconds} giây` : 'Gửi lại mã'}
      </Button>
    </>}
    {step === 'password' && <>
      <Field label="Mật khẩu mới" value={newPassword} onChangeText={setNewPassword} secure newPassword />
      <ErrorMessage value={error} />
      <PrimaryButton disabled={busy} loading={busy} onPress={complete}>Lưu mật khẩu mới</PrimaryButton>
      {resetExpired && <Button onPress={resetToEmail}>Gửi lại mã mới</Button>}
    </>}
  </AuthPage>;
}

const styles = StyleSheet.create({
  legacyCard: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  legacyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  keyTile: { width: 36, height: 36, borderRadius: 10, alignItems: 'center',
    justifyContent: 'center' },
  legacyCopy: { flex: 1, gap: 3 },
  legacyTitle: { fontFamily: fontFamily.semibold },
  error: { fontSize: 14, lineHeight: 21 },
  recovery: { alignItems: 'center', gap: 2 },
  hint: { fontSize: 13, lineHeight: 20, textAlign: 'center' },
});

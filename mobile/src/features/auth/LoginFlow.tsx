import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { HomeScreen } from '@/features/home/screens/HomeScreen';
import { ApiError } from '@/lib/http';
import {
  completePasswordReset, login, requestPasswordReset, requestRegistration,
  verifyPasswordReset, verifyRegistration,
} from './api';
import { AuthPage, Field, Welcome, PrimaryButton } from './AuthUI';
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

export default function LoginFlow() {
  const { screen } = useLocalSearchParams<{ screen?: string }>();
  const { session } = useSession();
  if (session) return <Redirect href="/home" />;
  if (screen === 'login') return <LoginScreen />;
  if (screen === 'register') return <RegisterScreen />;
  if (screen === 'forgot') return <ForgotPasswordScreen />;
  if (screen === 'guest') {
    return <HomeScreen><Button onPress={() => go('login')}>Đăng nhập</Button></HomeScreen>;
  }
  return <Welcome onLogin={() => go('login')} onRegister={() => go('register')} onGuest={() => go('guest')} />;
}

function go(screen: 'login' | 'register' | 'forgot' | 'guest') {
  router.replace({ pathname: '/', params: { screen } });
}

function ErrorMessage({ value }: { value: string }) {
  return value ? <Text accessibilityRole="alert" style={styles.error}>{value}</Text> : null;
}

function LoginScreen() {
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
      <Button compact onPress={() => go('forgot')}>Quên mật khẩu?</Button>
      <Text style={styles.hint}>Tài khoản OTP cũ cũng đặt mật khẩu tại đây.</Text>
    </View>
    <Button mode="outlined" onPress={() => go('register')}>Tạo tài khoản mới</Button>
  </AuthPage>;
}

function RegisterScreen() {
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const countdown = useCountdown();

  async function send() {
    const address = normalizeEmail(email);
    if (!gmail.test(address) || password.length < 8) {
      setError('Nhập Gmail hợp lệ và mật khẩu ít nhất 8 ký tự.');
      return;
    }
    setBusy(true); setError('');
    try {
      const result = await requestRegistration(address, password);
      setEmail(address); setStep('otp'); setOtp(''); setLocked(false); countdown.wait(result.resendAfterSeconds);
    } catch (err) {
      if (err instanceof ApiError && err.problem?.code === 'OTP_RESEND_WAIT' && err.retryAfter) {
        countdown.wait(err.retryAfter); setStep('otp');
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
      await signIn(await verifyRegistration(email, otp));
    } catch (err) {
      if (err instanceof ApiError && err.problem?.code === 'OTP_LOCKED' && err.retryAfter) {
        setLocked(true); countdown.wait(err.retryAfter);
      }
      setError(errorText(err));
    } finally { setBusy(false); }
  }

  return <AuthPage key={step} onBack={() => go('login')} progress={step === 'details' ? [1, 2] : [2, 2]} title={step === 'details' ? 'Đăng ký' : 'Xác minh Gmail'}
    subtitle={step === 'details' ? 'Dùng Gmail và mật khẩu có ít nhất 8 ký tự.' : `Nhập mã 6 số đã gửi đến ${email}.`}>
    {step === 'details' ? <>
      <Field label="Gmail" value={email} onChangeText={setEmail} email />
      <Field label="Mật khẩu" value={password} onChangeText={setPassword} secure />
      <ErrorMessage value={error} />
      <PrimaryButton disabled={busy} loading={busy} onPress={send}>Gửi mã OTP</PrimaryButton>
      <Button onPress={() => go('forgot')}>Tài khoản cũ? Đặt mật khẩu</Button>
    </> : <>
      <Field label="Mã OTP gồm 6 chữ số" value={otp}
        onChangeText={value => setOtp(value.replace(/\D/g, '').slice(0, 6))} code />
      <ErrorMessage value={error} />
      <PrimaryButton disabled={busy || otp.length !== 6 || (locked && countdown.seconds > 0)} loading={busy} onPress={verify}>
        Xác nhận đăng ký
      </PrimaryButton>
      <Button disabled={busy || countdown.seconds > 0} onPress={send}>
        {countdown.seconds ? `Gửi lại sau ${countdown.seconds} giây` : 'Gửi lại mã'}
      </Button>
      <Button onPress={() => { setStep('details'); setOtp(''); setError(''); }}>Đổi Gmail</Button>
    </>}
  </AuthPage>;
}

function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [step, setStep] = useState<'email' | 'otp' | 'password'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const countdown = useCountdown();

  async function send() {
    const address = normalizeEmail(email);
    if (!gmail.test(address)) { setError('Nhập địa chỉ Gmail hợp lệ.'); return; }
    setBusy(true); setError('');
    try {
      const result = await requestPasswordReset(address);
      setEmail(address); setStep('otp'); setOtp(''); setLocked(false); countdown.wait(result.resendAfterSeconds);
    } catch (err) {
      if (err instanceof ApiError && err.problem?.code === 'OTP_RESEND_WAIT' && err.retryAfter) {
        countdown.wait(err.retryAfter); setStep('otp');
      }
      if (err instanceof ApiError && err.problem?.code === 'OTP_LOCKED' && err.retryAfter) {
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
      setResetToken(result.resetToken); setStep('password');
    } catch (err) {
      if (err instanceof ApiError && err.problem?.code === 'OTP_LOCKED' && err.retryAfter) {
        setLocked(true); countdown.wait(err.retryAfter);
      }
      setError(errorText(err));
    } finally { setBusy(false); }
  }

  async function complete() {
    if (newPassword.length < 8) { setError('Mật khẩu phải có ít nhất 8 ký tự.'); return; }
    setBusy(true); setError('');
    try {
      await completePasswordReset(resetToken, newPassword);
      setResetToken(''); setNewPassword(''); go('login');
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  return <AuthPage key={step} onBack={() => go('login')} progress={[{ email: 1, otp: 2, password: 3 }[step], 3]}
    title={{ email: 'Quên mật khẩu', otp: 'Nhập mã xác minh', password: 'Đặt mật khẩu mới' }[step]} subtitle={step === 'email'
    ? 'Nhập Gmail để nhận mã xác minh.' : step === 'otp'
      ? `Nhập mã 6 số đã gửi đến ${email}.` : 'Chọn mật khẩu mới có ít nhất 8 ký tự.'}>
    {step === 'email' && <>
      <Field label="Gmail" value={email} onChangeText={setEmail} email />
      <ErrorMessage value={error} />
      <PrimaryButton disabled={busy} loading={busy} onPress={send}>Gửi mã OTP</PrimaryButton>
    </>}
    {step === 'otp' && <>
      <Field label="Mã OTP gồm 6 chữ số" value={otp}
        onChangeText={value => setOtp(value.replace(/\D/g, '').slice(0, 6))} code />
      <ErrorMessage value={error} />
      <PrimaryButton disabled={busy || otp.length !== 6 || (locked && countdown.seconds > 0)} loading={busy} onPress={verify}>
        Xác minh Gmail
      </PrimaryButton>
      <Button disabled={busy || countdown.seconds > 0} onPress={send}>
        {countdown.seconds ? `Gửi lại sau ${countdown.seconds} giây` : 'Gửi lại mã'}
      </Button>
    </>}
    {step === 'password' && <>
      <Field label="Mật khẩu mới" value={newPassword} onChangeText={setNewPassword} secure />
      <ErrorMessage value={error} />
      <PrimaryButton disabled={busy} loading={busy} onPress={complete}>Lưu mật khẩu mới</PrimaryButton>
    </>}
  </AuthPage>;
}

const styles = StyleSheet.create({
  error: { color: '#A33226', fontSize: 13, lineHeight: 19 },
  recovery: { alignItems: 'center', gap: 2 },
  hint: { color: '#526159', fontSize: 12, lineHeight: 18, textAlign: 'center' },
});

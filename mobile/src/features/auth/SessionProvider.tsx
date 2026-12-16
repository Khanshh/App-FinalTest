import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import { ActivityIndicator, Button, Text } from 'react-native-paper';
import { Screen } from '@/components/Screen';
import { ApiError } from '@/lib/http';
import { queryClient } from '@/lib/queryClient';
import { createDevelopmentSession, renewSession, revokeSession, type LoginSession } from './api';
import { RegistrationProfile } from './RegistrationProfile';

const key = 'shuttle.refreshToken';
const pendingProfileKey = (userId: string) => `shuttle.pendingProfile.${userId}`;
const Context = createContext<{
  session: LoginSession | null;
  signIn: (value: LoginSession, source?: 'registration') => Promise<void>;
  signInDevelopment: (role: 'CUSTOMER' | 'OWNER') => Promise<void>;
  signOut: () => Promise<void>;
} | null>(null);

export function useSession() {
  const context = useContext(Context);
  if (!context) throw new Error('SessionProvider is required');
  return context;
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<LoginSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [error, setError] = useState('');
  const restoring = useRef<Promise<void> | null>(null);
  const generation = useRef(0);

  const restore = useCallback(() => {
    if (restoring.current) return restoring.current;
    const version = generation.current;
    setError('');
    setLoading(true);
    const run = async () => {
      try {
        const token = await SecureStore.getItemAsync(key);
        const next = token ? await renewSession(token) : null;
        const pending = next && await SecureStore.getItemAsync(pendingProfileKey(next.userId));
        if (generation.current === version) {
          setNeedsProfile(pending === '1');
          setSession(next);
        }
      } catch (err) {
        if (generation.current !== version) return;
        if (err instanceof ApiError && err.status === 401) {
          await SecureStore.deleteItemAsync(key);
          queryClient.clear();
          setSession(null);
        } else {
          throw err;
        }
      }
    };
    restoring.current = run().catch(() => {
      if (generation.current === version) setError('Chưa thể khôi phục phiên. Vui lòng thử lại.');
    }).finally(() => {
      restoring.current = null;
      if (generation.current === version) setLoading(false);
    });
    return restoring.current;
  }, []);

  useEffect(() => { void restore(); }, [restore]);
  useEffect(() => {
    if (!session || error || loading) return;
    const deadline = Date.parse(session.accessTokenExpiresAt);
    const timer = setTimeout(restore, Math.max(0, deadline - Date.now()));
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && Date.now() >= deadline) void restore();
    });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [session, restore, error, loading]);

  async function signIn(next: LoginSession, source?: 'registration') {
    try {
      const profileKey = pendingProfileKey(next.userId);
      if (source === 'registration') await SecureStore.setItemAsync(profileKey, '1');
      const pending = source === 'registration' || await SecureStore.getItemAsync(profileKey) === '1';
      await SecureStore.setItemAsync(key, next.refreshToken);
      setNeedsProfile(pending);
    } catch {
      await revokeSession(next.refreshToken).catch(() => undefined);
      throw new Error('Không thể lưu phiên an toàn trên thiết bị. Vui lòng đăng nhập lại.');
    }
    generation.current++;
    queryClient.clear();
    setSession(next);
  }

  async function signInDevelopment(role: 'CUSTOMER' | 'OWNER') {
    if (!__DEV__) throw new Error('Phiên thử nghiệm chỉ dùng trong bản phát triển.');
    await signIn(await createDevelopmentSession(role));
  }

  async function signOut() {
    generation.current++;
    setLoading(true);
    try {
      const token = session?.refreshToken ?? await SecureStore.getItemAsync(key);
      if (token) await revokeSession(token).catch(err => { if (session) throw err; });
      await SecureStore.deleteItemAsync(key);
      queryClient.clear();
      setSession(null);
      setError('');
    } catch {
      setError('Chưa đăng xuất được. Vui lòng kiểm tra kết nối rồi thử lại.');
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <Screen><ActivityIndicator accessibilityLabel="Đang tải phiên" /></Screen>;
  if (error) return <Screen><Text>{error}</Text><Button onPress={restore}>Thử khôi phục phiên</Button>
    <Button onPress={signOut}>Thử đăng xuất</Button></Screen>;
  if (session && needsProfile) return <RegistrationProfile key={session.userId} session={session}
    onSignOut={signOut}
    onComplete={async () => {
      await SecureStore.deleteItemAsync(pendingProfileKey(session.userId));
      setNeedsProfile(false);
    }} />;
  return <Context.Provider value={{ session, signIn, signInDevelopment, signOut }}>{children}</Context.Provider>;
}

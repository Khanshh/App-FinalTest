import {
  createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { ApiError } from '../../lib/http';
import { adminMeOptions, createWebSession } from './adminMe';
import { login, revokeSession, type AdminMe } from './api';

type SessionStatus = 'signedOut' | 'signingIn' | 'verifying' | 'authenticated' | 'error';
type WebSession = ReturnType<typeof createWebSession>;

interface SessionContextValue {
  status: SessionStatus;
  admin: AdminMe | undefined;
  error: string | null;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  retryVerification(): void;
  getAccessToken(): Promise<string>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('SessionProvider is required');
  return value;
}

export function SessionProvider({ children }: PropsWithChildren) {
  const cache = useQueryClient();
  const generation = useRef(0);
  const current = useRef<WebSession | null>(null);
  const [session, setSession] = useState<WebSession | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const profile = useQuery(adminMeOptions(session));

  const endSession = useCallback(async (reason: string | null) => {
    const version = ++generation.current;
    const token = current.current?.close();
    current.current = null;
    setSession(null);
    setSigningIn(false);
    setMessage(reason);
    cache.clear();
    if (token) {
      try {
        await revokeSession(token);
      } catch {
        if (generation.current === version) {
          setMessage([reason, 'Máy chủ chưa xác nhận thu hồi phiên.'].filter(Boolean).join(' '));
        }
      }
    }
  }, [cache]);

  useEffect(() => {
    const error = profile.error;
    if (session && current.current === session && error instanceof ApiError &&
        (error.status === 401 || error.status === 403)) {
      void endSession(error.message);
    }
  }, [session, profile.error, endSession]);

  useEffect(() => () => {
    generation.current++;
    current.current?.close();
    current.current = null;
    setSession(null);
    setSigningIn(false);
    cache.clear();
  }, [cache]);

  async function signIn(email: string, password: string) {
    const closing = endSession(null);
    const version = generation.current;
    setSigningIn(true);
    try {
      await closing;
      if (generation.current !== version) return;
      const tokens = await login(email, password);
      if (generation.current !== version) {
        await revokeSession(tokens.refreshToken);
        return;
      }
      const next = createWebSession(version, tokens);
      current.current = next;
      setSession(next);
    } catch (error) {
      if (generation.current === version) {
        setMessage(error instanceof Error ? error.message : 'Chưa thể đăng nhập.');
      }
    } finally {
      if (generation.current === version) setSigningIn(false);
    }
  }

  let status: SessionStatus = signingIn ? 'signingIn' : 'signedOut';
  if (session) {
    if (profile.isError) status = 'error';
    else status = profile.isSuccess ? 'authenticated' : 'verifying';
  }

  async function getAccessToken() {
    if (!session || current.current !== session || status !== 'authenticated') {
      throw new Error('Cần xác minh quyền quản trị.');
    }
    try {
      return await session.accessToken();
    } catch (error) {
      if (current.current === session && error instanceof ApiError && error.status === 401) {
        await endSession(error.message);
      }
      throw error;
    }
  }

  return (
    <SessionContext.Provider value={{
      status,
      admin: status === 'authenticated' ? profile.data : undefined,
      error: session ? profile.error?.message ?? message : message,
      signIn,
      signOut: () => endSession(null),
      retryVerification: () => { if (session) void profile.refetch(); },
      getAccessToken,
    }}>
      {children}
    </SessionContext.Provider>
  );
}

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../lib/http';
import { getAdminMe, login, renewSession, revokeSession, type LoginSession } from './api';
import { SessionProvider, useSession } from './SessionProvider';

vi.mock('./api');

function tokens(name: string): LoginSession {
  return {
    userId: name, email: name + '@gmail.com', tokenType: 'Bearer',
    accessToken: 'access-' + name, refreshToken: 'refresh-' + name,
    accessTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
    refreshTokenExpiresAt: new Date(Date.now() + 600_000).toISOString(),
  };
}

function pending<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

function setup() {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = renderHook(useSession, {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={cache}>
        <SessionProvider>{children}</SessionProvider>
      </QueryClientProvider>
    ),
  });
  const signIn = (name = 'first') => act(() => result.current.signIn(name + '@gmail.com', 'test'));
  return { cache, result, signIn };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(login).mockImplementation(async email => tokens(email.split('@')[0]));
  vi.mocked(getAdminMe).mockImplementation(async access => {
    const name = access.slice('access-'.length);
    return { userId: name, email: name + '@gmail.com', roles: ['ADMIN'] };
  });
  vi.mocked(revokeSession).mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('SessionProvider', () => {
  it('keeps the user signed out when password login fails', async () => {
    vi.mocked(login).mockRejectedValue(new ApiError('Sai mật khẩu', 'http', 401));
    const { result, signIn } = setup();
    await signIn();
    expect(result.current).toMatchObject({ status: 'signedOut', error: 'Sai mật khẩu' });
    expect(getAdminMe).not.toHaveBeenCalled();
  });

  it('withholds admin access until the server confirms the profile', async () => {
    const profile = pending<Awaited<ReturnType<typeof getAdminMe>>>();
    vi.mocked(getAdminMe).mockReturnValue(profile.promise);
    const { result, signIn } = setup();
    await signIn();
    expect(result.current.status).toBe('verifying');
    expect(result.current.admin).toBeUndefined();
    await expect(result.current.getAccessToken()).rejects.toThrow();
    profile.resolve({ userId: 'first', email: 'first@gmail.com', roles: ['CUSTOMER', 'ADMIN'] });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(result.current.admin?.roles).toEqual(['CUSTOMER', 'ADMIN']);
    expect(getAdminMe).toHaveBeenCalledTimes(1);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it.each([401, 403])('revokes the new session when verification returns %i', async status => {
    vi.mocked(getAdminMe).mockRejectedValue(new ApiError('Quyền truy cập', 'http', status));
    const { result, signIn } = setup();
    await signIn();
    await waitFor(() => expect(result.current.status).toBe('signedOut'));
    expect(result.current.admin).toBeUndefined();
    expect(result.current.error).toBe('Quyền truy cập');
    expect(revokeSession).toHaveBeenCalledWith('refresh-first');
  });

  it('recovers from a temporary verification failure without another login', async () => {
    vi.mocked(getAdminMe).mockRejectedValueOnce(new ApiError('Thử lại', 'http', 503));
    const { result, signIn } = setup();
    await signIn();
    await waitFor(() => expect(result.current.status).toBe('error'));
    act(() => result.current.retryVerification());
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(login).toHaveBeenCalledTimes(1);
    expect(revokeSession).not.toHaveBeenCalled();
  });

  it('clears private data on account switch and on logout even if revocation fails', async () => {
    const { cache, result, signIn } = setup();
    await signIn();
    await waitFor(() => expect(result.current.admin?.userId).toBe('first'));
    cache.setQueryData(['private', 'first'], 'first account data');
    await signIn('second');
    await waitFor(() => expect(result.current.admin?.userId).toBe('second'));
    expect(cache.getQueryData(['private', 'first'])).toBeUndefined();
    expect(revokeSession).toHaveBeenCalledWith('refresh-first');
    cache.setQueryData(['private', 'second'], 'second account data');
    vi.mocked(revokeSession).mockRejectedValueOnce(new Error('offline'));
    await act(() => result.current.signOut());
    expect(revokeSession).toHaveBeenCalledWith('refresh-second');
    expect(result.current.status).toBe('signedOut');
    expect(result.current.admin).toBeUndefined();
    expect(result.current.error).toContain('chưa xác nhận thu hồi');
    expect(cache.getQueryData(['private', 'second'])).toBeUndefined();
  });

  it('revokes a late login response after sign-out', async () => {
    const response = pending<LoginSession>();
    vi.mocked(login).mockReturnValue(response.promise);
    const { result } = setup();
    let signingIn!: Promise<void>;
    await act(async () => { signingIn = result.current.signIn('first@gmail.com', 'test'); });
    expect(result.current.status).toBe('signingIn');
    await act(() => result.current.signOut());
    response.resolve(tokens('first'));
    await act(() => signingIn);
    expect(result.current.status).toBe('signedOut');
    expect(getAdminMe).not.toHaveBeenCalled();
    expect(revokeSession).toHaveBeenCalledWith('refresh-first');
  });

  it('signs out when the refresh token is no longer valid', async () => {
    const { result, signIn } = setup();
    await signIn();
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 70_000);
    vi.mocked(renewSession).mockRejectedValue(new ApiError('Phiên hết hạn', 'http', 401));
    await act(async () => {
      await expect(result.current.getAccessToken()).rejects.toMatchObject({ status: 401 });
    });
    expect(result.current.status).toBe('signedOut');
    expect(result.current.admin).toBeUndefined();
  });

  it.each([false, true])('shares one refresh when logout during refresh is %s', async logout => {
    const { result, signIn } = setup();
    await signIn();
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 70_000);
    const refresh = pending<LoginSession>();
    vi.mocked(renewSession).mockReturnValue(refresh.promise);
    const requests = Promise.all([result.current.getAccessToken(), result.current.getAccessToken()]);
    expect(renewSession).toHaveBeenCalledTimes(1);
    expect(renewSession).toHaveBeenCalledWith('refresh-first');
    if (logout) await act(() => result.current.signOut());
    refresh.resolve({ ...tokens('first'), accessToken: 'renewed' });
    if (logout) {
      await expect(requests).rejects.toThrow('Phiên đăng nhập đã thay đổi');
      expect(result.current.status).toBe('signedOut');
    } else {
      await expect(requests).resolves.toEqual(['renewed', 'renewed']);
      await expect(result.current.getAccessToken()).resolves.toBe('renewed');
      expect(renewSession).toHaveBeenCalledTimes(1);
    }
  });
});

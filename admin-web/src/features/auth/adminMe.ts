import { queryOptions } from '@tanstack/react-query';

import { getAdminMe, renewSession, type LoginSession } from './api';

// Each login owns its refresh operation, even when the same account signs in again.
export function createWebSession(id: number, tokens: LoginSession) {
  let pending: Promise<LoginSession> | undefined;
  let active = true;

  async function accessToken() {
    if (!active) throw new Error('Phiên đăng nhập đã thay đổi.');
    if (Date.parse(tokens.accessTokenExpiresAt) <= Date.now() + 5_000) {
      pending ??= renewSession(tokens.refreshToken).finally(() => { pending = undefined; });
      const renewed = await pending;
      if (!active) throw new Error('Phiên đăng nhập đã thay đổi.');
      tokens = renewed;
    }
    return tokens.accessToken;
  }

  return {
    id,
    accessToken,
    close() {
      active = false;
      return tokens.refreshToken;
    },
  };
}

export function adminMeOptions(session: ReturnType<typeof createWebSession> | null) {
  return queryOptions({
    queryKey: ['admin', 'me', session?.id ?? null] as const,
    enabled: session !== null,
    queryFn: async ({ signal }) => {
      if (!session) throw new Error('Vui lòng đăng nhập.');
      return getAdminMe(await session.accessToken(), signal);
    },
  });
}

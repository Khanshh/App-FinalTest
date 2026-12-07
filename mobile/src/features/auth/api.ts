import { http } from '@/lib/http';

export interface LoginSession {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}

export async function createDevelopmentSession(role: 'CUSTOMER' | 'OWNER') {
  return (await http.post<LoginSession>('/auth/dev/session', { role })).data;
}

export async function renewSession(refreshToken: string) {
  return (await http.post<LoginSession>('/auth/refresh', { refreshToken })).data;
}

export async function revokeSession(refreshToken: string) {
  await http.post('/auth/logout', { refreshToken });
}

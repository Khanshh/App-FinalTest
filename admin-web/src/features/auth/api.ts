import { http } from '../../lib/http';

export interface LoginSession {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}

export interface AdminMe {
  userId: string;
  email: string;
  roles: string[];
}

export async function login(email: string, password: string): Promise<LoginSession> {
  const { data } = await http.post<LoginSession>('/auth/login', { email, password });
  return data;
}

export async function renewSession(refreshToken: string): Promise<LoginSession> {
  const { data } = await http.post<LoginSession>('/auth/refresh', { refreshToken });
  return data;
}

export async function revokeSession(refreshToken: string): Promise<void> {
  await http.post<void>('/auth/logout', { refreshToken });
}

export async function getAdminMe(accessToken: string, signal?: AbortSignal): Promise<AdminMe> {
  const { data } = await http.get<AdminMe>('/admin/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  return data;
}

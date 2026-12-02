import { http } from '@/lib/http';

export interface LoginSession {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}

export async function requestCode(email: string) {
  const response = await http.post<{ resendAfterSeconds: number }>('/auth/otp/request', { email });
  return response.data;
}

export async function verifyCode(email: string, otp: string) {
  return (await http.post<LoginSession>('/auth/otp/verify', { email, otp })).data;
}

export async function renewSession(refreshToken: string) {
  return (await http.post<LoginSession>('/auth/refresh', { refreshToken })).data;
}

export async function revokeSession(refreshToken: string) {
  await http.post('/auth/logout', { refreshToken });
}

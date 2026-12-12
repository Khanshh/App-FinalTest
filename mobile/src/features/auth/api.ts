import { http } from '@/lib/http';

export interface LoginSession {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}

export async function requestRegistration(email: string, password: string) {
  const response = await http.post<{ resendAfterSeconds: number }>('/auth/register/request', { email, password });
  return response.data;
}

export async function verifyRegistration(email: string, otp: string) {
  return (await http.post<LoginSession>('/auth/register/verify', { email, otp })).data;
}

export async function login(email: string, password: string) {
  return (await http.post<LoginSession>('/auth/login', { email, password })).data;
}

export async function requestPasswordReset(email: string) {
  return (await http.post<{ resendAfterSeconds: number }>('/auth/password/forgot/request', { email })).data;
}

export async function verifyPasswordReset(email: string, otp: string) {
  return (await http.post<{ resetToken: string }>('/auth/password/forgot/verify', { email, otp })).data;
}

export async function completePasswordReset(resetToken: string, newPassword: string) {
  await http.post('/auth/password/forgot/complete', { resetToken, newPassword });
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

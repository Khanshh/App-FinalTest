import { http } from '@/lib/http';
import type {
  SupportCategory,
  SupportTicket,
  UserProfile,
} from './types';

function authHeader(accessToken?: string) {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
}

export async function fetchBookingStats(accessToken: string, signal: AbortSignal) {
  const { data } = await http.get<{ stats: { bookingsCount: number; playHours: number } }>(
    '/account/overview', { headers: authHeader(accessToken), signal },
  );
  return data.stats;
}

export async function fetchAccountProfile(accessToken: string, signal?: AbortSignal): Promise<UserProfile> {
  const { data } = await http.get('/account/profile', {
    headers: authHeader(accessToken), signal,
  });
  return {
    userId: data.userId,
    email: data.email,
    fullName: data.fullName ?? '',
    phone: data.phone ?? '',
    phoneVerified: data.phoneVerified === true,
    avatarUrl: data.avatarUrl ?? null,
    dateOfBirth: data.dateOfBirth ?? '',
    area: data.area ?? '',
    gender: data.gender ?? null,
    roles: data.roles ?? [],
    isOwner: Boolean(data.isOwner),
  };
}

export async function updateAccountProfile(
  accessToken: string,
  payload: Partial<{
    fullName: string;
    phone: string;
    avatarUrl: string | null;
    dateOfBirth: string | null;
    area: string;
    gender: UserProfile['gender'];
  }>,
): Promise<UserProfile> {
  const { data } = await http.patch('/account/profile', payload, {
    headers: authHeader(accessToken),
  });
  return {
    userId: data.userId,
    email: data.email,
    fullName: data.fullName ?? '',
    phone: data.phone ?? '',
    phoneVerified: data.phoneVerified === true,
    avatarUrl: data.avatarUrl ?? null,
    dateOfBirth: data.dateOfBirth ?? '',
    area: data.area ?? '',
    gender: data.gender ?? null,
    roles: data.roles ?? [],
    isOwner: Boolean(data.isOwner),
  };
}

export async function submitSupportTicket(
  payload: {
    category: SupportCategory;
    subject: string;
    message: string;
    contactPhone?: string;
  },
  accessToken?: string,
): Promise<SupportTicket> {
  const { data } = await http.post<SupportTicket>('/support/tickets', payload, {
    headers: authHeader(accessToken),
  });
  return data;
}

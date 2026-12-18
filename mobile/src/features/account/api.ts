import { http } from '@/lib/http';
import type {
  CustomerPromotion,
  OwnerPaymentQr,
  OwnerPromotion,
  PromotionStatus,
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

export async function fetchAccountProfile(accessToken: string): Promise<UserProfile> {
  const { data } = await http.get('/account/profile', {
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

export async function fetchOwnerPaymentQrs(accessToken: string): Promise<OwnerPaymentQr[]> {
  const { data } = await http.get<OwnerPaymentQr[]>('/owner/payment-qrs', {
    headers: authHeader(accessToken),
  });
  return data;
}

export async function saveOwnerPaymentQr(
  accessToken: string,
  payload: {
    id?: string;
    bankName: string;
    accountNumber: string;
    accountHolder: string;
    qrImageUrl: string | null;
    isDefault: boolean;
  },
): Promise<OwnerPaymentQr> {
  const { data } = await http.put<OwnerPaymentQr>('/owner/payment-qrs', payload, {
    headers: authHeader(accessToken),
  });
  return data;
}

export async function fetchCustomerPromotions(accessToken: string, signal?: AbortSignal) {
  const { data } = await http.get<CustomerPromotion[]>('/promotions', {
    headers: authHeader(accessToken), signal,
  });
  return data;
}

export async function fetchOwnerPromotions(
  accessToken: string,
  status?: PromotionStatus,
  signal?: AbortSignal,
): Promise<{
  items: OwnerPromotion[];
  totalUsed: number;
  activeCount: number;
  totalDiscountVnd: string;
}> {
  const { data } = await http.get('/owner/promotions', {
    params: status ? { status } : undefined,
    headers: authHeader(accessToken),
    signal,
  });
  return data;
}

export async function createOwnerPromotion(
  accessToken: string,
  payload: Omit<OwnerPromotion, 'id' | 'usedCount' | 'updatedAt'>,
): Promise<OwnerPromotion> {
  const { data } = await http.post<OwnerPromotion>('/owner/promotions', payload, {
    headers: authHeader(accessToken),
  });
  return data;
}

export async function updateOwnerPromotion(
  accessToken: string,
  id: string,
  payload: Partial<Omit<OwnerPromotion, 'id' | 'usedCount' | 'updatedAt'>>,
): Promise<OwnerPromotion> {
  const { data } = await http.patch<OwnerPromotion>(`/owner/promotions/${id}`, payload, {
    headers: authHeader(accessToken),
  });
  return data;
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

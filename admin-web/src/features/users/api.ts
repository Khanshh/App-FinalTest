import { http } from '../../lib/http';

export interface AdminUserSummaryDto {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  roles: string[];
  isOwner: boolean;
  bookingCount: number;
}

export interface AdminUserListResponse {
  total: number;
  items: AdminUserSummaryDto[];
}

export interface AdminUserStatsDto {
  bookings: number;
  hours: number;
  cancellations: number;
}

export interface AdminUserBookingDto {
  id: string;
  facilityName: string;
  timeRange: string;
  status: string;
}

export interface AdminUserDetailResponse {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  roles: string[];
  joinedAt: string;
  accountStatus: string | null;
  ownerApplicationStatus: string | null;
  stats: AdminUserStatsDto;
  recentBookings: AdminUserBookingDto[];
}

export async function listUsers(
  token: string,
  q?: string,
  signal?: AbortSignal,
): Promise<AdminUserListResponse> {
  const { data } = await http.get<AdminUserListResponse>('/admin/users', {
    headers: { Authorization: `Bearer ${token}` },
    params: q?.trim() ? { q: q.trim() } : undefined,
    signal,
  });
  return data;
}

export async function getUserDetail(
  token: string,
  userId: string,
  signal?: AbortSignal,
): Promise<AdminUserDetailResponse> {
  const { data } = await http.get<AdminUserDetailResponse>(`/admin/users/${userId}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  return data;
}

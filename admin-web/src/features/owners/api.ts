import { http } from '../../lib/http';

export interface AdminOwnerSummaryDto {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  facilityCount: number;
}

export interface AdminOwnerListResponse {
  total: number;
  items: AdminOwnerSummaryDto[];
}

export interface AdminOwnerFacilityDto {
  id: string;
  name: string;
  address: string;
  isInitial: boolean;
  visible: boolean;
}

export interface AdminOwnerDetailResponse {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  approvedByEmail: string | null;
  approvedAt: string | null;
  facilities: AdminOwnerFacilityDto[];
}

export async function listOwners(
  token: string,
  q?: string,
  signal?: AbortSignal,
): Promise<AdminOwnerListResponse> {
  const { data } = await http.get<AdminOwnerListResponse>('/admin/owners', {
    headers: { Authorization: `Bearer ${token}` },
    params: q?.trim() ? { q: q.trim() } : undefined,
    signal,
  });
  return data;
}

export async function getOwnerDetail(
  token: string,
  ownerId: string,
  signal?: AbortSignal,
): Promise<AdminOwnerDetailResponse> {
  const { data } = await http.get<AdminOwnerDetailResponse>(`/admin/owners/${ownerId}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  return data;
}

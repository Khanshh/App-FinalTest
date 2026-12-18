import { http } from '../../lib/http';

export interface AdminSummaryResponse {
  pendingApplicationsCount: number;
  approvedApplicationsCount: number;
  ownersCount: number;
  usersCount: number;
}

export async function getAdminSummary(
  token: string,
  signal?: AbortSignal,
): Promise<AdminSummaryResponse> {
  const { data } = await http.get<AdminSummaryResponse>('/admin/summary', {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  return data;
}

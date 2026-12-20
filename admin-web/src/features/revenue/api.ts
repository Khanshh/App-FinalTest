import { http } from '../../lib/http';

export interface RevenueFilters {
  venueId?: string;
  fromDate?: string;
  toDate?: string;
  page: number;
  size: number;
}

export interface RevenuePageData {
  totalVnd: string;
  todayVnd: string;
  monthVnd: string;
  totalElements: number;
  page: number;
  size: number;
  venues: { id: string; name: string }[];
  daily: { day: string; amountVnd: string }[];
  items: {
    bookingCode: string;
    reference: string;
    venueName: string;
    courtName: string;
    amountVnd: string;
    paidAt: string;
  }[];
}

export async function getRevenue(token: string, params: RevenueFilters, signal: AbortSignal) {
  const { data } = await http.get<RevenuePageData>('/admin/revenue', {
    params,
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  return data;
}

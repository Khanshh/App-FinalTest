import { http } from '@/lib/http';
import type {
  OwnerApplication,
  OwnerApplicationPayload,
  OwnerBookingDetail,
  OwnerCourt,
  OwnerCourtCreatePayload,
  OwnerVenueSchedule,
  OwnerVenuesOverview,
} from './types';

function authHeader(accessToken?: string) {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
}

export async function fetchMyOwnerApplications(accessToken: string): Promise<OwnerApplication[]> {
  const { data } = await http.get<OwnerApplication[]>('/owner-applications/me', {
    headers: authHeader(accessToken),
  });
  return data;
}

export async function submitOwnerApplication(
  accessToken: string,
  payload: OwnerApplicationPayload,
): Promise<OwnerApplication> {
  const { data } = await http.post<OwnerApplication>('/owner-applications', payload, {
    headers: authHeader(accessToken),
  });
  return data;
}

export async function updateOwnerApplication(
  accessToken: string,
  applicationId: string,
  payload: Partial<OwnerApplicationPayload>,
): Promise<OwnerApplication> {
  const { data } = await http.patch<OwnerApplication>(
    `/owner-applications/${applicationId}`,
    payload,
    { headers: authHeader(accessToken) },
  );
  return data;
}

export async function autoApproveOwnerApplication(
  accessToken: string,
  applicationId: string,
): Promise<OwnerApplication> {
  const { data } = await http.post<OwnerApplication>(
    `/owner-applications/${applicationId}/auto-approve`,
    {},
    { headers: authHeader(accessToken) },
  );
  return data;
}

export async function fetchOwnerVenues(accessToken: string): Promise<OwnerVenuesOverview> {
  const { data } = await http.get<OwnerVenuesOverview>('/owner/venues', {
    headers: authHeader(accessToken),
  });
  return data;
}

export async function fetchOwnerVenueSchedule(
  accessToken: string,
  venueId: string,
  params?: { date?: string; courtId?: string },
): Promise<OwnerVenueSchedule> {
  const { data } = await http.get<OwnerVenueSchedule>(`/owner/venues/${venueId}/schedule`, {
    params,
    headers: authHeader(accessToken),
  });
  return data;
}

export async function createOwnerCourt(
  accessToken: string,
  venueId: string,
  payload: OwnerCourtCreatePayload,
): Promise<OwnerCourt> {
  const { data } = await http.post<OwnerCourt>(`/owner/venues/${venueId}/courts`, payload, {
    headers: authHeader(accessToken),
  });
  return data;
}

export async function fetchOwnerBookingDetail(
  accessToken: string,
  bookingId: string,
): Promise<OwnerBookingDetail> {
  const { data } = await http.get<OwnerBookingDetail>(`/owner/bookings/${bookingId}`, {
    headers: authHeader(accessToken),
  });
  return data;
}

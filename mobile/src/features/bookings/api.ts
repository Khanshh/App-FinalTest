import type { ImagePickerAsset } from 'expo-image-picker';
import type { MediaUpload } from '@/features/messages/api';
import type { Page } from '@/lib/apiTypes';
import { http } from '@/lib/http';

export type Tab = 'upcoming' | 'past' | 'cancelled';
export type Tag = { id: string; label: string };
export type Booking = {
  id: string; courtName: string; venueName: string; startAt: string; endAt: string;
  status: 'CONFIRMED' | 'PENDING_PAYMENT' | 'CANCELLED'; cancelledAt: string | null;
  canResumePayment?: boolean;
  canReview: boolean; review: { id: string; rating: number; comment: string | null } | null;
};
export type AvailabilitySlot = { startAt: string; endAt: string; available: boolean };
type CourtAvailability = { courtId: string; date: string; slots: AvailabilitySlot[] };
export type Review = { rating: number; comment: string | null; tags: Tag[]; media: MediaUpload[]; isAnonymous: boolean };
type BookingDetail = Pick<Booking, 'venueName' | 'courtName' | 'startAt' | 'endAt' | 'status'> & {
  bookingCode: string; address: string | null; contactPhone: string | null; canCancel?: boolean;
  totalVnd?: string | null; paymentStatus?: 'PENDING' | 'PAID' | 'EXPIRED' | null;
  canResumePayment?: boolean;
};
type Input = { rating: number; comment: string; tagIds: string[]; mediaIds: string[]; isAnonymous: boolean };
const headers = (token: string) => ({ Authorization: 'Bearer ' + token });
const path = (id: string) => '/me/bookings/' + encodeURIComponent(id) + '/review';

export const bookingsApi = {
  async availability(courtId: string, date: string, signal: AbortSignal) {
    const court = encodeURIComponent(courtId);
    return (await http.get<CourtAvailability>(`/courts/${court}/availability`, {
      params: { date },
      signal,
    })).data;
  },
  async detail(token: string, id: string, signal: AbortSignal) {
    return (await http.get<BookingDetail>('/me/bookings/' + encodeURIComponent(id), { headers: headers(token), signal })).data;
  },
  async cancel(token: string, id: string) {
    return (await http.post<BookingDetail>('/me/bookings/' + encodeURIComponent(id) + '/cancel', undefined, { headers: headers(token) })).data;
  },
  async list(token: string, tab: Tab, pending: boolean, page: number, signal: AbortSignal) {
    return (await http.get<Page<Booking> & { pendingReviewCount: number }>('/me/bookings', {
      headers: headers(token), signal, params: { tab, page, reviewStatus: pending ? 'pending' : undefined },
    })).data;
  },
  async tags(token: string, signal: AbortSignal) {
    return (await http.get<Tag[]>('/review-tags', { headers: headers(token), signal })).data;
  },
  async read(token: string, id: string, signal: AbortSignal) {
    return (await http.get<Review>(path(id), { headers: headers(token), signal })).data;
  },
  async submit(token: string, id: string, body: Input) {
    return (await http.post<Review>(path(id), body, { headers: headers(token) })).data;
  },
  async upload(token: string, asset: ImagePickerAsset) {
    const data = new FormData();
    const type = asset.mimeType || (asset.type === 'video' ? 'video/mp4' : 'image/jpeg');
    data.append('file', asset.file ?? { uri: asset.uri, name: asset.fileName || 'review.' + type.split('/')[1], type } as unknown as Blob);
    return (await http.post<MediaUpload>('/media', data, { headers: headers(token), timeout: 120000 })).data;
  },
};

export interface BookingSelection {
  courtId: string;
  startsAt: string;
  endsAt: string;
}

export interface BookingQuote extends BookingSelection {
  venue: { id: string; name: string; address: string | null; contactPhone?: string | null };
  court: { id: string; name: string; description: string | null };
  durationMinutes: number;
  hourlyPriceVnd: string;
  totalVnd: string;
}

export interface Checkout {
  id: string;
  bookingCode: string;
  status: 'HELD' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED';
  quote: BookingQuote;
  playerCount: number;
  holdExpiresAt: string;
  confirmedAt: string | null;
  serverTime: string;
  payment: {
    reference: string;
    amountVnd: string;
    bankName: string;
    recipientName: string;
    accountNumber: string;
    confirmationMode: 'SEPAY';
    qrImageUrl: string;
    expiresAt: string;
  } | null;
}

export async function getBookingQuote(selection: BookingSelection, signal?: AbortSignal) {
  return (await http.post<BookingQuote>('/bookings/quote', selection, { signal })).data;
}

export async function holdBooking(
  selection: BookingSelection, playerCount: number, expectedTotalVnd: string, key: string, token: string,
) {
  const { data } = await http.post<Checkout>(
    '/bookings', { ...selection, playerCount, expectedTotalVnd },
    { headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': key } },
  );
  return data;
}

export async function readCheckout(id: string, token: string, signal?: AbortSignal) {
  return (await http.get<Checkout>(`/bookings/${id}`, {
    headers: { Authorization: `Bearer ${token}` }, signal,
  })).data;
}

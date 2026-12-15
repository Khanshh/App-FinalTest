import { http } from '@/lib/http';

export interface BookingSelection {
  courtId: string;
  startsAt: string;
  endsAt: string;
}

export interface BookingQuote extends BookingSelection {
  venue: { id: string; name: string; address: string | null };
  court: { id: string; name: string; description: string | null };
  durationMinutes: number;
  hourlyPriceVnd: string;
  totalVnd: string;
}

export interface Checkout {
  id: string;
  bookingCode: string;
  status: 'HELD' | 'CONFIRMED' | 'EXPIRED';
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

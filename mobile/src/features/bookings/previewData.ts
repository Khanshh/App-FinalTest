import type { BookingQuote, Checkout } from './api';

export function createBookingPreview(): Checkout {
  const now = Date.now();
  const starts = new Date(now + 86_400_000).toISOString().slice(0, 10);
  const quote: BookingQuote = {
    courtId: 'preview-court',
    court: { id: 'preview-court', name: 'Sân 3', description: 'Thảm Yonex' },
    venue: { id: 'venue-tan-binh-arena', name: 'Tân Bình Arena', address: '145 Trường Chinh, TP. Hồ Chí Minh' },
    startsAt: `${starts}T11:00:00Z`,
    endsAt: `${starts}T12:30:00Z`,
    durationMinutes: 90,
    hourlyPriceVnd: '160000',
    totalVnd: '248500',
  };
  const expiresAt = new Date(now + 600_000).toISOString();
  return {
    id: 'preview',
    bookingCode: 'SHT-DEMO',
    status: 'HELD',
    quote,
    playerCount: 4,
    holdExpiresAt: expiresAt,
    confirmedAt: null,
    serverTime: new Date(now).toISOString(),
    payment: {
      reference: 'SHT 2849',
      amountVnd: quote.totalVnd,
      bankName: 'MB Bank',
      recipientName: 'CTY SHUTTLE',
      accountNumber: 'MẪU-8891',
      qrImageUrl: '',
      expiresAt,
    },
  };
}

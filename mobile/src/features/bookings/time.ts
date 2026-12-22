const timezone = 'Asia/Ho_Chi_Minh';

const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
});
const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function dateLabel(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dateFormatter.format(date) : '—';
}

export function timeLabel(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? timeFormatter.format(date) : '—';
}

export function vietnamDateKey(date: Date): string {
  // Vietnam uses UTC+07 year-round. Keep API keys independent of device locale and calendar.
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}

function minutesFromTime(value: string): number {
  if (value === '24:00') return 1440;
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(value);
  if (!match || Number(match[1]) > 23) return Number.NaN;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function bookingRangeInUtc(
  date: string, start: string, end: string, opening: string, closing: string, now = Date.now(),
) {
  // Match the backend's Vietnam civil time (UTC+07:00) regardless of device timezone.
  const midnight = Date.parse(`${date}T00:00:00+07:00`);
  const startMinutes = minutesFromTime(start);
  const endMinutes = minutesFromTime(end);
  const openingMinutes = minutesFromTime(opening);
  const closingMinutes = minutesFromTime(closing);
  if (vietnamDateKey(new Date(midnight)) !== date || !Number.isFinite(midnight) || ![startMinutes, endMinutes].every(Number.isFinite)) {
    throw new Error('Nhập giờ bắt đầu và kết thúc theo dạng HH:mm.');
  }
  if (endMinutes <= startMinutes) throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
  if (!(openingMinutes <= startMinutes && endMinutes <= closingMinutes)) {
    throw new Error('Khung giờ phải nằm trong giờ mở cửa của sân.');
  }
  const startsAt = midnight + startMinutes * 60_000;
  const endsAt = midnight + endMinutes * 60_000;
  if (startsAt <= now) throw new Error('Giờ bắt đầu phải ở trong tương lai.');
  return { startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString() };
}

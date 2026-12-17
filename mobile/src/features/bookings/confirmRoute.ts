import type { BookingSelection } from './api';

export interface BookingConfirmParams extends BookingSelection {
  playerCount?: string;
}

type RawParams = Record<keyof BookingConfirmParams, string | string[] | undefined>;

const courtUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dateTimeWithZone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

export function parseBookingConfirmParams({ courtId, startsAt, endsAt, playerCount }: RawParams) {
  if (!courtId || !startsAt || !endsAt) {
    return { error: 'Chưa có thông tin khung giờ đã chọn.' };
  }
  if (typeof courtId !== 'string' || !courtUuid.test(courtId)) {
    return { error: 'Mã sân không hợp lệ.' };
  }
  if (
    typeof startsAt !== 'string' || typeof endsAt !== 'string' ||
    !dateTimeWithZone.test(startsAt) || !dateTimeWithZone.test(endsAt) ||
    !Number.isFinite(Date.parse(startsAt)) || !Number.isFinite(Date.parse(endsAt))
  ) {
    return { error: 'Ngày giờ đặt sân phải có múi giờ hợp lệ.' };
  }
  if (Date.parse(endsAt) <= Date.parse(startsAt)) {
    return { error: 'Giờ kết thúc phải sau giờ bắt đầu.' };
  }
  if (playerCount !== undefined && (
    typeof playerCount !== 'string' || !/^\d+$/.test(playerCount) ||
    Number(playerCount) < 1 || Number(playerCount) > 2_147_483_647
  )) {
    return { error: 'Số người phải là số nguyên dương hợp lệ.' };
  }
  const params: BookingConfirmParams = { courtId, startsAt, endsAt, playerCount };
  return { params };
}

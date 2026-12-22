import { bookingRangeInUtc, dateLabel, timeLabel, vietnamDateKey } from './time';

it('uses the Vietnam calendar day across midnight, even when the device has another timezone', () => {
  expect(vietnamDateKey(new Date('2026-12-31T16:59:59Z'))).toBe('2026-12-31');
  expect(vietnamDateKey(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01');
});

it('does not display invalid timestamps or roll a nonexistent booking day into March', () => {
  expect(dateLabel('invalid')).toBe('—');
  expect(timeLabel('')).toBe('—');
  expect(() => bookingRangeInUtc('2030-02-30', '10:00', '11:00', '06:00', '20:00', 0)).toThrow();
});

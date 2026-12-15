const timezone = 'Asia/Ho_Chi_Minh';

const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
});
const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function dateLabel(value: string): string {
  return dateFormatter.format(new Date(value));
}

export function timeLabel(value: string): string {
  return timeFormatter.format(new Date(value));
}

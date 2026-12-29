export const JAKARTA_TIME_ZONE = 'Asia/Jakarta';

const dateKey = new Intl.DateTimeFormat('sv-SE', { timeZone: JAKARTA_TIME_ZONE, dateStyle: 'short' });
const dateLabel = new Intl.DateTimeFormat('id-ID', {
  timeZone: JAKARTA_TIME_ZONE, day: 'numeric', month: 'short', year: 'numeric',
});
const timeLabel = new Intl.DateTimeFormat('en-GB', {
  timeZone: JAKARTA_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function jakartaDate(date = new Date()) {
  return dateKey.format(date);
}

export function jakartaTime(date: Date) {
  return timeLabel.format(date);
}

export function formatJakartaDate(day: string) {
  return dateLabel.format(new Date(`${day}T00:00:00+07:00`));
}

export function addCalendarDays(day: string, count: number) {
  const date = new Date(`${day}T00:00:00Z`);

  date.setUTCDate(date.getUTCDate() + count);

  return date.toISOString().slice(0, 10);
}

export function jakartaDayBounds(day = jakartaDate()): [string, string] {
  const start = new Date(`${day}T00:00:00+07:00`).toISOString();
  const end = new Date(`${addCalendarDays(day, 1)}T00:00:00+07:00`).toISOString();

  return [start, end];
}

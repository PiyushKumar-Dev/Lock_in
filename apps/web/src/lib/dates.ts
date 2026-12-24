import { addDays, nowIn } from '@lockin/shared';

/** Today in the user's own time zone (falls back to the browser's). */
export const todayFor = (tz?: string) => nowIn(tz || Intl.DateTimeFormat().resolvedOptions().timeZone).date;

const fmtLong = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
export const longDate = (d: string) => fmtLong.format(new Date(`${d}T00:00:00Z`));

/** Minutes from the day's midnight → "7:30 AM"-style local clock label. */
export function clock(min: number): string {
  const n = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(n / 60);
  const m = n % 60;
  const d = new Date(Date.UTC(2000, 0, 1, h, m));
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(
    d,
  );
}

export const relDay = (d: string, today: string) =>
  d === today
    ? 'Today'
    : d === addDays(today, -1)
      ? 'Yesterday'
      : d === addDays(today, 1)
        ? 'Tomorrow'
        : null;

const fmtShort = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** "16 Dec" */
export const shortDate = (d: string) => fmtShort.format(new Date(`${d}T00:00:00Z`));
const fmtMonth = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** "2026-12" → "December 2026" */
export const monthLabel = (ym: string) => fmtMonth.format(new Date(`${ym}-01T00:00:00Z`));
const fmtWd = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' });
export const weekdayShort = (d: string) => fmtWd.format(new Date(`${d}T00:00:00Z`));
const fmtWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' });
/** "Thursday" */
export const weekdayLong = (d: string) => fmtWeekday.format(new Date(`${d}T00:00:00Z`));
const fmtDayMonth = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** "24 December" */
export const dayMonth = (d: string) => fmtDayMonth.format(new Date(`${d}T00:00:00Z`));

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
/** "just now", "5 minutes ago", "yesterday", "3 days ago", then a plain date. */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.round((now - new Date(iso).getTime()) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86_400) return rtf.format(-Math.round(s / 3600), 'hour');
  if (s < 7 * 86_400) return rtf.format(-Math.round(s / 86_400), 'day');
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

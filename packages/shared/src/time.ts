/** Pure date/time helpers on plain strings, so client and server agree regardless of their own time zone. */

const HM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "HH:mm" → minutes since midnight, or null for empty/invalid. */
export function hm2m(v: string | null | undefined): number | null {
  if (!v) return null;
  const m = HM.exec(v);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Minutes (any integer, may be ≥ 1440 or negative) → "HH:mm" on a 24-hour clock. */
export function m2hm(min: number): string {
  const n = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
}

/** Duration in minutes → "1h 05m" / "45m". */
export function fmtDur(min: number): string {
  const a = Math.abs(Math.round(min));
  const h = Math.floor(a / 60);
  const m = a % 60;
  return `${min < 0 ? '−' : ''}${h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`}`;
}

const parse = (d: string) => {
  const [y, m, day] = d.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, day));
};
const fmt = (dt: Date) => dt.toISOString().slice(0, 10);

/** "YYYY-MM-DD" ± n days. */
export function addDays(d: string, n: number): string {
  const dt = parse(d);
  dt.setUTCDate(dt.getUTCDate() + n);
  return fmt(dt);
}

/** Whole days from a to b ("2026-01-01" → "2026-01-03" is 2; negative when b is earlier). */
export function daysBetween(a: string, b: string): number {
  return Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(d: string): number {
  return (parse(d).getUTCDay() + 6) % 7;
}

/** Monday of the week containing d (weeks run Monday → Sunday). */
export function mondayOf(d: string): string {
  return addDays(d, -weekdayIndex(d));
}

/** Every date from `from` to `to`, inclusive. */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** All dates of "YYYY-MM". */
export function monthDates(ym: string): string[] {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return dateRange(`${ym}-01`, `${ym}-${String(last).padStart(2, '0')}`);
}

/** Today's date and the wall-clock time in an IANA time zone. */
export function nowIn(
  timeZone: string,
  at: Date = new Date(),
): { date: string; time: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  const time = `${get('hour')}:${get('minute')}`;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time, minutes: hm2m(time)! };
}

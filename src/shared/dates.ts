// Calendar helpers. Days roll over at 00:00 UTC, when the daily post goes up.

export const DAY_MS = 86_400_000;

export const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** "2026-12-08" for the UTC day containing `ms`. */
export function dateKeyFromMs(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** Midnight UTC (ms) of a date key. */
export function msFromDateKey(key: string): number {
  const [y, m, d] = key.split('-').map((part) => Number.parseInt(part, 10));
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/** Whole days since 1970-01-01 (UTC). */
export function dayIndexFromKey(key: string): number {
  return Math.round(msFromDateKey(key) / DAY_MS);
}

export function dateKeyFromDayIndex(day: number): string {
  return dateKeyFromMs(day * DAY_MS);
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekdayFromKey(key: string): number {
  return new Date(msFromDateKey(key)).getUTCDay();
}

export function weekdayName(key: string): string {
  return WEEKDAYS[weekdayFromKey(key)] ?? 'Today';
}

/** Next 00:00 UTC strictly after `ms`. */
export function nextResetAt(ms: number): number {
  return (Math.floor(ms / DAY_MS) + 1) * DAY_MS;
}

export function shiftDateKey(key: string, days: number): string {
  return dateKeyFromDayIndex(dayIndexFromKey(key) + days);
}

/** "Tue, Dec 8" */
export function shortDate(key: string): string {
  const d = new Date(msFromDateKey(key));
  const wd = (WEEKDAYS[d.getUTCDay()] ?? '').slice(0, 3);
  const month = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ][d.getUTCMonth()];
  return `${wd}, ${month ?? ''} ${d.getUTCDate()}`;
}

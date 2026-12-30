import { Temporal } from '@js-temporal/polyfill';
import { AppError } from '../errors';

export function dateBounds(from: string, to: string, timeZone: string) {
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to))
      throw new Error('Invalid date');
    const first = Temporal.PlainDate.from(from);
    const last = Temporal.PlainDate.from(to);
    const days = first.until(last).days;
    if (days < 0 || days > 1095) throw new Error('Invalid range');
    const start = first.toZonedDateTime(timeZone).toInstant();
    const end = last.add({ days: 1 }).toZonedDateTime(timeZone).toInstant();
    return { start: new Date(start.epochMilliseconds), end: new Date(end.epochMilliseconds) };
  } catch {
    throw new AppError(
      400,
      'INVALID_DATE_RANGE',
      'Use valid dates, a valid time zone, and a range of at most three years.',
    );
  }
}

export function longestStreak(days: string[]): number {
  const unique = [...new Set(days)].sort();
  let longest = 0,
    current = 0,
    previous: Temporal.PlainDate | null = null;
  for (const value of unique) {
    const date = Temporal.PlainDate.from(value);
    current = previous && previous.until(date).days === 1 ? current + 1 : 1;
    longest = Math.max(longest, current);
    previous = date;
  }
  return longest;
}

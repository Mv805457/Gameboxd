import { describe, expect, it } from 'vitest';
import { dateBounds, longestStreak } from './time';

describe('calendar ranges', () => {
  it('uses local calendar boundaries across daylight saving transitions', () => {
    const spring = dateBounds('2026-03-08', '2026-03-08', 'America/New_York');
    const autumn = dateBounds('2026-11-01', '2026-11-01', 'America/New_York');
    expect((spring.end.getTime() - spring.start.getTime()) / 3_600_000).toBe(23);
    expect((autumn.end.getTime() - autumn.start.getTime()) / 3_600_000).toBe(25);
    expect(() => dateBounds('2026-02-30', '2026-03-01', 'UTC')).toThrow();
    expect(() => dateBounds('2026-01-01', '2026-01-02', 'Not/AZone')).toThrow();
  });
  it('counts consecutive local dates only once', () => {
    expect(longestStreak(['2026-01-02', '2026-01-01', '2026-01-02', '2026-01-05'])).toBe(2);
    expect(longestStreak([])).toBe(0);
  });
});

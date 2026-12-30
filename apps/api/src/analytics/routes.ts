import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../security';
import { dateBounds, longestStreak } from './time';

function csvValue(value: string | number | boolean | null): string {
  let text = value === null ? '' : String(value);
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function analyticsRoutes(db: PrismaClient) {
  const router = Router();
  router.use(requireAuth(db));
  router.get('/summary', async (req, res) => {
    const userId = req.auth!.userId;
    const [groups, time, ratings] = await Promise.all([
      db.libraryEntry.groupBy({ by: ['status'], where: { userId }, _count: { _all: true } }),
      db.playSession.aggregate({ where: { entry: { userId } }, _sum: { durationMin: true } }),
      db.libraryEntry.aggregate({ where: { userId }, _avg: { ratingHalf: true } }),
    ]);
    const counts = Object.fromEntries(groups.map((group) => [group.status, group._count._all]));
    const played = ['PLAYING', 'COMPLETED', 'ON_HOLD', 'DROPPED', 'REPLAY'].reduce((sum, key) => sum + (counts[key] ?? 0), 0);
    const completed = counts.COMPLETED ?? 0;
    res.json({ data: { counts, played, completed, completionPercentage: played ? Math.round(completed / played * 100) : 0, totalMinutes: time._sum.durationMin ?? 0, averageRating: ratings._avg.ratingHalf === null ? null : ratings._avg.ratingHalf / 2 } });
  });
  router.get('/activity', async (req, res) => {
    const input = z.object({ from: z.string(), to: z.string(), timeZone: z.string().min(1).max(100) }).parse(req.query);
    const { start, end } = dateBounds(input.from, input.to, input.timeZone);
    const userId = req.auth!.userId;
    const [daily, ratings] = await Promise.all([
      db.$queryRaw<{ day: string; minutes: number; sessions: number }[]>`
        SELECT to_char((s."playedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${input.timeZone}, 'YYYY-MM-DD') AS day,
               SUM(s."durationMin")::int AS minutes, COUNT(*)::int AS sessions
        FROM "PlaySession" s JOIN "LibraryEntry" e ON e.id = s."entryId"
        WHERE e."userId" = ${userId}
          AND s."playedAt" >= (${start}::timestamptz AT TIME ZONE 'UTC')
          AND s."playedAt" < (${end}::timestamptz AT TIME ZONE 'UTC')
        GROUP BY 1 ORDER BY 1`,
      db.libraryEntry.groupBy({ by: ['ratingHalf'], where: { userId, ratingHalf: { not: null } }, _count: { _all: true } }),
    ]);
    const byMonth = new Map<string, number>();
    for (const day of daily) byMonth.set(day.day.slice(0, 7), (byMonth.get(day.day.slice(0, 7)) ?? 0) + day.minutes);
    res.json({ data: { from: input.from, to: input.to, timeZone: input.timeZone, daily, monthly: [...byMonth].map(([month, minutes]) => ({ month, minutes })), totalMinutes: daily.reduce((sum, day) => sum + day.minutes, 0), sessions: daily.reduce((sum, day) => sum + day.sessions, 0), longestStreak: longestStreak(daily.map((day) => day.day)), ratingDistribution: ratings.map((rating) => ({ ratingHalf: rating.ratingHalf, count: rating._count._all })) } });
  });
  router.get('/export.json', async (req, res) => {
    const userId = req.auth!.userId;
    const [profile, library, reviews] = await db.$transaction([
      db.user.findUniqueOrThrow({ where: { id: userId }, select: { username: true, email: true, displayName: true, bio: true, isPrivate: true, createdAt: true } }),
      db.libraryEntry.findMany({ where: { userId }, include: { game: { select: { rawgId: true, name: true } }, sessions: true } }),
      db.review.findMany({ where: { userId }, include: { game: { select: { rawgId: true, name: true } } } }),
    ], { isolationLevel: 'RepeatableRead' });
    res.set('Cache-Control', 'no-store').attachment('gamelog-export.json').json({ exportedAt: new Date().toISOString(), profile, library, reviews });
  });
  router.get('/library.csv', async (req, res) => {
    const userId = req.auth!.userId;
    const entries = await db.libraryEntry.findMany({ where: { userId }, include: { game: { select: { name: true, rawgId: true } }, sessions: { select: { durationMin: true } } }, orderBy: { createdAt: 'asc' } });
    const rows = [['Game', 'RAWG ID', 'Status', 'Rating / 5', 'Favorite', 'Playtime minutes'], ...entries.map((entry) => [entry.game.name, entry.game.rawgId, entry.status, entry.ratingHalf === null ? null : entry.ratingHalf / 2, entry.favorite, entry.sessions.reduce((sum, session) => sum + session.durationMin, 0)])];
    res.set('Cache-Control', 'no-store').type('text/csv').attachment('gamelog-library.csv').send(`\uFEFF${rows.map((row) => row.map(csvValue).join(',')).join('\r\n')}\r\n`);
  });
  return router;
}

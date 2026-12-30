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
    const [
      groups,
      time,
      ratings,
      genreRows,
      platformRows,
      playedRows,
      reviewCount,
      likesReceived,
      commentsReceived,
    ] = await Promise.all([
      db.libraryEntry.groupBy({ by: ['status'], where: { userId }, _count: { _all: true } }),
      db.playSession.aggregate({ where: { entry: { userId } }, _sum: { durationMin: true } }),
      db.libraryEntry.aggregate({ where: { userId }, _avg: { ratingHalf: true } }),
      db.gameGenre.groupBy({
        by: ['genreId'],
        where: { game: { library: { some: { userId } } } },
        _count: { _all: true },
      }),
      db.playSession.groupBy({
        by: ['platform'],
        where: { entry: { userId }, platform: { not: null } },
        _sum: { durationMin: true },
      }),
      db.playSession.groupBy({
        by: ['entryId'],
        where: { entry: { userId } },
        _sum: { durationMin: true },
      }),
      db.review.count({ where: { userId } }),
      db.reviewLike.count({ where: { review: { userId } } }),
      db.comment.count({ where: { review: { userId } } }),
    ]);
    const counts = Object.fromEntries(groups.map((group) => [group.status, group._count._all]));
    const played = ['PLAYING', 'COMPLETED', 'ON_HOLD', 'DROPPED', 'REPLAY'].reduce(
      (sum, key) => sum + (counts[key] ?? 0),
      0,
    );
    const completed = counts.COMPLETED ?? 0;
    const topGenres = genreRows.sort((a, b) => b._count._all - a._count._all).slice(0, 5);
    const topPlatforms = platformRows
      .sort((a, b) => (b._sum.durationMin ?? 0) - (a._sum.durationMin ?? 0))
      .slice(0, 5);
    const topPlayed = playedRows
      .sort((a, b) => (b._sum.durationMin ?? 0) - (a._sum.durationMin ?? 0))
      .slice(0, 5);
    const [genreNames, entryGames] = await Promise.all([
      topGenres.length
        ? db.genre.findMany({
            where: { id: { in: topGenres.map((row) => row.genreId) } },
            select: { id: true, name: true },
          })
        : [],
      topPlayed.length
        ? db.libraryEntry.findMany({
            where: { id: { in: topPlayed.map((row) => row.entryId) } },
            select: { id: true, game: { select: { name: true, rawgId: true } } },
          })
        : [],
    ]);
    const genreName = new Map(genreNames.map((genre) => [genre.id, genre.name]));
    const entryGame = new Map(entryGames.map((entry) => [entry.id, entry.game]));
    res.json({
      data: {
        counts,
        played,
        completed,
        dropped: counts.DROPPED ?? 0,
        backlog: (counts.WISHLIST ?? 0) + (counts.PLANNED ?? 0),
        completionPercentage: played ? Math.round((completed / played) * 100) : 0,
        totalMinutes: time._sum.durationMin ?? 0,
        averageRating: ratings._avg.ratingHalf === null ? null : ratings._avg.ratingHalf / 2,
        favoriteGenres: topGenres.map((row) => ({
          name: genreName.get(row.genreId) ?? `Genre ${row.genreId}`,
          count: row._count._all,
        })),
        topPlatforms: topPlatforms.map((row) => ({
          platform: row.platform ?? 'Unknown',
          minutes: row._sum.durationMin ?? 0,
        })),
        mostPlayedGames: topPlayed.map((row) => ({
          name: entryGame.get(row.entryId)?.name ?? 'Unknown game',
          rawgId: entryGame.get(row.entryId)?.rawgId ?? null,
          minutes: row._sum.durationMin ?? 0,
        })),
        reviewActivity: { reviews: reviewCount, likesReceived, commentsReceived },
      },
    });
  });
  router.get('/activity', async (req, res) => {
    const input = z
      .object({ from: z.string(), to: z.string(), timeZone: z.string().min(1).max(100) })
      .parse(req.query);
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
      db.libraryEntry.groupBy({
        by: ['ratingHalf'],
        where: { userId, ratingHalf: { not: null } },
        _count: { _all: true },
      }),
    ]);
    const byMonth = new Map<string, number>();
    for (const day of daily)
      byMonth.set(day.day.slice(0, 7), (byMonth.get(day.day.slice(0, 7)) ?? 0) + day.minutes);
    res.json({
      data: {
        from: input.from,
        to: input.to,
        timeZone: input.timeZone,
        daily,
        monthly: [...byMonth].map(([month, minutes]) => ({ month, minutes })),
        totalMinutes: daily.reduce((sum, day) => sum + day.minutes, 0),
        sessions: daily.reduce((sum, day) => sum + day.sessions, 0),
        longestStreak: longestStreak(daily.map((day) => day.day)),
        ratingDistribution: ratings.map((rating) => ({
          ratingHalf: rating.ratingHalf,
          count: rating._count._all,
        })),
      },
    });
  });
  router.get('/export.json', async (req, res) => {
    const userId = req.auth!.userId;
    const [profile, library, reviews] = await db.$transaction(
      [
        db.user.findUniqueOrThrow({
          where: { id: userId },
          select: {
            username: true,
            email: true,
            displayName: true,
            bio: true,
            isPrivate: true,
            createdAt: true,
          },
        }),
        db.libraryEntry.findMany({
          where: { userId },
          include: { game: { select: { rawgId: true, name: true } }, sessions: true },
        }),
        db.review.findMany({
          where: { userId },
          include: { game: { select: { rawgId: true, name: true } } },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    res
      .set('Cache-Control', 'no-store')
      .attachment('gamelog-export.json')
      .json({ exportedAt: new Date().toISOString(), profile, library, reviews });
  });
  router.get('/library.csv', async (req, res) => {
    const userId = req.auth!.userId;
    const entries = await db.libraryEntry.findMany({
      where: { userId },
      include: {
        game: { select: { name: true, rawgId: true } },
        sessions: { select: { durationMin: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    const rows = [
      ['Game', 'RAWG ID', 'Status', 'Rating / 5', 'Favorite', 'Playtime minutes'],
      ...entries.map((entry) => [
        entry.game.name,
        entry.game.rawgId,
        entry.status,
        entry.ratingHalf === null ? null : entry.ratingHalf / 2,
        entry.favorite,
        entry.sessions.reduce((sum, session) => sum + session.durationMin, 0),
      ]),
    ];
    res
      .set('Cache-Control', 'no-store')
      .type('text/csv')
      .attachment('gamelog-library.csv')
      .send(`\uFEFF${rows.map((row) => row.map(csvValue).join(',')).join('\r\n')}\r\n`);
  });
  return router;
}

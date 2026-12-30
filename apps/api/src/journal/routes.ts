import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../security';
import { dateBounds } from '../analytics/time';

function localDay(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function journalRoutes(db: PrismaClient) {
  const router = Router();
  router.use(requireAuth(db));

  router.get('/', async (req, res) => {
    const input = z
      .object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        timeZone: z.string().min(1).max(100).default('UTC'),
      })
      .parse(req.query);
    const { start, end } = dateBounds(input.from, input.to, input.timeZone);
    const sessions = await db.playSession.findMany({
      where: {
        entry: { userId: req.auth!.userId },
        playedAt: { gte: start, lt: end },
      },
      include: {
        entry: {
          select: {
            id: true,
            status: true,
            game: { select: { rawgId: true, name: true, coverUrl: true } },
          },
        },
      },
      orderBy: { playedAt: 'desc' },
      take: 500,
    });
    const days = new Map<string, { day: string; minutes: number; sessions: number }>();
    const months = new Map<string, { month: string; minutes: number; sessions: number }>();
    for (const session of sessions) {
      const day = localDay(session.playedAt, input.timeZone);
      const month = day.slice(0, 7);
      const currentDay = days.get(day) ?? { day, minutes: 0, sessions: 0 };
      currentDay.minutes += session.durationMin;
      currentDay.sessions += 1;
      days.set(day, currentDay);
      const currentMonth = months.get(month) ?? { month, minutes: 0, sessions: 0 };
      currentMonth.minutes += session.durationMin;
      currentMonth.sessions += 1;
      months.set(month, currentMonth);
    }
    res.json({
      data: {
        from: input.from,
        to: input.to,
        timeZone: input.timeZone,
        sessions: sessions.map((session) => ({
          id: session.id,
          playedAt: session.playedAt,
          durationMin: session.durationMin,
          platform: session.platform,
          notes: session.notes,
          progress: session.progress,
          milestone: session.milestone,
          entryId: session.entryId,
          game: session.entry.game,
        })),
        milestones: sessions
          .filter((session) => session.milestone)
          .map((session) => ({
            id: session.id,
            playedAt: session.playedAt,
            milestone: session.milestone,
            game: session.entry.game,
          })),
        days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)),
        months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
        totalMinutes: sessions.reduce((sum, session) => sum + session.durationMin, 0),
        sessionCount: sessions.length,
      },
    });
  });

  router.get('/calendar', async (req, res) => {
    const input = z
      .object({
        month: z.string().regex(/^\d{4}-\d{2}$/),
        timeZone: z.string().min(1).max(100).default('UTC'),
      })
      .parse(req.query);
    const [year, month] = input.month.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const { start, end } = dateBounds(
      `${input.month}-01`,
      `${input.month}-${String(lastDay).padStart(2, '0')}`,
      input.timeZone,
    );
    const sessions = await db.playSession.findMany({
      where: {
        entry: { userId: req.auth!.userId },
        playedAt: { gte: start, lt: end },
      },
      include: {
        entry: {
          select: { id: true, game: { select: { rawgId: true, name: true } } },
        },
      },
      orderBy: { playedAt: 'asc' },
      take: 1000,
    });
    const days = new Map<
      string,
      { day: string; minutes: number; sessions: number; games: string[] }
    >();
    for (const session of sessions) {
      const day = localDay(session.playedAt, input.timeZone);
      const cell = days.get(day) ?? { day, minutes: 0, sessions: 0, games: [] };
      cell.minutes += session.durationMin;
      cell.sessions += 1;
      if (!cell.games.includes(session.entry.game.name)) cell.games.push(session.entry.game.name);
      days.set(day, cell);
    }
    res.json({
      data: {
        month: input.month,
        timeZone: input.timeZone,
        firstWeekday: new Date(Date.UTC(year, month - 1, 1)).getUTCDay(),
        daysInMonth: lastDay,
        days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)),
        totalMinutes: sessions.reduce((sum, session) => sum + session.durationMin, 0),
      },
    });
  });

  return router;
}

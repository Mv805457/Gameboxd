import { Router } from 'express';
import { LibraryStatus, Prisma, Visibility, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { GameProvider } from '../games/provider';
import { AppError } from '../errors';
import { requireAuth } from '../security';
import { persistGame } from '../games/persist';

const status = z.nativeEnum(LibraryStatus);
const addSchema = z.object({ externalId: z.number().int().positive(), status });
const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'Invalid date.');
const updateSchema = z.object({
  version: z.number().int().positive(),
  status: status.optional(),
  ratingHalf: z.number().int().min(1).max(10).nullable().optional(),
  favorite: z.boolean().optional(),
  notes: z.string().max(5000).nullable().optional(),
  platform: z.string().max(100).nullable().optional(),
  visibility: z.nativeEnum(Visibility).optional(),
  startedAt: dateString.nullable().optional(),
  completedAt: dateString.nullable().optional(),
  replayCount: z.number().int().min(0).max(10_000).optional(),
});
const sessionSchema = z.object({
  playedAt: z
    .string()
    .datetime({ offset: true })
    .refine((date) => new Date(date).getTime() <= Date.now(), 'Session cannot be in the future.'),
  durationMin: z.number().int().min(1).max(1440),
  notes: z.string().max(5000).optional(),
  platform: z.string().max(100).optional(),
  progress: z.number().int().min(0).max(100).optional(),
  milestone: z.string().trim().min(1).max(200).optional(),
});

export function libraryRoutes(db: PrismaClient, provider: GameProvider) {
  const router = Router();
  router.use(requireAuth(db));
  router.get('/', async (req, res) => {
    const query = z
      .object({
        status: status.optional(),
        search: z.string().trim().max(100).optional(),
        externalId: z.coerce.number().int().positive().optional(),
        page: z.coerce.number().int().min(1).max(10000).default(1),
        sort: z.enum(['updated', 'rating', 'name', 'status']).default('updated'),
      })
      .parse(req.query);
    const where: Prisma.LibraryEntryWhereInput = {
      userId: req.auth!.userId,
      status: query.status,
      game: {
        rawgId: query.externalId,
        name: query.search ? { contains: query.search, mode: 'insensitive' } : undefined,
      },
    };
    const orderBy: Prisma.LibraryEntryOrderByWithRelationInput[] =
      query.sort === 'rating'
        ? [{ ratingHalf: { sort: 'desc', nulls: 'last' } }, { updatedAt: 'desc' }, { id: 'desc' }]
        : query.sort === 'name'
          ? [{ game: { name: 'asc' } }, { id: 'asc' }]
          : query.sort === 'status'
            ? [{ status: 'asc' }, { updatedAt: 'desc' }]
            : [{ updatedAt: 'desc' }, { id: 'desc' }];
    const [entries, total] = await db.$transaction([
      db.libraryEntry.findMany({
        where,
        include: { game: true },
        orderBy,
        skip: (query.page - 1) * 50,
        take: 50,
      }),
      db.libraryEntry.count({ where }),
    ]);
    const totals = await db.playSession.groupBy({
      by: ['entryId'],
      where: { entryId: { in: entries.map((entry) => entry.id) } },
      _sum: { durationMin: true },
    });
    const minutes = new Map(totals.map((total) => [total.entryId, total._sum.durationMin ?? 0]));
    res.json({
      data: {
        items: entries.map((entry) => ({ ...entry, totalMinutes: minutes.get(entry.id) ?? 0 })),
        total,
        page: query.page,
        hasNext: query.page * 50 < total,
      },
    });
  });
  router.post('/', async (req, res) => {
    const input = addSchema.parse(req.body);
    const game = await provider.detail(input.externalId);
    // A game is a shared catalogue record. Commit its upsert before competing
    // library inserts so the catalogue row lock is not held across both writes.
    const saved = await persistGame(db, game);
    const entry = await db.$transaction(async (tx) => {
      const created = await tx.libraryEntry.create({
        data: { userId: req.auth!.userId, gameId: saved.id, status: input.status },
        include: { game: true },
      });
      if (input.status === 'PLAYING' || input.status === 'COMPLETED')
        await tx.activityEvent.create({
          data: {
            userId: req.auth!.userId,
            entryId: created.id,
            kind: input.status === 'PLAYING' ? 'GAME_STARTED' : 'GAME_COMPLETED',
            visibility: created.visibility,
            data: {},
          },
        });
      return created;
    });
    res.status(201).json({ data: entry });
  });
  router.patch('/bulk', async (req, res) => {
    const input = z
      .object({ ids: z.array(z.string().min(1).max(100)).min(1).max(100), status })
      .parse(req.body);
    const updated = await db.$transaction(async (tx) => {
      const entries = await tx.libraryEntry.findMany({
        where: { id: { in: input.ids }, userId: req.auth!.userId },
        select: { id: true, status: true, visibility: true },
      });
      if (!entries.length) throw new AppError(404, 'NOT_FOUND', 'No matching library entries.');
      const result = await tx.libraryEntry.updateMany({
        where: { id: { in: entries.map((entry) => entry.id) }, userId: req.auth!.userId },
        data: { status: input.status, version: { increment: 1 } },
      });
      const changed = entries.filter((entry) => entry.status !== input.status);
      if (changed.length && (input.status === 'PLAYING' || input.status === 'COMPLETED')) {
        await tx.activityEvent.createMany({
          data: changed.map((entry) => ({
            userId: req.auth!.userId,
            entryId: entry.id,
            kind: input.status === 'PLAYING' ? 'GAME_STARTED' : 'GAME_COMPLETED',
            visibility: entry.visibility,
            data: {},
          })),
        });
      }
      return result.count;
    });
    res.json({ data: { updated } });
  });
  router.patch('/:id', async (req, res) => {
    const { version, startedAt, completedAt, ...rest } = updateSchema.parse(req.body);
    const data = {
      ...rest,
      ...(startedAt !== undefined
        ? { startedAt: startedAt ? new Date(`${startedAt}T00:00:00Z`) : null }
        : {}),
      ...(completedAt !== undefined
        ? { completedAt: completedAt ? new Date(`${completedAt}T00:00:00Z`) : null }
        : {}),
    };
    const entry = await db.$transaction(async (tx) => {
      const previous = await tx.libraryEntry.findFirst({
        where: { id: req.params.id, userId: req.auth!.userId, version },
        select: { status: true, favorite: true, ratingHalf: true, visibility: true },
      });
      if (!previous)
        throw new AppError(
          409,
          'STALE_OR_MISSING',
          'This entry changed or no longer exists. Refresh and try again.',
        );
      const result = await tx.libraryEntry.updateMany({
        where: { id: req.params.id, userId: req.auth!.userId, version },
        data: { ...data, version: { increment: 1 } },
      });
      if (!result.count)
        throw new AppError(
          409,
          'STALE_OR_MISSING',
          'This entry changed or no longer exists. Refresh and try again.',
        );
      const updated = await tx.libraryEntry.findUniqueOrThrow({
        where: { id: req.params.id },
        include: { game: true },
      });
      if (
        data.status &&
        data.status !== previous.status &&
        (data.status === 'PLAYING' || data.status === 'COMPLETED')
      )
        await tx.activityEvent.create({
          data: {
            userId: req.auth!.userId,
            entryId: updated.id,
            kind: data.status === 'PLAYING' ? 'GAME_STARTED' : 'GAME_COMPLETED',
            visibility: updated.visibility,
            data: {},
          },
        });
      if (data.favorite === true && !previous.favorite)
        await tx.activityEvent.create({
          data: {
            userId: req.auth!.userId,
            entryId: updated.id,
            kind: 'FAVORITE_ADDED',
            visibility: updated.visibility,
            data: {},
          },
        });
      if (
        data.ratingHalf !== undefined &&
        data.ratingHalf !== null &&
        data.ratingHalf !== previous.ratingHalf
      )
        await tx.activityEvent.create({
          data: {
            userId: req.auth!.userId,
            entryId: updated.id,
            kind: 'RATING_SUBMITTED',
            visibility: updated.visibility,
            data: { ratingHalf: data.ratingHalf },
          },
        });
      return updated;
    });
    res.json({ data: entry });
  });
  router.delete('/:id', async (req, res) => {
    const result = await db.libraryEntry.deleteMany({
      where: { id: req.params.id, userId: req.auth!.userId },
    });
    if (!result.count) throw new AppError(404, 'NOT_FOUND', 'Library entry not found.');
    res.status(204).end();
  });
  router.get('/:id/sessions', async (req, res) => {
    const entry = await db.libraryEntry.findFirst({
      where: { id: req.params.id, userId: req.auth!.userId },
      select: { id: true },
    });
    if (!entry) throw new AppError(404, 'NOT_FOUND', 'Library entry not found.');
    res.json({
      data: await db.playSession.findMany({
        where: { entryId: entry.id },
        orderBy: { playedAt: 'desc' },
        take: 100,
      }),
    });
  });
  router.post('/:id/sessions', async (req, res) => {
    const input = sessionSchema.parse(req.body);
    const entry = await db.libraryEntry.findFirst({
      where: { id: req.params.id, userId: req.auth!.userId },
      select: { id: true, visibility: true },
    });
    if (!entry) throw new AppError(404, 'NOT_FOUND', 'Library entry not found.');
    const session = await db.$transaction(async (tx) => {
      const created = await tx.playSession.create({
        data: { ...input, playedAt: new Date(input.playedAt), entryId: entry.id },
      });
      if (input.milestone || input.progress === 100)
        await tx.activityEvent.create({
          data: {
            userId: req.auth!.userId,
            entryId: entry.id,
            kind: 'GAMEPLAY_MILESTONE',
            visibility: entry.visibility,
            data: {
              sessionId: created.id,
              milestone: input.milestone ?? null,
              progress: input.progress ?? null,
            },
          },
        });
      return created;
    });
    res.status(201).json({ data: session });
  });
  router.patch('/sessions/:sessionId', async (req, res) => {
    const input = sessionSchema
      .partial()
      .refine((value) => Object.keys(value).length > 0, 'Provide at least one change.')
      .parse(req.body);
    const { playedAt, ...rest } = input;
    const result = await db.playSession.updateMany({
      where: { id: req.params.sessionId, entry: { userId: req.auth!.userId } },
      data: { ...rest, ...(playedAt ? { playedAt: new Date(playedAt) } : {}) },
    });
    if (!result.count) throw new AppError(404, 'NOT_FOUND', 'Session not found.');
    res.json({
      data: await db.playSession.findUniqueOrThrow({ where: { id: req.params.sessionId } }),
    });
  });
  router.delete('/sessions/:sessionId', async (req, res) => {
    const result = await db.playSession.deleteMany({
      where: { id: req.params.sessionId, entry: { userId: req.auth!.userId } },
    });
    if (!result.count) throw new AppError(404, 'NOT_FOUND', 'Session not found.');
    res.status(204).end();
  });
  return router;
}

import { Router } from 'express';
import { Visibility, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../errors';
import type { GameProvider } from '../games/provider';
import { persistGame } from '../games/persist';
import { optionalAuth, requireAuth } from '../security';

const idParam = z.string().min(1).max(100);
const createSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(1000).nullable().optional(),
  visibility: z.nativeEnum(Visibility).default('PRIVATE'),
});
const updateSchema = createSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one change.');
const addGameSchema = z.object({ externalId: z.number().int().positive() });

const collectionInclude = {
  user: { select: { id: true, username: true, displayName: true } },
  _count: { select: { games: true } },
  games: {
    include: {
      game: { select: { id: true, rawgId: true, name: true, coverUrl: true, releasedAt: true } },
    },
    orderBy: { addedAt: 'desc' as const },
    take: 4,
  },
};

export function collectionRoutes(db: PrismaClient, provider: GameProvider) {
  const router = Router();

  router.get('/', requireAuth(db), async (req, res) => {
    const collections = await db.collection.findMany({
      where: { userId: req.auth!.userId },
      include: collectionInclude,
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    res.json({ data: collections });
  });

  router.post('/', requireAuth(db), async (req, res) => {
    const input = createSchema.parse(req.body);
    const created = await db.$transaction(async (tx) => {
      const collection = await tx.collection.create({
        data: {
          userId: req.auth!.userId,
          name: input.name,
          description: input.description ?? null,
          visibility: input.visibility,
        },
        include: collectionInclude,
      });
      await tx.activityEvent.create({
        data: {
          userId: req.auth!.userId,
          kind: 'COLLECTION_CREATED',
          visibility: input.visibility,
          data: { collectionId: collection.id },
        },
      });
      return collection;
    });
    res.status(201).json({ data: created });
  });

  router.get('/:id', optionalAuth(db), async (req, res) => {
    const id = idParam.parse(req.params.id);
    const viewer = req.auth?.userId;
    const collection = await db.collection.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            isPrivate: true,
            suspendedAt: true,
          },
        },
        games: {
          include: {
            game: {
              select: { id: true, rawgId: true, name: true, coverUrl: true, releasedAt: true },
            },
          },
          orderBy: { addedAt: 'desc' },
        },
      },
    });
    if (!collection || collection.user.suspendedAt)
      throw new AppError(404, 'NOT_FOUND', 'Collection not found.');

    const isOwner = viewer === collection.userId;
    if (!isOwner) {
      if (viewer) {
        const blocked = await db.block.findFirst({
          where: {
            OR: [
              { blockerId: viewer, blockedId: collection.userId },
              { blockerId: collection.userId, blockedId: viewer },
            ],
          },
          select: { blockerId: true },
        });
        if (blocked) throw new AppError(404, 'NOT_FOUND', 'Collection not found.');
      }
      if (collection.visibility === 'PRIVATE')
        throw new AppError(404, 'NOT_FOUND', 'Collection not found.');
      if (collection.visibility === 'FOLLOWERS' || collection.user.isPrivate) {
        if (!viewer) throw new AppError(404, 'NOT_FOUND', 'Collection not found.');
        const follow = await db.follow.findUnique({
          where: { followerId_followedId: { followerId: viewer, followedId: collection.userId } },
          select: { status: true },
        });
        if (follow?.status !== 'ACCEPTED')
          throw new AppError(404, 'NOT_FOUND', 'Collection not found.');
      }
    }

    res.json({
      data: {
        id: collection.id,
        name: collection.name,
        description: collection.description,
        visibility: collection.visibility,
        createdAt: collection.createdAt,
        updatedAt: collection.updatedAt,
        user: {
          id: collection.user.id,
          username: collection.user.username,
          displayName: collection.user.displayName,
        },
        games: collection.games.map((item) => ({ addedAt: item.addedAt, ...item.game })),
        isOwner,
      },
    });
  });

  router.patch('/:id', requireAuth(db), async (req, res) => {
    const id = idParam.parse(req.params.id);
    const input = updateSchema.parse(req.body);
    const updated = await db.collection.updateMany({
      where: { id, userId: req.auth!.userId },
      data: input,
    });
    if (!updated.count) throw new AppError(404, 'NOT_FOUND', 'Collection not found.');
    res.json({
      data: await db.collection.findUniqueOrThrow({ where: { id }, include: collectionInclude }),
    });
  });

  router.delete('/:id', requireAuth(db), async (req, res) => {
    const id = idParam.parse(req.params.id);
    const deleted = await db.collection.deleteMany({ where: { id, userId: req.auth!.userId } });
    if (!deleted.count) throw new AppError(404, 'NOT_FOUND', 'Collection not found.');
    res.status(204).end();
  });

  router.put('/:id/games', requireAuth(db), async (req, res) => {
    const id = idParam.parse(req.params.id);
    const { externalId } = addGameSchema.parse(req.body);
    const existing = await db.collection.findFirst({
      where: { id, userId: req.auth!.userId },
      select: { id: true },
    });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Collection not found.');
    const game = await persistGame(db, await provider.detail(externalId));
    await db.collectionGame.upsert({
      where: { collectionId_gameId: { collectionId: id, gameId: game.id } },
      create: { collectionId: id, gameId: game.id },
      update: {},
    });
    res.status(200).json({ data: { added: true, externalId: game.rawgId } });
  });

  router.delete('/:id/games/:externalId', requireAuth(db), async (req, res) => {
    const id = idParam.parse(req.params.id);
    const externalId = z.coerce.number().int().positive().parse(req.params.externalId);
    const existing = await db.collection.findFirst({
      where: { id, userId: req.auth!.userId },
      select: { id: true },
    });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Collection not found.');
    const game = await db.game.findUnique({ where: { rawgId: externalId }, select: { id: true } });
    if (game) await db.collectionGame.deleteMany({ where: { collectionId: id, gameId: game.id } });
    res.status(204).end();
  });

  return router;
}

export function userCollectionRoutes(db: PrismaClient) {
  const router = Router();
  router.get('/:username/collections', optionalAuth(db), async (req, res) => {
    const username = z.string().min(3).max(30).parse(req.params.username).toLowerCase();
    const target = await db.user.findUnique({
      where: { username },
      select: { id: true, isPrivate: true, suspendedAt: true },
    });
    if (!target || target.suspendedAt) throw new AppError(404, 'NOT_FOUND', 'User not found.');
    const viewer = req.auth?.userId;
    const isOwner = viewer === target.id;
    let allowedVisibilities: Visibility[] = ['PUBLIC'];
    if (isOwner) {
      allowedVisibilities = ['PUBLIC', 'FOLLOWERS', 'PRIVATE'];
    } else {
      if (viewer) {
        const blocked = await db.block.findFirst({
          where: {
            OR: [
              { blockerId: viewer, blockedId: target.id },
              { blockerId: target.id, blockedId: viewer },
            ],
          },
          select: { blockerId: true },
        });
        if (blocked) throw new AppError(404, 'NOT_FOUND', 'User not found.');
      }
      const follow = viewer
        ? await db.follow.findUnique({
            where: { followerId_followedId: { followerId: viewer, followedId: target.id } },
            select: { status: true },
          })
        : null;
      const isFollower = follow?.status === 'ACCEPTED';
      if (target.isPrivate && !isFollower) {
        res.json({ data: [] });
        return;
      }
      if (isFollower) allowedVisibilities = ['PUBLIC', 'FOLLOWERS'];
    }
    const collections = await db.collection.findMany({
      where: { userId: target.id, visibility: { in: allowedVisibilities } },
      include: collectionInclude,
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    res.json({ data: collections });
  });
  return router;
}

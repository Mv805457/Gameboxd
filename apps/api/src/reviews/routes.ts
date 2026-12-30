import { Router } from 'express';
import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { GameProvider } from '../games/provider';
import { persistGame } from '../games/persist';
import { optionalAuth, requireAuth } from '../security';
import { AppError } from '../errors';
import { visibleUser } from '../privacy';
import { realtimeEvents } from '../realtime/events';

const reviewInput = z.object({
  externalId: z.number().int().positive(),
  ratingHalf: z.number().int().min(1).max(10),
  body: z.string().trim().min(1).max(10000),
  spoiler: z.boolean().default(false),
});

async function mentionRecipients(tx: Prisma.TransactionClient, body: string, actorId: string) {
  const usernames = [
    ...new Set([...body.matchAll(/@([a-zA-Z0-9_]{3,30})/g)].map((match) => match[1].toLowerCase())),
  ];
  if (!usernames.length) return [];
  const users = await tx.user.findMany({
    where: {
      username: { in: usernames },
      suspendedAt: null,
      id: { not: actorId },
      blocks: { none: { blockedId: actorId } },
      blockedBy: { none: { blockerId: actorId } },
    },
    select: { id: true },
  });
  return users.map((user) => user.id);
}

export function reviewRoutes(db: PrismaClient, provider: GameProvider) {
  const router = Router();
  router.get('/', optionalAuth(db), async (req, res) => {
    const query = z
      .object({
        externalId: z.coerce.number().int().positive(),
        page: z.coerce.number().int().min(1).max(500).default(1),
        sort: z.enum(['recent', 'liked', 'highest', 'lowest']).default('recent'),
        minRating: z.coerce.number().int().min(1).max(10).optional(),
        maxRating: z.coerce.number().int().min(1).max(10).optional(),
        spoilers: z.enum(['include', 'exclude', 'only']).default('include'),
        friends: z.enum(['true']).optional(),
      })
      .parse(req.query);
    const viewer = req.auth?.userId;
    const where: Prisma.ReviewWhereInput = {
      game: { rawgId: query.externalId },
      user: visibleUser(viewer),
    };
    if (query.minRating !== undefined || query.maxRating !== undefined) {
      where.ratingHalf = {
        ...(query.minRating !== undefined ? { gte: query.minRating } : {}),
        ...(query.maxRating !== undefined ? { lte: query.maxRating } : {}),
      };
    }
    if (query.spoilers === 'exclude') where.spoiler = false;
    if (query.spoilers === 'only') where.spoiler = true;
    if (query.friends === 'true') {
      if (!viewer) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in to filter by friends.');
      const follows = await db.follow.findMany({
        where: { followerId: viewer, status: 'ACCEPTED' },
        select: { followedId: true },
      });
      where.user = {
        ...visibleUser(viewer),
        id: { in: follows.map((follow) => follow.followedId) },
      };
    }
    const orderBy: Prisma.ReviewOrderByWithRelationInput[] =
      query.sort === 'liked'
        ? [{ likes: { _count: 'desc' } }, { createdAt: 'desc' }, { id: 'desc' }]
        : query.sort === 'highest'
          ? [{ ratingHalf: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }]
          : query.sort === 'lowest'
            ? [{ ratingHalf: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }]
            : [{ createdAt: 'desc' }, { id: 'desc' }];
    const { reviews, aggregate, distribution } = await db.$transaction(
      async (tx) => {
        const reviews = await tx.review.findMany({
          where,
          include: {
            user: { select: { id: true, username: true, displayName: true } },
            _count: {
              select: {
                likes: { where: { user: visibleUser(viewer) } },
                comments: { where: { user: visibleUser(viewer) } },
              },
            },
            likes: { where: { userId: viewer ?? '' }, select: { userId: true }, take: 1 },
          },
          orderBy,
          skip: (query.page - 1) * 20,
          take: 20,
        });
        const aggregate = await tx.review.aggregate({
          where,
          _avg: { ratingHalf: true },
          _count: { _all: true },
        });
        const distribution = await tx.review.groupBy({
          by: ['ratingHalf'],
          where,
          orderBy: { ratingHalf: 'asc' },
          _count: { _all: true },
        });
        return { reviews, aggregate, distribution };
      },
      { isolationLevel: 'RepeatableRead' },
    );
    res.json({
      data: {
        items: reviews.map(({ likes, ...review }) => ({ ...review, likedByMe: likes.length > 0 })),
        average: aggregate._avg.ratingHalf === null ? null : aggregate._avg.ratingHalf / 2,
        count: aggregate._count._all,
        distribution: Object.fromEntries(
          distribution.map((item) => [item.ratingHalf, item._count._all]),
        ),
        page: query.page,
        sort: query.sort,
        hasNext: query.page * 20 < aggregate._count._all,
      },
    });
  });
  router.put('/', requireAuth(db), async (req, res) => {
    const input = reviewInput.parse(req.body);
    const game = await persistGame(db, await provider.detail(input.externalId));
    const { ratingHalf, body, spoiler } = input;
    const { saved, mentioned } = await db.$transaction(async (tx) => {
      const where = { userId_gameId: { userId: req.auth!.userId, gameId: game.id } };
      const saved = await tx.review.upsert({
        where,
        create: { userId: req.auth!.userId, gameId: game.id, ratingHalf, body, spoiler },
        update: { ratingHalf, body, spoiler },
      });
      await tx.activityEvent.createMany({
        data: [
          {
            userId: req.auth!.userId,
            reviewId: saved.id,
            kind: 'REVIEW_PUBLISHED',
            visibility: 'PUBLIC',
            data: {},
          },
        ],
        skipDuplicates: true,
      });
      const mentioned = await mentionRecipients(tx, body, req.auth!.userId);
      if (mentioned.length) {
        await tx.notification.createMany({
          data: mentioned.map((userId) => ({
            userId,
            actorId: req.auth!.userId,
            kind: 'MENTION',
            data: { reviewId: saved.id },
            dedupeKey: `mention:review:${saved.id}:${userId}`,
          })),
          skipDuplicates: true,
        });
      }
      return { saved, mentioned };
    });
    for (const userId of mentioned) realtimeEvents.emit('notification', userId);
    res.json({ data: saved });
  });
  router.delete('/:id', requireAuth(db), async (req, res) => {
    const id = z.string().min(1).parse(req.params.id);
    const review = await db.review.findUnique({ where: { id }, select: { userId: true } });
    if (!review) throw new AppError(404, 'NOT_FOUND', 'Review not found.');
    if (review.userId !== req.auth!.userId)
      throw new AppError(403, 'FORBIDDEN', 'You cannot delete this review.');
    await db.review.delete({ where: { id } });
    res.status(204).end();
  });
  router.put('/:id/like', requireAuth(db), async (req, res) => {
    const id = z.string().min(1).parse(req.params.id);
    const review = await db.review.findFirst({
      where: { id, user: visibleUser(req.auth!.userId) },
      select: { id: true, userId: true },
    });
    if (!review) throw new AppError(404, 'NOT_FOUND', 'Review not found.');
    const notify = await db.$transaction(async (tx) => {
      const created = await tx.reviewLike.createMany({
        data: [{ userId: req.auth!.userId, reviewId: review.id }],
        skipDuplicates: true,
      });
      if (created.count && review.userId !== req.auth!.userId)
        return (
          (
            await tx.notification.createMany({
              data: [
                {
                  userId: review.userId,
                  actorId: req.auth!.userId,
                  kind: 'REVIEW_LIKE',
                  data: { reviewId: review.id },
                  dedupeKey: `review-like:${review.id}:${req.auth!.userId}`,
                },
              ],
              skipDuplicates: true,
            })
          ).count > 0
        );
      return false;
    });
    if (notify) realtimeEvents.emit('notification', review.userId);
    res.json({
      data: { liked: true, count: await db.reviewLike.count({ where: { reviewId: review.id } }) },
    });
  });
  router.delete('/:id/like', requireAuth(db), async (req, res) => {
    const id = z.string().min(1).parse(req.params.id);
    await db.reviewLike.deleteMany({ where: { userId: req.auth!.userId, reviewId: id } });
    res.status(204).end();
  });
  router.get('/:id/comments', optionalAuth(db), async (req, res) => {
    const id = z.string().min(1).parse(req.params.id);
    const review = await db.review.findFirst({
      where: { id, user: visibleUser(req.auth?.userId) },
      select: { id: true },
    });
    if (!review) throw new AppError(404, 'NOT_FOUND', 'Review not found.');
    const comments = await db.comment.findMany({
      where: { reviewId: id, user: visibleUser(req.auth?.userId) },
      include: { user: { select: { id: true, username: true, displayName: true } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 100,
    });
    res.json({ data: comments });
  });
  router.post('/:id/comments', requireAuth(db), async (req, res) => {
    const id = z.string().min(1).parse(req.params.id);
    const input = z
      .object({ body: z.string().trim().min(1).max(2000), parentId: z.string().min(1).optional() })
      .parse(req.body);
    const review = await db.review.findFirst({
      where: { id, user: visibleUser(req.auth!.userId) },
      select: { id: true, userId: true },
    });
    if (!review) throw new AppError(404, 'NOT_FOUND', 'Review not found.');
    const parent = input.parentId
      ? await db.comment.findFirst({
          where: { id: input.parentId, reviewId: id, user: visibleUser(req.auth!.userId) },
          select: { id: true, userId: true },
        })
      : null;
    if (input.parentId && !parent)
      throw new AppError(400, 'INVALID_REPLY', 'The comment being replied to is unavailable.');
    const result = await db.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: { reviewId: id, userId: req.auth!.userId, body: input.body, parentId: parent?.id },
        include: { user: { select: { id: true, username: true, displayName: true } } },
      });
      const recipient = parent?.userId ?? review.userId;
      if (recipient !== req.auth!.userId)
        await tx.notification.create({
          data: {
            userId: recipient,
            actorId: req.auth!.userId,
            kind: parent ? 'REPLY' : 'COMMENT',
            data: { reviewId: id, commentId: created.id },
            dedupeKey: `comment:${created.id}:${recipient}`,
          },
        });
      const mentioned = (await mentionRecipients(tx, input.body, req.auth!.userId)).filter(
        (userId) => userId !== recipient,
      );
      if (mentioned.length) {
        await tx.notification.createMany({
          data: mentioned.map((userId) => ({
            userId,
            actorId: req.auth!.userId,
            kind: 'MENTION',
            data: { reviewId: id, commentId: created.id },
            dedupeKey: `mention:comment:${created.id}:${userId}`,
          })),
          skipDuplicates: true,
        });
      }
      return { comment: created, recipient, notified: recipient !== req.auth!.userId, mentioned };
    });
    if (result.notified) realtimeEvents.emit('notification', result.recipient);
    for (const userId of result.mentioned) realtimeEvents.emit('notification', userId);
    res.status(201).json({ data: result.comment });
  });
  return router;
}

export function commentRoutes(db: PrismaClient) {
  const router = Router();
  router.use(requireAuth(db));
  router.patch('/:id', async (req, res) => {
    const id = z.string().min(1).parse(req.params.id);
    const { body } = z.object({ body: z.string().trim().min(1).max(2000) }).parse(req.body);
    const updated = await db.comment.updateMany({
      where: { id, userId: req.auth!.userId },
      data: { body },
    });
    if (!updated.count) throw new AppError(404, 'NOT_FOUND', 'Comment not found.');
    res.json({ data: await db.comment.findUniqueOrThrow({ where: { id } }) });
  });
  router.delete('/:id', async (req, res) => {
    const id = z.string().min(1).parse(req.params.id);
    const removed = await db.comment.deleteMany({ where: { id, userId: req.auth!.userId } });
    if (!removed.count) throw new AppError(404, 'NOT_FOUND', 'Comment not found.');
    res.status(204).end();
  });
  return router;
}

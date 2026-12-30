import { Router } from 'express';
import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../security';
import { AppError } from '../errors';

function visibleNotificationWhere(
  userId: string,
  blockedIds: string[],
): Prisma.NotificationWhereInput {
  return {
    userId,
    OR: [
      { actorId: null },
      {
        actor: {
          is: {
            suspendedAt: null,
            ...(blockedIds.length ? { id: { notIn: blockedIds } } : {}),
          },
        },
      },
    ],
  };
}

export function notificationRoutes(db: PrismaClient) {
  const router = Router();
  router.use(requireAuth(db));
  router.get('/', async (req, res) => {
    const { cursor } = z.object({ cursor: z.string().min(1).max(100).optional() }).parse(req.query);
    const userId = req.auth!.userId;
    const blocks = await db.block.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    });
    const blockedIds = blocks.map((block) =>
      block.blockerId === userId ? block.blockedId : block.blockerId,
    );
    const where = visibleNotificationWhere(userId, blockedIds);
    if (
      cursor &&
      !(await db.notification.findFirst({ where: { id: cursor, ...where }, select: { id: true } }))
    )
      throw new AppError(400, 'INVALID_CURSOR', 'That notification cursor is invalid.');
    const [rows, unreadCount] = await Promise.all([
      db.notification.findMany({
        where,
        include: { actor: { select: { id: true, username: true, displayName: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        take: 21,
      }),
      db.notification.count({ where: { ...where, readAt: null } }),
    ]);
    const items = rows.slice(0, 20);
    res.json({
      data: {
        items,
        unreadCount,
        nextCursor: rows.length > 20 ? items[items.length - 1]?.id : null,
      },
    });
  });
  router.post('/read-all', async (req, res) => {
    const userId = req.auth!.userId;
    const blocks = await db.block.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    });
    const blockedIds = blocks.map((block) =>
      block.blockerId === userId ? block.blockedId : block.blockerId,
    );
    await db.notification.updateMany({
      where: { ...visibleNotificationWhere(userId, blockedIds), readAt: null },
      data: { readAt: new Date() },
    });
    res.status(204).end();
  });
  router.patch('/:id/read', async (req, res) => {
    const id = z.string().min(1).max(100).parse(req.params.id);
    const userId = req.auth!.userId;
    const blocks = await db.block.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    });
    const blockedIds = blocks.map((block) =>
      block.blockerId === userId ? block.blockedId : block.blockerId,
    );
    const updated = await db.notification.updateMany({
      where: { id, ...visibleNotificationWhere(userId, blockedIds) },
      data: { readAt: new Date() },
    });
    if (!updated.count) throw new AppError(404, 'NOT_FOUND', 'Notification not found.');
    res.status(204).end();
  });
  router.get('/preferences', async (req, res) => {
    const user = await db.user.findUniqueOrThrow({
      where: { id: req.auth!.userId },
      select: {
        notifyFollow: true,
        notifyFollowRequest: true,
        notifyReviewLike: true,
        notifyComment: true,
        notifyReply: true,
        notifyMention: true,
        notifyReleaseAlert: true,
      },
    });
    res.json({
      data: {
        follow: user.notifyFollow,
        followRequest: user.notifyFollowRequest,
        reviewLike: user.notifyReviewLike,
        comment: user.notifyComment,
        reply: user.notifyReply,
        mention: user.notifyMention,
        releaseAlert: user.notifyReleaseAlert,
      },
    });
  });
  router.patch('/preferences', async (req, res) => {
    const input = z
      .object({
        follow: z.boolean().optional(),
        followRequest: z.boolean().optional(),
        reviewLike: z.boolean().optional(),
        comment: z.boolean().optional(),
        reply: z.boolean().optional(),
        mention: z.boolean().optional(),
        releaseAlert: z.boolean().optional(),
      })
      .refine((value) => Object.keys(value).length > 0, 'Provide at least one preference.')
      .parse(req.body);
    const user = await db.user.update({
      where: { id: req.auth!.userId },
      data: {
        ...(input.follow !== undefined ? { notifyFollow: input.follow } : {}),
        ...(input.followRequest !== undefined ? { notifyFollowRequest: input.followRequest } : {}),
        ...(input.reviewLike !== undefined ? { notifyReviewLike: input.reviewLike } : {}),
        ...(input.comment !== undefined ? { notifyComment: input.comment } : {}),
        ...(input.reply !== undefined ? { notifyReply: input.reply } : {}),
        ...(input.mention !== undefined ? { notifyMention: input.mention } : {}),
        ...(input.releaseAlert !== undefined ? { notifyReleaseAlert: input.releaseAlert } : {}),
      },
      select: {
        notifyFollow: true,
        notifyFollowRequest: true,
        notifyReviewLike: true,
        notifyComment: true,
        notifyReply: true,
        notifyMention: true,
        notifyReleaseAlert: true,
      },
    });
    res.json({
      data: {
        follow: user.notifyFollow,
        followRequest: user.notifyFollowRequest,
        reviewLike: user.notifyReviewLike,
        comment: user.notifyComment,
        reply: user.notifyReply,
        mention: user.notifyMention,
        releaseAlert: user.notifyReleaseAlert,
      },
    });
  });
  return router;
}

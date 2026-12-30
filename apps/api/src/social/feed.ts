import { Router } from 'express';
import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../security';
import { AppError } from '../errors';

export function feedRoutes(db: PrismaClient) {
  const router = Router();
  router.use(requireAuth(db));
  router.get('/', async (req, res) => {
    const { cursor } = z.object({ cursor: z.string().min(1).max(100).optional() }).parse(req.query);
    const userId = req.auth!.userId;
    const where: Prisma.ActivityEventWhereInput = {
      OR: [
        { userId },
        {
          user: {
            suspendedAt: null,
            followers: { some: { followerId: userId, status: 'ACCEPTED' } },
            blocks: { none: { blockedId: userId } },
            blockedBy: { none: { blockerId: userId } },
            mutedBy: { none: { muterId: userId } },
          },
          OR: [
            { entry: { is: { visibility: { in: ['PUBLIC', 'FOLLOWERS'] } } } },
            { review: { isNot: null } },
          ],
        },
      ],
    };
    if (
      cursor &&
      !(await db.activityEvent.findFirst({
        where: { AND: [where, { id: cursor }] },
        select: { id: true },
      }))
    )
      throw new AppError(400, 'INVALID_CURSOR', 'That activity cursor is invalid.');
    const rows = await db.activityEvent.findMany({
      where,
      include: {
        user: { select: { id: true, username: true, displayName: true } },
        entry: { include: { game: { select: { rawgId: true, name: true } } } },
        review: { include: { game: { select: { rawgId: true, name: true } } } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: 21,
    });
    const items = rows.slice(0, 20).map((event) => ({
      id: event.id,
      kind: event.kind,
      createdAt: event.createdAt,
      user: event.user,
      game: event.entry?.game ?? event.review?.game ?? null,
    }));
    res.json({
      data: { items, nextCursor: rows.length > 20 ? items[items.length - 1]?.id : null },
    });
  });
  return router;
}

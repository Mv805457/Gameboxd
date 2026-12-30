import { Router } from 'express';
import { Prisma, type PrismaClient } from '@prisma/client';
import multer from 'multer';
import { z } from 'zod';
import { AppError } from '../errors';
import { optionalAuth, requireAuth } from '../security';
import { realtimeEvents } from '../realtime/events';
import { createNotification } from '../notifications/create';
import { createUploadStorage, type UploadStorage } from '../storage';

const userCard = {
  id: true,
  username: true,
  displayName: true,
  avatarUrl: true,
  isPrivate: true,
} as const;
const idParam = z.string().min(1).max(100);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype))
      callback(new AppError(400, 'INVALID_IMAGE', 'Upload a JPEG, PNG, WebP or GIF image.'));
    else callback(null, true);
  },
});

export function userRoutes(db: PrismaClient, options: { storage?: UploadStorage } = {}) {
  const router = Router();
  const storage = options.storage ?? createUploadStorage();
  router.get('/', optionalAuth(db), async (req, res) => {
    const { search } = z.object({ search: z.string().trim().min(2).max(30) }).parse(req.query);
    const viewer = req.auth?.userId;
    const where: Prisma.UserWhereInput = {
      suspendedAt: null,
      OR: [
        { username: { contains: search.toLowerCase() } },
        { displayName: { contains: search, mode: 'insensitive' } },
      ],
      ...(viewer
        ? { blocks: { none: { blockedId: viewer } }, blockedBy: { none: { blockerId: viewer } } }
        : {}),
    };
    res.json({
      data: await db.user.findMany({
        where,
        select: userCard,
        orderBy: { username: 'asc' },
        take: 20,
      }),
    });
  });
  router.patch('/me', requireAuth(db), async (req, res) => {
    const input = z
      .object({
        displayName: z.string().trim().max(60).nullable().optional(),
        bio: z.string().trim().max(500).nullable().optional(),
        isPrivate: z.boolean().optional(),
        favoriteGenres: z
          .array(
            z
              .string()
              .trim()
              .regex(/^[a-z0-9-]{1,40}$/),
          )
          .max(10)
          .optional(),
        favoritePlatforms: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
      })
      .refine((value) => Object.keys(value).length > 0, 'Provide at least one change.')
      .parse(req.body);
    const user = await db.user.update({
      where: { id: req.auth!.userId },
      data: input,
      select: {
        ...userCard,
        bio: true,
        bannerUrl: true,
        favoriteGenres: true,
        favoritePlatforms: true,
      },
    });
    res.json({ data: user });
  });

  for (const field of ['avatar', 'banner'] as const) {
    router.post(`/me/${field}`, requireAuth(db), upload.single('image'), async (req, res) => {
      if (!req.file) throw new AppError(400, 'IMAGE_REQUIRED', 'Choose an image to upload.');
      const result = await storage.store({
        buffer: req.file.buffer,
        mimetype: req.file.mimetype,
        folder: field === 'avatar' ? 'avatars' : 'banners',
      });
      const user = await db.user.update({
        where: { id: req.auth!.userId },
        data: field === 'avatar' ? { avatarUrl: result.url } : { bannerUrl: result.url },
        select: {
          ...userCard,
          bio: true,
          bannerUrl: true,
          favoriteGenres: true,
          favoritePlatforms: true,
        },
      });
      res.json({ data: { user, url: result.url, provider: result.provider } });
    });
  }

  router.put('/:id/mute', requireAuth(db), async (req, res) => {
    const mutedId = idParam.parse(req.params.id);
    const muterId = req.auth!.userId;
    if (muterId === mutedId) throw new AppError(400, 'INVALID_MUTE', 'You cannot mute yourself.');
    const target = await db.user.findFirst({
      where: { id: mutedId, suspendedAt: null },
      select: { id: true },
    });
    if (!target) throw new AppError(404, 'NOT_FOUND', 'User not found.');
    await db.mute.upsert({
      where: { muterId_mutedId: { muterId, mutedId } },
      create: { muterId, mutedId },
      update: {},
    });
    res.status(204).end();
  });
  router.delete('/:id/mute', requireAuth(db), async (req, res) => {
    await db.mute.deleteMany({
      where: { muterId: req.auth!.userId, mutedId: idParam.parse(req.params.id) },
    });
    res.status(204).end();
  });
  router.get('/:username', optionalAuth(db), async (req, res) => {
    const username = z.string().min(3).max(30).parse(req.params.username).toLowerCase();
    const target = await db.user.findUnique({
      where: { username },
      select: {
        ...userCard,
        bannerUrl: true,
        favoriteGenres: true,
        favoritePlatforms: true,
        bio: true,
        createdAt: true,
        suspendedAt: true,
      },
    });
    if (!target || target.suspendedAt) throw new AppError(404, 'NOT_FOUND', 'User not found.');
    const viewer = req.auth?.userId;
    const blocked =
      viewer && viewer !== target.id
        ? await db.block.findFirst({
            where: {
              OR: [
                { blockerId: viewer, blockedId: target.id },
                { blockerId: target.id, blockedId: viewer },
              ],
            },
            select: { blockerId: true },
          })
        : null;
    if (blocked) throw new AppError(404, 'NOT_FOUND', 'User not found.');
    const follow =
      viewer && viewer !== target.id
        ? await db.follow.findUnique({
            where: { followerId_followedId: { followerId: viewer, followedId: target.id } },
          })
        : null;
    const canView = !target.isPrivate || viewer === target.id || follow?.status === 'ACCEPTED';
    const base = {
      id: target.id,
      username: target.username,
      displayName: target.displayName,
      avatarUrl: target.avatarUrl,
      bannerUrl: target.bannerUrl,
      favoriteGenres: target.favoriteGenres,
      favoritePlatforms: target.favoritePlatforms,
      isPrivate: target.isPrivate,
      canView,
      followStatus: follow?.status ?? null,
      isMuted: Boolean(
        viewer &&
        (await db.mute.findUnique({
          where: { muterId_mutedId: { muterId: viewer, mutedId: target.id } },
          select: { mutedId: true },
        })),
      ),
    };
    if (!canView) {
      res.json({ data: base });
      return;
    }
    const [followers, following] = await Promise.all([
      db.follow.count({ where: { followedId: target.id, status: 'ACCEPTED' } }),
      db.follow.count({ where: { followerId: target.id, status: 'ACCEPTED' } }),
    ]);
    const isMutual = Boolean(
      viewer &&
      viewer !== target.id &&
      follow?.status === 'ACCEPTED' &&
      (await db.follow
        .findUnique({
          where: { followerId_followedId: { followerId: target.id, followedId: viewer } },
          select: { status: true },
        })
        .then((r) => r?.status === 'ACCEPTED')),
    );
    res.json({
      data: {
        ...base,
        bio: target.bio,
        createdAt: target.createdAt,
        followers,
        following,
        isMutual,
      },
    });
  });
  router.get('/:username/followers', optionalAuth(db), async (req, res) => {
    const username = z.string().min(3).max(30).parse(req.params.username).toLowerCase();
    const target = await db.user.findUnique({
      where: { username },
      select: { id: true, isPrivate: true, suspendedAt: true },
    });
    if (!target || target.suspendedAt) throw new AppError(404, 'NOT_FOUND', 'User not found.');
    const viewer = req.auth?.userId;
    if (viewer && viewer !== target.id) {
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
    const follow =
      viewer && viewer !== target.id
        ? await db.follow.findUnique({
            where: { followerId_followedId: { followerId: viewer, followedId: target.id } },
          })
        : null;
    if (target.isPrivate && viewer !== target.id && follow?.status !== 'ACCEPTED')
      throw new AppError(403, 'FORBIDDEN', 'This profile is private.');
    const rows = await db.follow.findMany({
      where: {
        followedId: target.id,
        status: 'ACCEPTED',
        follower: {
          suspendedAt: null,
          ...(viewer
            ? {
                blocks: { none: { blockedId: viewer } },
                blockedBy: { none: { blockerId: viewer } },
              }
            : {}),
        },
      },
      include: { follower: { select: userCard } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ data: rows.map((row) => row.follower) });
  });
  router.get('/:username/following', optionalAuth(db), async (req, res) => {
    const username = z.string().min(3).max(30).parse(req.params.username).toLowerCase();
    const target = await db.user.findUnique({
      where: { username },
      select: { id: true, isPrivate: true, suspendedAt: true },
    });
    if (!target || target.suspendedAt) throw new AppError(404, 'NOT_FOUND', 'User not found.');
    const viewer = req.auth?.userId;
    if (viewer && viewer !== target.id) {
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
    const follow =
      viewer && viewer !== target.id
        ? await db.follow.findUnique({
            where: { followerId_followedId: { followerId: viewer, followedId: target.id } },
          })
        : null;
    if (target.isPrivate && viewer !== target.id && follow?.status !== 'ACCEPTED')
      throw new AppError(403, 'FORBIDDEN', 'This profile is private.');
    const rows = await db.follow.findMany({
      where: {
        followerId: target.id,
        status: 'ACCEPTED',
        followed: {
          suspendedAt: null,
          ...(viewer
            ? {
                blocks: { none: { blockedId: viewer } },
                blockedBy: { none: { blockerId: viewer } },
              }
            : {}),
        },
      },
      include: { followed: { select: userCard } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ data: rows.map((row) => row.followed) });
  });
  router.put('/:id/follow', requireAuth(db), async (req, res) => {
    const targetId = idParam.parse(req.params.id);
    const actorId = req.auth!.userId;
    if (actorId === targetId)
      throw new AppError(400, 'INVALID_FOLLOW', 'You cannot follow yourself.');
    const result = await db.$transaction(
      async (tx) => {
        const target = await tx.user.findFirst({
          where: { id: targetId, suspendedAt: null },
          select: { id: true, isPrivate: true },
        });
        const blocked = await tx.block.findFirst({
          where: {
            OR: [
              { blockerId: actorId, blockedId: targetId },
              { blockerId: targetId, blockedId: actorId },
            ],
          },
        });
        if (!target || blocked) throw new AppError(404, 'NOT_FOUND', 'User not found.');
        const inserted = await tx.follow.createMany({
          data: [
            {
              followerId: actorId,
              followedId: targetId,
              status: target.isPrivate ? 'PENDING' : 'ACCEPTED',
            },
          ],
          skipDuplicates: true,
        });
        const follow = await tx.follow.findUniqueOrThrow({
          where: { followerId_followedId: { followerId: actorId, followedId: targetId } },
        });
        const notified =
          inserted.count > 0
            ? await createNotification(tx, {
                userId: targetId,
                actorId,
                kind: follow.status === 'PENDING' ? 'FOLLOW_REQUEST' : 'FOLLOW',
                data: {},
                dedupeKey: `follow:${actorId}:${targetId}:${follow.createdAt.toISOString()}`,
              })
            : false;
        return { follow, inserted: notified };
      },
      { isolationLevel: 'Serializable' },
    );
    if (result.inserted) realtimeEvents.emit('notification', targetId);
    res.json({ data: { status: result.follow.status } });
  });
  router.delete('/:id/follow', requireAuth(db), async (req, res) => {
    const targetId = idParam.parse(req.params.id);
    await db.follow.deleteMany({ where: { followerId: req.auth!.userId, followedId: targetId } });
    res.status(204).end();
  });
  router.put('/:id/block', requireAuth(db), async (req, res) => {
    const targetId = idParam.parse(req.params.id);
    const actorId = req.auth!.userId;
    if (actorId === targetId)
      throw new AppError(400, 'INVALID_BLOCK', 'You cannot block yourself.');
    await db.$transaction(
      async (tx) => {
        const target = await tx.user.findUnique({ where: { id: targetId }, select: { id: true } });
        if (!target) throw new AppError(404, 'NOT_FOUND', 'User not found.');
        await tx.block.upsert({
          where: { blockerId_blockedId: { blockerId: actorId, blockedId: targetId } },
          create: { blockerId: actorId, blockedId: targetId },
          update: {},
        });
        await tx.follow.deleteMany({
          where: {
            OR: [
              { followerId: actorId, followedId: targetId },
              { followerId: targetId, followedId: actorId },
            ],
          },
        });
      },
      { isolationLevel: 'Serializable' },
    );
    res.status(204).end();
  });
  router.delete('/:id/block', requireAuth(db), async (req, res) => {
    await db.block.deleteMany({
      where: { blockerId: req.auth!.userId, blockedId: idParam.parse(req.params.id) },
    });
    res.status(204).end();
  });
  return router;
}

export function socialRoutes(db: PrismaClient) {
  const router = Router();
  router.use(requireAuth(db));
  router.get('/requests', async (req, res) => {
    const requests = await db.follow.findMany({
      where: { followedId: req.auth!.userId, status: 'PENDING', follower: { suspendedAt: null } },
      include: { follower: { select: userCard } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({
      data: requests.map((item) => ({ user: item.follower, createdAt: item.createdAt })),
    });
  });
  router.get('/blocks', async (req, res) => {
    const blocks = await db.block.findMany({
      where: { blockerId: req.auth!.userId },
      include: { blocked: { select: userCard } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({
      data: blocks.map((block) => ({ user: block.blocked, createdAt: block.createdAt })),
    });
  });
  router.get('/mutes', async (req, res) => {
    const mutes = await db.mute.findMany({
      where: { muterId: req.auth!.userId },
      include: { muted: { select: userCard } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({
      data: mutes.map((mute) => ({ user: mute.muted, createdAt: mute.createdAt })),
    });
  });
  router.post('/requests/:id/accept', async (req, res) => {
    const actorId = req.auth!.userId;
    const followerId = idParam.parse(req.params.id);
    const notified = await db.$transaction(
      async (tx) => {
        const follow = await tx.follow.findUnique({
          where: { followerId_followedId: { followerId, followedId: actorId } },
        });
        if (!follow || follow.status !== 'PENDING')
          throw new AppError(404, 'NOT_FOUND', 'Follow request not found.');
        const updated = await tx.follow.updateMany({
          where: { followerId, followedId: actorId, status: 'PENDING' },
          data: { status: 'ACCEPTED' },
        });
        if (!updated.count)
          throw new AppError(409, 'CONCURRENT_UPDATE', 'The request changed. Please refresh.');
        return createNotification(tx, {
          userId: followerId,
          actorId,
          kind: 'FOLLOW_ACCEPTED',
          data: {},
          dedupeKey: `follow-accepted:${followerId}:${actorId}:${follow.createdAt.toISOString()}`,
        });
      },
      { isolationLevel: 'Serializable' },
    );
    if (notified) realtimeEvents.emit('notification', followerId);
    res.status(204).end();
  });
  router.post('/requests/:id/reject', async (req, res) => {
    const removed = await db.follow.deleteMany({
      where: {
        followerId: idParam.parse(req.params.id),
        followedId: req.auth!.userId,
        status: 'PENDING',
      },
    });
    if (!removed.count) throw new AppError(404, 'NOT_FOUND', 'Follow request not found.');
    res.status(204).end();
  });
  return router;
}

import { Router } from 'express';
import { ReportStatus, ReportTarget, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../errors';
import { visibleUser } from '../privacy';
import { requireAuth, requireRole } from '../security';
import { realtimeEvents } from '../realtime/events';

const idParam = z.string().min(1).max(100);
const reasonSchema = z.string().trim().min(10).max(1000);

export function reportRoutes(db: PrismaClient) {
  const router = Router();
  router.use(requireAuth(db));
  router.post('/', async (req, res) => {
    const input = z
      .object({ targetType: z.nativeEnum(ReportTarget), targetId: idParam, reason: reasonSchema })
      .parse(req.body);
    const viewer = req.auth!.userId;
    let exists = false;
    if (input.targetType === 'USER')
      exists = Boolean(
        await db.user.findFirst({
          where: {
            id: { not: viewer, equals: input.targetId },
            suspendedAt: null,
            blocks: { none: { blockedId: viewer } },
            blockedBy: { none: { blockerId: viewer } },
          },
          select: { id: true },
        }),
      );
    if (input.targetType === 'REVIEW')
      exists = Boolean(
        await db.review.findFirst({
          where: { id: input.targetId, user: visibleUser(viewer) },
          select: { id: true },
        }),
      );
    if (input.targetType === 'COMMENT')
      exists = Boolean(
        await db.comment.findFirst({
          where: {
            id: input.targetId,
            user: visibleUser(viewer),
            review: { user: visibleUser(viewer) },
          },
          select: { id: true },
        }),
      );
    if (!exists) throw new AppError(404, 'NOT_FOUND', 'Content not found.');
    const report = await db.report.create({
      data: { ...input, reporterId: viewer },
      select: { id: true, status: true, createdAt: true },
    });
    res.status(201).json({ data: report });
  });
  return router;
}

export function moderationRoutes(db: PrismaClient) {
  const router = Router();
  router.use(requireAuth(db));
  router.get('/reports', requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
    const { status } = z
      .object({ status: z.nativeEnum(ReportStatus).default('OPEN') })
      .parse(req.query);
    const reports = await db.report.findMany({
      where: { status },
      include: {
        reporter: { select: { username: true } },
        resolvedBy: { select: { username: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ data: reports });
  });
  router.patch('/reports/:id', requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
    const id = idParam.parse(req.params.id);
    const { status } = z.object({ status: z.enum(['RESOLVED', 'DISMISSED']) }).parse(req.body);
    await db.$transaction(async (tx) => {
      const changed = await tx.report.updateMany({
        where: { id, status: 'OPEN' },
        data: { status, resolvedById: req.auth!.userId, resolvedAt: new Date() },
      });
      if (!changed.count) throw new AppError(404, 'NOT_FOUND', 'Open report not found.');
      await tx.auditLog.create({
        data: {
          actorId: req.auth!.userId,
          action: `REPORT_${status}`,
          targetType: 'REPORT',
          targetId: id,
          metadata: {},
        },
      });
    });
    res.status(204).end();
  });
  router.get('/users', requireRole('ADMIN'), async (req, res) => {
    const { search } = z.object({ search: z.string().trim().max(100).optional() }).parse(req.query);
    const users = await db.user.findMany({
      where: search
        ? {
            OR: [
              { username: { contains: search.toLowerCase() } },
              { email: { contains: search.toLowerCase() } },
            ],
          }
        : {},
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        suspendedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ data: users });
  });
  router.post('/users/:id/suspend', requireRole('ADMIN'), async (req, res) => {
    const id = idParam.parse(req.params.id);
    const { reason } = z.object({ reason: reasonSchema }).parse(req.body);
    if (id === req.auth!.userId)
      throw new AppError(403, 'FORBIDDEN', 'You cannot suspend your own account.');
    await db.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id },
        select: { role: true, suspendedAt: true },
      });
      if (!target) throw new AppError(404, 'NOT_FOUND', 'User not found.');
      if (target.role === 'ADMIN')
        throw new AppError(403, 'FORBIDDEN', 'Administrator accounts cannot be suspended here.');
      const changed = await tx.user.updateMany({
        where: { id, suspendedAt: null },
        data: { suspendedAt: new Date() },
      });
      if (!changed.count) throw new AppError(409, 'CONFLICT', 'User is already suspended.');
      await tx.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.auth!.userId,
          action: 'USER_SUSPENDED',
          targetType: 'USER',
          targetId: id,
          metadata: { reason },
        },
      });
    });
    realtimeEvents.emit('user-sessions-revoked', id);
    res.status(204).end();
  });
  router.post('/users/:id/restore', requireRole('ADMIN'), async (req, res) => {
    const id = idParam.parse(req.params.id);
    await db.$transaction(async (tx) => {
      const changed = await tx.user.updateMany({
        where: { id, suspendedAt: { not: null } },
        data: { suspendedAt: null },
      });
      if (!changed.count) throw new AppError(404, 'NOT_FOUND', 'Suspended user not found.');
      await tx.auditLog.create({
        data: {
          actorId: req.auth!.userId,
          action: 'USER_RESTORED',
          targetType: 'USER',
          targetId: id,
          metadata: {},
        },
      });
    });
    res.status(204).end();
  });
  router.delete('/reviews/:id', requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
    const id = idParam.parse(req.params.id);
    await db.$transaction(async (tx) => {
      const removed = await tx.review.deleteMany({ where: { id } });
      if (!removed.count) throw new AppError(404, 'NOT_FOUND', 'Review not found.');
      await tx.auditLog.create({
        data: {
          actorId: req.auth!.userId,
          action: 'REVIEW_REMOVED',
          targetType: 'REVIEW',
          targetId: id,
          metadata: {},
        },
      });
    });
    res.status(204).end();
  });
  router.delete('/comments/:id', requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
    const id = idParam.parse(req.params.id);
    await db.$transaction(async (tx) => {
      const removed = await tx.comment.deleteMany({ where: { id } });
      if (!removed.count) throw new AppError(404, 'NOT_FOUND', 'Comment not found.');
      await tx.auditLog.create({
        data: {
          actorId: req.auth!.userId,
          action: 'COMMENT_REMOVED',
          targetType: 'COMMENT',
          targetId: id,
          metadata: {},
        },
      });
    });
    res.status(204).end();
  });
  router.get('/audit', requireRole('ADMIN'), async (_req, res) => {
    const entries = await db.auditLog.findMany({
      include: { actor: { select: { username: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ data: entries });
  });
  return router;
}

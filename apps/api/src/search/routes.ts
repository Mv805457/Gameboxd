import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../security';
import { AppError } from '../errors';

const queryShape = z.object({
  search: z.string().trim().max(100).optional(),
  view: z.string().max(20).optional(),
  ordering: z.string().max(20).optional(),
  page: z.coerce.number().int().min(1).max(500).optional(),
  genres: z.string().max(100).optional(),
  platforms: z.string().max(100).optional(),
  dates: z.string().max(40).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  maxRating: z.coerce.number().min(0).max(5).optional(),
  developers: z.string().max(100).optional(),
  publishers: z.string().max(100).optional(),
  tags: z.string().max(100).optional(),
});

export function searchRoutes(db: PrismaClient) {
  const router = Router();
  router.use(requireAuth(db));

  router.get('/history', async (req, res) => {
    const rows = await db.searchHistory.findMany({
      where: { userId: req.auth!.userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    res.json({ data: rows });
  });

  router.post('/history', async (req, res) => {
    const { query } = z.object({ query: z.string().trim().min(1).max(100) }).parse(req.body);
    const userId = req.auth!.userId;
    const entry = await db.$transaction(async (tx) => {
      await tx.searchHistory.deleteMany({ where: { userId, query } });
      const created = await tx.searchHistory.create({ data: { userId, query } });
      const old = await tx.searchHistory.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: 20,
        select: { id: true },
      });
      if (old.length)
        await tx.searchHistory.deleteMany({ where: { id: { in: old.map((row) => row.id) } } });
      return created;
    });
    res.status(201).json({ data: entry });
  });

  router.delete('/history', async (req, res) => {
    await db.searchHistory.deleteMany({ where: { userId: req.auth!.userId } });
    res.status(204).end();
  });

  router.get('/saved', async (req, res) => {
    const rows = await db.savedSearch.findMany({
      where: { userId: req.auth!.userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ data: rows });
  });

  router.post('/saved', async (req, res) => {
    const input = z
      .object({ name: z.string().trim().min(1).max(100), query: queryShape })
      .parse(req.body);
    const cleaned = Object.fromEntries(
      Object.entries(input.query).filter(([, value]) => value !== undefined && value !== ''),
    );
    const created = await db.savedSearch.create({
      data: { userId: req.auth!.userId, name: input.name, query: cleaned },
    });
    res.status(201).json({ data: created });
  });

  router.delete('/saved/:id', async (req, res) => {
    const id = z.string().min(1).max(100).parse(req.params.id);
    const deleted = await db.savedSearch.deleteMany({
      where: { id, userId: req.auth!.userId },
    });
    if (!deleted.count) throw new AppError(404, 'NOT_FOUND', 'Saved search not found.');
    res.status(204).end();
  });

  return router;
}

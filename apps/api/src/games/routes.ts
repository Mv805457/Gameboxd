import { Router } from 'express';
import { z } from 'zod';
import { buildCacheKey, type CacheStore } from '../cache';
import type { GameProvider } from './provider';

const querySchema = z.object({
  search: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
  page_size: z.coerce.number().int().min(1).max(40).default(20),
  ordering: z.enum(['-added', '-rating', '-released', 'released', 'name']).default('-added'),
  genres: z.string().regex(/^[a-z0-9,-]+$/).max(100).optional(),
  platforms: z.string().regex(/^[0-9,]+$/).max(100).optional(),
  dates: z.string().regex(/^\d{4}-\d{2}-\d{2},\d{4}-\d{2}-\d{2}$/).optional(),
});

export function gameRoutes(provider: GameProvider, cache?: CacheStore) {
  const router = Router();
  router.get('/', async (req, res) => {
    const query = querySchema.parse(req.query);
    const params = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]));
    const load = () => provider.list(params);
    const data = cache ? await cache.wrap(buildCacheKey('games:list', params), 300, load) : await load();
    res.json({ data });
  });
  router.get('/:id', async (req, res) => {
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const load = () => provider.detail(id);
    const data = cache ? await cache.wrap(buildCacheKey('games:detail', { id }), 900, load) : await load();
    res.json({ data });
  });
  return router;
}

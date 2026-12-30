import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { GameProvider } from '../games/provider';
import { requireAuth } from '../security';
import { rankRecommendations, type Evidence } from './engine';

export function recommendationRoutes(db: PrismaClient, provider: GameProvider) {
  const router = Router();
  router.use(requireAuth(db));
  router.get('/', async (req, res) => {
    const entries = await db.libraryEntry.findMany({
      where: { userId: req.auth!.userId },
      include: { game: true },
      orderBy: { updatedAt: 'desc' },
    });
    const liked = entries
      .filter((entry) => entry.favorite || (entry.ratingHalf ?? 0) >= 7)
      .slice(0, 5);
    const [catalog, details] = await Promise.all([
      provider.list({ page: '1', page_size: '40', ordering: '-added' }),
      Promise.allSettled(liked.map((entry) => provider.detail(entry.game.rawgId))),
    ]);
    const evidence: Evidence[] = details.flatMap((result, index) =>
      result.status === 'fulfilled'
        ? [
            {
              game: result.value,
              ratingHalf: liked[index].ratingHalf,
              favorite: liked[index].favorite,
            },
          ]
        : [],
    );
    const results = rankRecommendations(
      evidence,
      catalog.results,
      new Set(entries.map((entry) => entry.game.rawgId)),
    );
    res.json({
      data: {
        items: results,
        personalized: evidence.some((item) => item.game.genres.length > 0),
        evidenceGames: evidence.length,
      },
    });
  });
  return router;
}

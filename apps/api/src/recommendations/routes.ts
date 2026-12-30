import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { GameProvider } from '../games/provider';
import { requireAuth } from '../security';
import { rankRecommendations, type Evidence } from './engine';
import { collaborativeScores } from './collaborative';

export function recommendationRoutes(db: PrismaClient, provider: GameProvider) {
  const router = Router();
  router.use(requireAuth(db));
  router.get('/', async (req, res) => {
    const entries = await db.libraryEntry.findMany({
      where: { userId: req.auth!.userId },
      include: { game: true },
      orderBy: { updatedAt: 'desc' },
    });
    const user = await db.user.findUniqueOrThrow({
      where: { id: req.auth!.userId },
      select: { favoriteGenres: true, favoritePlatforms: true },
    });
    const liked = entries
      .filter((entry) => entry.favorite || (entry.ratingHalf ?? 0) >= 7)
      .slice(0, 5);
    const [catalog, details, collaborative] = await Promise.all([
      provider.list({ page: '1', page_size: '40', ordering: '-added' }),
      Promise.allSettled(liked.map((entry) => provider.detail(entry.game.rawgId))),
      collaborativeScores(db, req.auth!.userId, new Set(entries.map((entry) => entry.game.rawgId))),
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
      12,
      {
        profile: { favoriteGenres: user.favoriteGenres, favoritePlatforms: user.favoritePlatforms },
        collaborative,
      },
    );
    res.json({
      data: {
        items: results,
        personalized: evidence.some((item) => item.game.genres.length > 0),
        evidenceGames: evidence.length,
        coldStart: evidence.length === 0 && user.favoriteGenres.length === 0,
        collaborativeSignals: collaborative.size,
      },
    });
  });
  return router;
}

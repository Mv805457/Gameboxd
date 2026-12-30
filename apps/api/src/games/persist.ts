import type { PrismaClient } from '@prisma/client';
import type { GameData } from './provider';

// Catalogue metadata is shared and can outlive any one user's library entry.
export async function persistGame(db: PrismaClient, game: GameData) {
  const saved = await db.game.upsert({
    where: { rawgId: game.externalId },
    create: {
      rawgId: game.externalId,
      name: game.name,
      slug: game.slug,
      coverUrl: game.coverUrl,
      releasedAt: game.released ? new Date(`${game.released}T00:00:00Z`) : null,
    },
    update: { name: game.name, slug: game.slug, coverUrl: game.coverUrl },
  });
  for (const genre of game.genres) {
    await db.genre.upsert({
      where: { id: genre.id },
      create: { id: genre.id, name: genre.name, slug: genre.slug },
      update: { name: genre.name, slug: genre.slug },
    });
    await db.gameGenre.upsert({
      where: { gameId_genreId: { gameId: saved.id, genreId: genre.id } },
      create: { gameId: saved.id, genreId: genre.id },
      update: {},
    });
  }
  return saved;
}

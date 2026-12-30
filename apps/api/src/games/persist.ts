import type { PrismaClient } from '@prisma/client';
import type { GameData } from './provider';

// Catalogue metadata is shared and can outlive any one user's library entry.
export function persistGame(db: PrismaClient, game: GameData) {
  return db.game.upsert({
    where: { rawgId: game.externalId },
    create: { rawgId: game.externalId, name: game.name, slug: game.slug, coverUrl: game.coverUrl, releasedAt: game.released ? new Date(`${game.released}T00:00:00Z`) : null },
    update: { name: game.name, slug: game.slug, coverUrl: game.coverUrl },
  });
}

import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

// Clearly labeled demonstration data. Safe to run repeatedly (upserts by stable keys).
// A demo user is created only when SEED_DEMO_PASSWORD is provided in the environment.
const db = new PrismaClient();

async function main() {
  const demoGenres = [
    { id: 9001, name: 'Demo Adventure', slug: 'demo-adventure' },
    { id: 9002, name: 'Demo Strategy', slug: 'demo-strategy' },
  ];
  for (const genre of demoGenres) {
    await db.genre.upsert({
      where: { id: genre.id },
      create: genre,
      update: { name: genre.name, slug: genre.slug },
    });
  }
  const demoGames = [
    {
      rawgId: 990000001,
      name: 'Demo: Lantern Keep',
      slug: 'demo-lantern-keep',
      genreId: 9001,
      releasedAt: new Date('2024-02-01T00:00:00Z'),
    },
    {
      rawgId: 990000002,
      name: 'Demo: Cartographer',
      slug: 'demo-cartographer',
      genreId: 9001,
      releasedAt: new Date('2023-08-15T00:00:00Z'),
    },
    {
      rawgId: 990000003,
      name: 'Demo: Small Kingdoms',
      slug: 'demo-small-kingdoms',
      genreId: 9002,
      releasedAt: new Date('2025-01-10T00:00:00Z'),
    },
  ];
  for (const item of demoGames) {
    const game = await db.game.upsert({
      where: { rawgId: item.rawgId },
      create: {
        rawgId: item.rawgId,
        name: item.name,
        slug: item.slug,
        releasedAt: item.releasedAt,
      },
      update: { name: item.name, slug: item.slug },
    });
    await db.gameGenre.upsert({
      where: { gameId_genreId: { gameId: game.id, genreId: item.genreId } },
      create: { gameId: game.id, genreId: item.genreId },
      update: {},
    });
  }

  let demoUser = 'skipped (SEED_DEMO_PASSWORD not set)';
  if (process.env.SEED_DEMO_PASSWORD) {
    const email = process.env.SEED_DEMO_EMAIL ?? 'demo@gamelog.local';
    const username = process.env.SEED_DEMO_USERNAME ?? 'demo_player';
    const passwordHash = await argon2.hash(process.env.SEED_DEMO_PASSWORD, {
      type: argon2.argon2id,
    });
    await db.user.upsert({
      where: { email },
      create: {
        email,
        username,
        passwordHash,
        emailVerifiedAt: new Date(),
        displayName: 'Demo player',
      },
      update: { passwordHash, emailVerifiedAt: new Date() },
    });
    demoUser = `${username} <${email}>`;
  }
  console.log(
    JSON.stringify({ seededGenres: demoGenres.length, seededGames: demoGames.length, demoUser }),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());

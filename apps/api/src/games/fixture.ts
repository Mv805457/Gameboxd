import type { GameData, GameProvider } from './provider';

// Deliberately fictional and available only when NODE_ENV=test.
const fixture: GameData = {
  externalId: 999000001,
  name: 'Test Cartridge',
  slug: 'test-cartridge',
  coverUrl: null,
  released: '2020-01-01',
  externalRating: null,
  description: 'A synthetic game used only for automated tests.',
  website: null,
  genres: [{ id: 999001, name: 'Test', slug: 'test' }],
  platforms: ['Test platform'],
  developers: ['Fixture studio'],
  publishers: [],
};
export function createFixtureProvider(): GameProvider {
  return {
    async list(params) {
      const found =
        !params.search || fixture.name.toLowerCase().includes(params.search.toLowerCase());
      return { count: found ? 1 : 0, results: found ? [fixture] : [], hasNext: false };
    },
    async detail(id) {
      if (id !== fixture.externalId) {
        const { AppError } = await import('../errors');
        throw new AppError(404, 'GAME_NOT_FOUND', 'Game not found.');
      }
      return fixture;
    },
  };
}

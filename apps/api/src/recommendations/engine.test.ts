import { describe, expect, it } from 'vitest';
import type { GameData } from '../games/provider';
import { cosineSimilarity, rankRecommendations } from './engine';
import { catalogCoverage, ndcgAtK, precisionAtK, recallAtK } from './evaluation';

function game(id: number, name: string, slugs: string[]): GameData {
  return {
    externalId: id,
    name,
    slug: name,
    coverUrl: null,
    released: null,
    externalRating: null,
    description: null,
    website: null,
    genres: slugs.map((slug, index) => ({ id: index + 1, name: slug, slug })),
    platforms: [],
    developers: [],
    publishers: [],
  };
}
describe('content recommendations', () => {
  it('normalizes vectors and excludes games already in the library', () => {
    expect(cosineSimilarity(new Map([['a', 2]]), new Map([['a', 1]]))).toBeCloseTo(1);
    expect(cosineSimilarity(new Map(), new Map([['a', 1]]))).toBe(0);
    const source = game(1, 'Synthetic source', ['strategy']);
    const results = rankRecommendations(
      [{ game: source, ratingHalf: 9, favorite: false }],
      [source, game(2, 'Similar fixture', ['strategy']), game(3, 'Other fixture', ['sports'])],
      new Set([1]),
    );
    expect(results.map((item) => item.game.externalId)).toEqual([2, 3]);
    expect(results[0].explanation).toContain('Synthetic source');
    expect(results[1].explanation).toContain('Popular on RAWG');
  });
  it('computes offline ranking metrics on synthetic data', () => {
    const relevant = new Set([2, 4]);
    expect(precisionAtK([2, 3, 4], relevant, 3)).toBeCloseTo(2 / 3);
    expect(recallAtK([2, 3, 4], relevant, 3)).toBe(1);
    expect(ndcgAtK([2, 3, 4], relevant, 3)).toBeCloseTo(
      (1 + 1 / Math.log2(4)) / (1 + 1 / Math.log2(3)),
    );
    expect(
      catalogCoverage(
        [
          [1, 2],
          [2, 3],
        ],
        6,
      ),
    ).toBe(0.5);
  });
});

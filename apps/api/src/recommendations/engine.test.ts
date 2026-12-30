import { describe, expect, it } from 'vitest';
import type { GameData } from '../games/provider';
import {
  buildPreferenceVector,
  cosineSimilarity,
  gameFeatureVector,
  rankRecommendations,
} from './engine';
import { catalogCoverage, ndcgAtK, precisionAtK, recallAtK } from './evaluation';

type GameOptions = {
  genres?: string[];
  tags?: string[];
  platforms?: string[];
  developers?: string[];
};

function game(id: number, name: string, slugs: string[], options: GameOptions = {}): GameData {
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
    tags: (options.tags ?? []).map((slug, index) => ({ id: index + 1, name: slug, slug })),
    platforms: options.platforms ?? [],
    developers: options.developers ?? [],
    publishers: [],
  };
}

describe('content recommendations', () => {
  it('normalizes vectors and excludes games already in the library', () => {
    expect(cosineSimilarity(new Map([['a', 2]]), new Map([['a', 1]]))).toBeCloseTo(1);
    expect(cosineSimilarity(new Map(), new Map([['a', 1]]))).toBe(0);
    expect(cosineSimilarity(new Map([['a', 2]]), new Map())).toBe(0);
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

  it('extracts weighted genre, tag, platform, and developer features', () => {
    const vector = gameFeatureVector(
      game(1, 'Feature fixture', ['action'], {
        tags: ['open-world', 'open-world'],
        platforms: ['PC'],
        developers: ['Studio X'],
      }),
    );
    expect(vector.get('genre:action')).toBe(1);
    expect(vector.get('tag:open-world')).toBe(1.2);
    expect(vector.get('platform:pc')).toBe(0.7);
    expect(vector.get('developer:studio x')).toBe(0.5);
  });

  it('skips low-weight evidence and merges profile favorites into the vector', () => {
    const low = game(1, 'Low rating', ['puzzle']);
    const skipped = buildPreferenceVector([{ game: low, ratingHalf: 1, favorite: false }]);
    expect(skipped.vector.size).toBe(0);
    const neutral = buildPreferenceVector([{ game: low, ratingHalf: null, favorite: false }]);
    expect(neutral.vector.size).toBe(0);

    const favored = game(2, 'Favorite', ['action'], {
      tags: ['roguelike'],
      platforms: ['PC'],
      developers: ['Hades Studio'],
    });
    const built = buildPreferenceVector([{ game: favored, ratingHalf: 10, favorite: true }], {
      favoriteGenres: ['Strategy'],
      favoritePlatforms: ['Switch'],
    });
    expect(built.vector.get('genre:strategy')).toBe(1.2);
    expect(built.vector.get('platform:switch')).toBe(0.8);
    expect(built.vector.get('platform:pc')).toBeGreaterThan(0.8);
    expect(built.vector.get('tag:roguelike')).toBeGreaterThan(1);
    expect(built.evidenceByFeature.get('developer:hades studio')?.game.externalId).toBe(2);
  });

  it('explains matches from tags, platforms, developers, profile genres, and collaborative signals', () => {
    const source = game(1, 'Source', ['action'], {
      tags: ['open-world'],
      platforms: ['PC'],
      developers: ['Studio X'],
    });
    const evidence = [{ game: source, ratingHalf: 10, favorite: true }];
    const candidates = [
      game(2, 'Tag match', ['sports'], { tags: ['open-world'] }),
      game(3, 'Platform match', ['sports'], { platforms: ['PC'] }),
      game(4, 'Developer match', ['sports'], { developers: ['Studio X'] }),
    ];
    const results = rankRecommendations(evidence, candidates, new Set(), 12);
    const byId = new Map(results.map((item) => [item.game.externalId, item]));
    expect(byId.get(2)?.explanation).toBe('Matches your interest in open world games.');
    expect(byId.get(2)?.signals).toEqual(expect.arrayContaining(['tag:open-world']));
    expect(byId.get(3)?.explanation).toBe('Because you play on pc.');
    expect(byId.get(3)?.signals).toContain('platform:pc');
    expect(byId.get(4)?.explanation).toBe('From studio x, a studio in your library.');
    expect(byId.get(4)?.signals).toContain('developer:studio x');

    const profileOnly = rankRecommendations(
      [],
      [game(5, 'Strategy candidate', ['strategy'])],
      new Set(),
      12,
      { profile: { favoriteGenres: ['Strategy'] } },
    );
    expect(profileOnly[0].explanation).toBe('Based on your interest in Strategy games.');

    const tagOnly = rankRecommendations(
      [
        {
          game: game(6, 'Tag source', ['puzzle'], { tags: ['open-world'] }),
          ratingHalf: 10,
          favorite: false,
        },
      ],
      [game(7, 'Tag candidate', ['sports'], { tags: ['open-world'] })],
      new Set(),
    );
    expect(tagOnly[0].explanation).toContain('open world');

    const collaborativeOnly = rankRecommendations(
      [],
      [game(8, 'Collaborative candidate', ['sports'])],
      new Set(),
      12,
      { collaborative: new Map([[8, 0.8]]) },
    );
    expect(collaborativeOnly[0].explanation).toBe('Players with similar taste also liked this.');
    expect(collaborativeOnly[0].signals).toEqual(['collaborative']);
  });

  it('keeps at most three signals and diversifies repeated genres', () => {
    const source = game(1, 'Rich source', ['action'], {
      tags: ['open-world'],
      platforms: ['PC'],
      developers: ['Studio X'],
    });
    const candidate = game(2, 'Rich candidate', ['action'], {
      tags: ['open-world'],
      platforms: ['PC'],
      developers: ['Studio X'],
    });
    const profile = { favoriteGenres: ['Action'], favoritePlatforms: ['PC'] };
    const limited = rankRecommendations(
      [{ game: source, ratingHalf: 10, favorite: true }],
      [candidate],
      new Set(),
      12,
      { profile },
    );
    expect(limited[0].signals.length).toBeLessThanOrEqual(3);

    const sameGenre = rankRecommendations(
      [{ game: source, ratingHalf: 10, favorite: false }],
      [
        game(10, 'Action A', ['action']),
        game(11, 'Action B', ['action']),
        game(12, 'Action C', ['action']),
      ],
      new Set(),
      2,
    );
    expect(sameGenre).toHaveLength(2);
    expect(sameGenre.map((item) => item.game.externalId)).toEqual([10, 11]);

    const noGenres = rankRecommendations(
      [{ game: source, ratingHalf: 10, favorite: false }],
      [game(13, 'No genre A', []), game(14, 'No genre B', [])],
      new Set(),
      2,
    );
    expect(noGenres.map((item) => item.game.externalId)).toEqual([13, 14]);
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
    expect(precisionAtK([1], relevant, 0)).toBe(0);
    expect(recallAtK([1], new Set(), 1)).toBe(0);
    expect(recallAtK([1], relevant, 0)).toBe(0);
    expect(ndcgAtK([1], new Set(), 1)).toBe(0);
    expect(ndcgAtK([1], relevant, 0)).toBe(0);
    expect(catalogCoverage([[1]], 0)).toBe(0);
  });
});

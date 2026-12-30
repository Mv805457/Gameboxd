import type { GameData } from '../src/games/provider';
import { rankRecommendations } from '../src/recommendations/engine';
import {
  catalogCoverage,
  ndcgAtK,
  precisionAtK,
  recallAtK,
} from '../src/recommendations/evaluation';

// Entirely synthetic: this checks the evaluation pipeline, not product quality.
function game(id: number, genre: string): GameData {
  return {
    externalId: id,
    name: `Synthetic game ${id}`,
    slug: `synthetic-${id}`,
    coverUrl: null,
    released: null,
    externalRating: null,
    description: null,
    website: null,
    genres: [{ id, name: genre, slug: genre }],
    platforms: [],
    developers: [],
    publishers: [],
  };
}
const catalog = [
  game(1, 'strategy'),
  game(2, 'strategy'),
  game(3, 'strategy'),
  game(4, 'racing'),
  game(5, 'racing'),
  game(6, 'racing'),
];
const interactions = [
  [1, 2, 3],
  [4, 5, 6],
  [2, 3, 1],
  [5, 6, 4],
];
const k = 3;
const rankings: number[][] = [];
const metrics = interactions.map((sequence) => {
  const training = sequence.slice(0, -1);
  const heldOut = new Set(sequence.slice(-1));
  const evidence = training.map((id) => ({
    game: catalog.find((item) => item.externalId === id)!,
    ratingHalf: 10,
    favorite: false,
  }));
  const ranking = rankRecommendations(evidence, catalog, new Set(training), k).map(
    (item) => item.game.externalId,
  );
  rankings.push(ranking);
  return {
    precision: precisionAtK(ranking, heldOut, k),
    recall: recallAtK(ranking, heldOut, k),
    ndcg: ndcgAtK(ranking, heldOut, k),
  };
});
const mean = (field: 'precision' | 'recall' | 'ndcg') =>
  metrics.reduce((sum, item) => sum + item[field], 0) / metrics.length;
console.log(
  JSON.stringify(
    {
      dataset: 'synthetic fixtures only; not real user results',
      split: 'leave last interaction out per synthetic user',
      k,
      users: interactions.length,
      precisionAtK: mean('precision'),
      recallAtK: mean('recall'),
      ndcgAtK: mean('ndcg'),
      catalogCoverage: catalogCoverage(rankings, catalog.length),
    },
    null,
    2,
  ),
);

import type { GameData } from '../games/provider';

export type Evidence = { game: GameData; ratingHalf: number | null; favorite: boolean };
export type Recommendation = { game: GameData; score: number; explanation: string };

export function cosineSimilarity(left: Map<string, number>, right: Map<string, number>): number {
  let dot = 0,
    leftNorm = 0,
    rightNorm = 0;
  for (const [key, value] of left) {
    dot += value * (right.get(key) ?? 0);
    leftNorm += value * value;
  }
  for (const value of right.values()) rightNorm += value * value;
  return leftNorm && rightNorm ? dot / Math.sqrt(leftNorm * rightNorm) : 0;
}

export function rankRecommendations(
  evidence: Evidence[],
  candidates: GameData[],
  excludedIds: Set<number>,
  limit = 12,
): Recommendation[] {
  const preferences = new Map<string, number>();
  for (const item of evidence) {
    const weight = (item.ratingHalf ?? 0) / 10 + (item.favorite ? 1 : 0);
    if (weight <= 0) continue;
    for (const genre of item.game.genres)
      preferences.set(genre.slug, (preferences.get(genre.slug) ?? 0) + weight);
  }
  const scored = candidates
    .filter((game) => !excludedIds.has(game.externalId))
    .map((game, index) => {
      const vector = new Map(game.genres.map((genre) => [genre.slug, 1]));
      const similarity = cosineSimilarity(preferences, vector);
      const source = evidence.find(
        (item) =>
          (item.favorite || (item.ratingHalf ?? 0) >= 7) &&
          item.game.genres.some((genre) => vector.has(genre.slug)),
      );
      return {
        game,
        score: similarity,
        explanation:
          source && similarity > 0
            ? `Because you enjoyed ${source.game.name}.`
            : preferences.size
              ? 'Popular on RAWG; no matching genre signal yet.'
              : 'Popular on RAWG; add ratings or favorites for more tailored suggestions.',
        index,
      };
    });
  const ranked: Recommendation[] = [];
  const genresSeen = new Map<string, number>();
  while (scored.length && ranked.length < limit) {
    scored.sort((a, b) => {
      const aGenre = a.game.genres[0]?.slug ?? 'unknown';
      const bGenre = b.game.genres[0]?.slug ?? 'unknown';
      const aAdjusted = a.score - (genresSeen.get(aGenre) ?? 0) * 0.08;
      const bAdjusted = b.score - (genresSeen.get(bGenre) ?? 0) * 0.08;
      return bAdjusted - aAdjusted || a.index - b.index;
    });
    const selected = scored.shift()!;
    const genre = selected.game.genres[0]?.slug ?? 'unknown';
    genresSeen.set(genre, (genresSeen.get(genre) ?? 0) + 1);
    ranked.push({ game: selected.game, score: selected.score, explanation: selected.explanation });
  }
  return ranked;
}

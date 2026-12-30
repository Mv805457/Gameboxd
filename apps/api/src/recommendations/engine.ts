import type { GameData } from '../games/provider';

export type Evidence = { game: GameData; ratingHalf: number | null; favorite: boolean };
export type ProfileSignals = { favoriteGenres?: string[]; favoritePlatforms?: string[] };
export type Recommendation = {
  game: GameData;
  score: number;
  explanation: string;
  signals: string[];
};

const featureWeights = {
  genre: 1,
  tag: 0.6,
  platform: 0.7,
  developer: 0.5,
} as const;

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

function addFeature(map: Map<string, number>, key: string, value: number) {
  map.set(key, (map.get(key) ?? 0) + value);
}

export function gameFeatureVector(game: GameData): Map<string, number> {
  const vector = new Map<string, number>();
  for (const genre of game.genres) addFeature(vector, `genre:${genre.slug}`, featureWeights.genre);
  for (const tag of game.tags ?? []) addFeature(vector, `tag:${tag.slug}`, featureWeights.tag);
  for (const platform of game.platforms)
    addFeature(vector, `platform:${platform.toLowerCase()}`, featureWeights.platform);
  for (const developer of game.developers)
    addFeature(vector, `developer:${developer.toLowerCase()}`, featureWeights.developer);
  return vector;
}

export function buildPreferenceVector(
  evidence: Evidence[],
  profile: ProfileSignals = {},
): { vector: Map<string, number>; evidenceByFeature: Map<string, Evidence> } {
  const vector = new Map<string, number>();
  const evidenceByFeature = new Map<string, Evidence>();
  for (const item of evidence) {
    const rating = item.ratingHalf ?? 0;
    const weight = Math.max(0, rating / 10 - 0.3) + (item.favorite ? 1 : 0);
    if (weight <= 0) continue;
    const gameVector = gameFeatureVector(item.game);
    for (const [feature, value] of gameVector) {
      // Only the primary genre/tag/platform/developer features carry into the
      // user vector; this keeps explanations anchored to real liked games.
      addFeature(vector, feature, weight * value);
      if (!evidenceByFeature.has(feature)) evidenceByFeature.set(feature, item);
    }
  }
  for (const genre of profile.favoriteGenres ?? []) {
    addFeature(vector, `genre:${genre.toLowerCase()}`, 1.2);
  }
  for (const platform of profile.favoritePlatforms ?? []) {
    addFeature(vector, `platform:${platform.toLowerCase()}`, 0.8);
  }
  return { vector, evidenceByFeature };
}

export function rankRecommendations(
  evidence: Evidence[],
  candidates: GameData[],
  excludedIds: Set<number>,
  limit = 12,
  options: { profile?: ProfileSignals; collaborative?: Map<number, number> } = {},
): Recommendation[] {
  const profile = options.profile ?? {};
  const { vector: preferences, evidenceByFeature } = buildPreferenceVector(evidence, profile);
  const collaborative = options.collaborative ?? new Map<number, number>();
  const favoriteGenreNames = new Map<string, string>();
  for (const genre of profile.favoriteGenres ?? [])
    favoriteGenreNames.set(genre.toLowerCase(), genre);
  const sourceGame = (feature: string) => evidenceByFeature.get(feature)?.game.name;

  const scored = candidates
    .filter((game) => !excludedIds.has(game.externalId))
    .map((game, index) => {
      const vector = gameFeatureVector(game);
      const similarity = cosineSimilarity(preferences, vector);
      const coBoost = collaborative.get(game.externalId) ?? 0;
      const score = similarity * 0.85 + coBoost * 0.15;

      const matchedFeatures = [...vector.keys()]
        .filter((feature) => preferences.has(feature))
        .sort(
          (a, b) =>
            (preferences.get(b) ?? 0) * (vector.get(b) ?? 0) -
            (preferences.get(a) ?? 0) * (vector.get(a) ?? 0),
        );
      const signals: string[] = [];
      let explanation = '';
      for (const feature of matchedFeatures) {
        const [kind, rawValue] = feature.split(':');
        const value = rawValue ?? '';
        if (kind === 'genre' && value) {
          const source = sourceGame(feature);
          if (source) explanation ||= `Because you enjoyed ${source}.`;
          else if (favoriteGenreNames.has(value))
            explanation ||= `Based on your interest in ${favoriteGenreNames.get(value)} games.`;
          signals.push(`genre:${value}`);
        } else if (kind === 'tag' && value) {
          explanation ||= `Matches your interest in ${value.replaceAll('-', ' ')} games.`;
          signals.push(`tag:${value}`);
        } else if (kind === 'platform' && value) {
          explanation ||= `Because you play on ${rawValue}.`;
          signals.push(`platform:${value}`);
        } else if (kind === 'developer' && value) {
          explanation ||= `From ${rawValue}, a studio in your library.`;
          signals.push(`developer:${value}`);
        }
        if (signals.length >= 3) break;
      }
      if (!explanation && coBoost > 0) {
        explanation = 'Players with similar taste also liked this.';
        signals.push('collaborative');
      }
      if (!explanation) {
        explanation = preferences.size
          ? 'Popular on RAWG; no strong match with your signals yet.'
          : 'Popular on RAWG; add ratings or favorites for more tailored suggestions.';
      }
      return { game, score, explanation, signals, index };
    });

  const ranked: Recommendation[] = [];
  const genresSeen = new Map<string, number>();
  while (scored.length && ranked.length < limit) {
    scored.sort((a, b) => {
      const aGenre = a.game.genres[0]?.slug ?? 'unknown';
      const bGenre = b.game.genres[0]?.slug ?? 'unknown';
      const aAdjusted = a.score - (genresSeen.get(aGenre) ?? 0) * 0.12;
      const bAdjusted = b.score - (genresSeen.get(bGenre) ?? 0) * 0.12;
      return bAdjusted - aAdjusted || a.index - b.index;
    });
    const selected = scored.shift()!;
    const genre = selected.game.genres[0]?.slug ?? 'unknown';
    genresSeen.set(genre, (genresSeen.get(genre) ?? 0) + 1);
    ranked.push({
      game: selected.game,
      score: Number(selected.score.toFixed(6)),
      explanation: selected.explanation,
      signals: selected.signals,
    });
  }
  return ranked;
}

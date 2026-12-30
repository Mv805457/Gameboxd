import { z } from 'zod';
import { config } from '../config';
import { AppError } from '../errors';

const safeString = z.string().nullable().optional();
const rawGame = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  slug: safeString,
  background_image: safeString,
  background_image_additional: safeString,
  released: safeString,
  rating: z.number().nullable().optional(),
  description_raw: safeString,
  website: safeString,
  genres: z.array(z.object({ id: z.number(), name: z.string(), slug: z.string() })).optional(),
  platforms: z
    .array(z.object({ platform: z.object({ id: z.number(), name: z.string() }) }))
    .nullable()
    .optional(),
  developers: z.array(z.object({ name: z.string() })).optional(),
  publishers: z.array(z.object({ name: z.string() })).optional(),
  tags: z.array(z.object({ id: z.number(), name: z.string(), slug: z.string() })).optional(),
  screenshots: z.array(z.object({ id: z.number(), image: z.string() })).optional(),
  stores: z
    .array(
      z.object({
        id: z.number(),
        store: z.object({ id: z.number(), name: z.string() }),
        url: safeString,
      }),
    )
    .optional(),
});

export type GameData = {
  externalId: number;
  name: string;
  slug: string | null;
  coverUrl: string | null;
  backgroundUrl?: string | null;
  released: string | null;
  externalRating: number | null;
  description: string | null;
  website: string | null;
  genres: { id: number; name: string; slug: string }[];
  platforms: string[];
  developers: string[];
  publishers: string[];
  tags?: { id: number; name: string; slug: string }[];
  screenshots?: { id: number; image: string }[];
  stores?: { id: number; name: string; url: string | null }[];
};
export type GamePage = { count: number; results: GameData[]; hasNext: boolean };
export interface GameProvider {
  list(params: Record<string, string>): Promise<GamePage>;
  detail(id: number): Promise<GameData>;
}

function mapGame(raw: z.infer<typeof rawGame>): GameData {
  return {
    externalId: raw.id,
    name: raw.name,
    slug: raw.slug ?? null,
    coverUrl: raw.background_image ?? null,
    backgroundUrl: raw.background_image_additional ?? null,
    released: raw.released ?? null,
    externalRating: raw.rating ?? null,
    description: raw.description_raw ?? null,
    website: raw.website ?? null,
    genres: raw.genres ?? [],
    platforms: raw.platforms?.map((item) => item.platform.name) ?? [],
    developers: raw.developers?.map((item) => item.name) ?? [],
    publishers: raw.publishers?.map((item) => item.name) ?? [],
    tags: raw.tags ?? [],
    screenshots: raw.screenshots ?? [],
    stores:
      raw.stores?.map((item) => ({
        id: item.store.id,
        name: item.store.name,
        url: item.url ?? null,
      })) ?? [],
  };
}

export function createRawgProvider(): GameProvider {
  const inflight = new Map<string, Promise<unknown>>();
  async function request(path: string, params: Record<string, string>) {
    if (!config.RAWG_API_KEY)
      throw new AppError(
        503,
        'GAME_PROVIDER_UNCONFIGURED',
        'Game discovery is unavailable until a RAWG API key is configured.',
      );
    const url = new URL(`https://api.rawg.io/api${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    const cacheKey = url.toString();
    const current = inflight.get(cacheKey);
    if (current) return current;
    const operation = (async () => {
      url.searchParams.set('key', config.RAWG_API_KEY!);
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const response = await fetch(url, {
            signal: AbortSignal.timeout(6000),
            headers: { Accept: 'application/json' },
          });
          if (response.ok) return (await response.json()) as unknown;
          if (response.status === 404) throw new AppError(404, 'GAME_NOT_FOUND', 'Game not found.');
          if (response.status !== 429 && response.status < 500) break;
        } catch (error) {
          if (error instanceof AppError) throw error;
        }
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
      }
      throw new AppError(
        503,
        'GAME_PROVIDER_UNAVAILABLE',
        'The game catalogue is temporarily unavailable. Please try again.',
      );
    })();
    inflight.set(cacheKey, operation);
    try {
      return await operation;
    } finally {
      inflight.delete(cacheKey);
    }
  }
  return {
    async list(params) {
      const result = z
        .object({ count: z.number(), next: z.string().nullable(), results: z.array(rawGame) })
        .safeParse(await request('/games', params));
      if (!result.success)
        throw new AppError(
          502,
          'GAME_PROVIDER_INVALID_RESPONSE',
          'The game catalogue returned an unexpected response.',
        );
      return {
        count: result.data.count,
        hasNext: Boolean(result.data.next),
        results: result.data.results.map(mapGame),
      };
    },
    async detail(id) {
      const result = rawGame.safeParse(await request(`/games/${id}`, {}));
      if (!result.success)
        throw new AppError(
          502,
          'GAME_PROVIDER_INVALID_RESPONSE',
          'The game catalogue returned an unexpected response.',
        );
      return mapGame(result.data);
    },
  };
}

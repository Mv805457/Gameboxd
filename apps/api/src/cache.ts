import { createHash } from 'node:crypto';
import Redis from 'ioredis';
import pino from 'pino';

const logger = pino({ name: 'gamelog-cache' });

export interface CacheStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  del(key: string): Promise<void>;
  wrap<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T>;
  ping(): Promise<'connected' | 'disabled' | 'unavailable'>;
  close(): Promise<void>;
}

/**
 * Generates a bounded, deterministic Redis cache key with namespace versioning.
 * Query objects are canonicalized by sorted key order so logically identical
 * requests always map to the same cache slot.
 */
export function buildCacheKey(
  namespace: string,
  parts: Record<string, string | number | boolean | undefined>,
): string {
  const sorted = Object.keys(parts)
    .sort()
    .filter((key) => parts[key] !== undefined)
    .map((key) => `${key}=${String(parts[key])}`)
    .join('&');
  if (sorted.length <= 120) return `gamelog:v1:${namespace}:${sorted || 'default'}`;
  const hash = createHash('sha256').update(sorted).digest('hex').slice(0, 24);
  return `gamelog:v1:${namespace}:h:${hash}`;
}

/**
 * Cache-aside wrapper with in-flight request deduplication (stampede control).
 * Works cleanly with either Redis or an injected in-memory fake for tests.
 */
export function createCache(redisUrl?: string): CacheStore {
  const inflight = new Map<string, Promise<unknown>>();
  let client: Redis | null = null;
  let lastErrorLog = 0;

  if (redisUrl) {
    client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      commandTimeout: 1000,
      enableOfflineQueue: false,
      retryStrategy(times) {
        return Math.min(times * 500, 15_000);
      },
    });
    client.on('error', (err) => {
      const now = Date.now();
      if (now - lastErrorLog > 30_000) {
        lastErrorLog = now;
        logger.warn(
          { err: err.message },
          'Redis unavailable; degrading gracefully to uncached reads',
        );
      }
    });
    client.connect().catch(() => {
      // Handled by error listener; API remains operational without Redis.
    });
  }

  async function get<T>(key: string): Promise<T | null> {
    if (!client || client.status !== 'ready') return null;
    try {
      const raw = await client.get(key);
      if (raw === null) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async function set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (!client || client.status !== 'ready' || ttlSeconds <= 0) return;
    try {
      await client.set(key, JSON.stringify(value), 'EX', Math.floor(ttlSeconds));
    } catch {
      // Non-fatal cache write failure.
    }
  }

  async function del(key: string): Promise<void> {
    if (!client || client.status !== 'ready') return;
    try {
      await client.del(key);
    } catch {
      // Non-fatal cache invalidation failure.
    }
  }

  async function wrap<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
    const current = inflight.get(key) as Promise<T> | undefined;
    if (current) return current;

    const pending = (async () => {
      const cached = await get<T>(key);
      if (cached !== null) return cached;
      const value = await loader();
      await set(key, value, ttlSeconds);
      return value;
    })();
    inflight.set(key, pending);
    try {
      return await pending;
    } finally {
      inflight.delete(key);
    }
  }

  async function ping(): Promise<'connected' | 'disabled' | 'unavailable'> {
    if (!client) return 'disabled';
    if (client.status !== 'ready') return 'unavailable';
    try {
      const res = await client.ping();
      return res === 'PONG' ? 'connected' : 'unavailable';
    } catch {
      return 'unavailable';
    }
  }

  async function close(): Promise<void> {
    if (!client) return;
    try {
      await client.quit();
    } catch {
      client.disconnect();
    }
  }

  return { get, set, del, wrap, ping, close };
}

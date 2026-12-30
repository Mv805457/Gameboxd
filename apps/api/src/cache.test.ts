import { describe, expect, it, vi } from 'vitest';
import { buildCacheKey, createCache } from './cache';

describe('cache helpers', () => {
  it('builds canonical deterministic cache keys regardless of property order', () => {
    const a = buildCacheKey('games:list', {
      page: 2,
      ordering: '-rating',
      search: 'hades',
      empty: undefined,
    });
    const b = buildCacheKey('games:list', { search: 'hades', page: 2, ordering: '-rating' });
    expect(a).toBe(b);
    expect(a).toBe('gamelog:v1:games:list:ordering=-rating&page=2&search=hades');
  });

  it('hashes excessively long cache keys cleanly', () => {
    const key = buildCacheKey('games:list', { search: 'a'.repeat(160) });
    expect(key).toMatch(/^gamelog:v1:games:list:h:[0-9a-f]{24}$/);
  });

  it('degrades gracefully and deduplicates concurrent misses when Redis is disabled', async () => {
    const cache = createCache(undefined);
    expect(await cache.ping()).toBe('disabled');
    expect(await cache.get('any')).toBeNull();

    let resolveLoader!: (value: string) => void;
    const deferred = new Promise<string>((resolve) => {
      resolveLoader = resolve;
    });
    const loader = vi.fn(() => deferred);

    const first = cache.wrap('k', 60, loader);
    const second = cache.wrap('k', 60, loader);
    resolveLoader('loaded');

    expect(await Promise.all([first, second])).toEqual(['loaded', 'loaded']);
    expect(loader).toHaveBeenCalledTimes(1);
    await cache.close();
  });
});

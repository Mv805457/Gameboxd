/**
 * Reproducible local benchmark runner for GameLog (Node fetch equivalent of k6).
 * Run against the isolated benchmark database only. Never points at RAWG.
 *
 * Usage:
 *   BENCH_DATABASE_URL=... BENCH_BASE_URL=http://127.0.0.1:3111 BENCH_TOKEN=<jwt> \
 *     BENCH_SAMPLES=100 BENCH_WARMUP=10 BENCH_CONCURRENCY=1 \
 *     pnpm --filter @gamelog/api exec tsx scripts/bench-run.ts
 *
 * Improvements over the first sequential run (2026-12-30):
 * - configurable warm-up requests per scenario (not counted in latency stats),
 * - configurable sample size (default 100),
 * - configurable controlled concurrency (BENCH_CONCURRENCY, default 1),
 * - records warm-up and concurrency in the JSON output,
 * - keeps per-request statuses so error rate is exact.
 */
import IORedis from 'ioredis';
import { performance } from 'node:perf_hooks';

const baseUrl = process.env.BENCH_BASE_URL ?? 'http://127.0.0.1:3111';
const token = process.env.BENCH_TOKEN;
const redisUrl = process.env.BENCH_REDIS_URL ?? 'redis://localhost:56379';
const samples = Number(process.env.BENCH_SAMPLES ?? 100);
const warmup = Number(process.env.BENCH_WARMUP ?? 10);
const concurrency = Math.max(1, Number(process.env.BENCH_CONCURRENCY ?? 1));
if (!token) throw new Error('BENCH_TOKEN is required');

type Scenario = { name: string; path: string; natural: string };
const scenarios: Scenario[] = [
  {
    name: 'game search (uncached, unique pages)',
    path: '/api/v1/games?search=Benchmark&page_size=20&page={unique}',
    natural: 'uncached',
  },
  {
    name: 'game search (Redis cached)',
    path: '/api/v1/games?search=Benchmark&page_size=20&page=1',
    natural: 'cached',
  },
  {
    name: 'game detail (fixture provider, cached)',
    path: '/api/v1/games/999000001',
    natural: 'cached',
  },
  {
    name: 'library retrieval',
    path: '/api/v1/library?sort=updated&page=1',
    natural: 'database',
  },
  {
    name: 'review retrieval',
    path: '/api/v1/reviews?externalId=900001&sort=recent&page=1',
    natural: 'database',
  },
  { name: 'social feed', path: '/api/v1/feed', natural: 'database' },
  { name: 'analytics summary', path: '/api/v1/analytics/summary', natural: 'database' },
  { name: 'recommendations', path: '/api/v1/recommendations', natural: 'database' },
];

function percentile(values: number[], p: number) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

async function redisStats(redis: IORedis) {
  const info = await redis.info('stats');
  const hits = Number(/keyspace_hits:(\d+)/.exec(info)?.[1] ?? 0);
  const misses = Number(/keyspace_misses:(\d+)/.exec(info)?.[1] ?? 0);
  return { hits, misses };
}

async function timedRequest(path: string) {
  const t0 = performance.now();
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    await response.arrayBuffer();
    return { ms: performance.now() - t0, status: response.status };
  } catch {
    return { ms: performance.now() - t0, status: 0 };
  }
}

async function runScenario(redis: IORedis, scenario: Scenario) {
  const pathFor = (index: number) =>
    scenario.path.includes('{unique}')
      ? scenario.path.replace('{unique}', String(200 + index))
      : scenario.path;

  // Warm-up: not counted in latency statistics. Runs sequentially so it only
  // stabilises connections/JIT/cache state before the measured phase.
  for (let i = 0; i < warmup; i++) {
    await timedRequest(pathFor(i));
  }

  const latencies: number[] = [];
  const statuses: number[] = [];
  const statsBefore = await redisStats(redis);
  const started = performance.now();
  let next = 0;
  async function worker() {
    while (true) {
      const index = next;
      next += 1;
      if (index >= samples) return;
      const result = await timedRequest(pathFor(index));
      latencies.push(result.ms);
      statuses.push(result.status);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, samples) }, () => worker()));
  const elapsedSeconds = (performance.now() - started) / 1000;
  const statsAfter = await redisStats(redis);
  const hits = statsAfter.hits - statsBefore.hits;
  const misses = statsAfter.misses - statsBefore.misses;
  return {
    scenario: scenario.name,
    cache: scenario.natural,
    requests: samples,
    warmupRequests: warmup,
    concurrency,
    errorRate: Number(
      ((statuses.filter((status) => status === 0 || status >= 400).length / samples) * 100).toFixed(
        2,
      ),
    ),
    throughputRps: Number((samples / elapsedSeconds).toFixed(1)),
    averageMs: Number(
      (latencies.reduce((sum, value) => sum + value, 0) / latencies.length).toFixed(2),
    ),
    p50Ms: Number(percentile(latencies, 50).toFixed(2)),
    p95Ms: Number(percentile(latencies, 95).toFixed(2)),
    p99Ms: Number(percentile(latencies, 99).toFixed(2)),
    maxMs: Number(Math.max(...latencies).toFixed(2)),
    redisHits: hits,
    redisMisses: misses,
    cacheHitRate: hits + misses > 0 ? Number(((hits / (hits + misses)) * 100).toFixed(1)) : null,
  };
}

async function main() {
  const redis = new IORedis(redisUrl, { maxRetriesPerRequest: 1 });
  const results = [];
  for (const scenario of scenarios) {
    results.push(await runScenario(redis, scenario));
  }
  console.log(
    JSON.stringify(
      {
        dataset:
          'SYNTHETIC benchmark database (1,000 users / 5,000 games / 20,000 library entries / 10,000 reviews / 50,000 social interactions)',
        environment:
          'local Docker PostgreSQL 17, Redis 7.4, Node.js API on 127.0.0.1; synthetic fixture provider (no RAWG)',
        samplesPerScenario: samples,
        warmupPerScenario: warmup,
        concurrency,
        results,
      },
      null,
      2,
    ),
  );
  await redis.quit();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

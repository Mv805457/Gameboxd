# Performance Report — GameLog

Updated: 2026-12-30. Every number below comes from a run in this workspace. Synthetic/local conditions are stated next to each number. No production or external-API latency is claimed.

## 1. Benchmark setup

| Item                | Value                                                                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database            | Isolated PostgreSQL database `gamelog_bench` in the Docker Compose Postgres container (`localhost:55432`).                                           |
| Dataset (synthetic) | 1,000 users, 5,000 games, 20,000 library entries, 10,000 reviews, 30,000 review likes, 20,000 follows, 5,000 activity events.                        |
| Seed                | `apps/api/scripts/bench-seed.ts` (truncates only benchmark tables; re-runnable).                                                                     |
| API                 | `tsx src/server.ts`, `NODE_ENV=test`, `TEST_CATALOG=true`, port `3111`, `127.0.0.1`, `REDIS_URL=redis://localhost:56379`. Fixture provider, no RAWG. |
| Runner              | `apps/api/scripts/bench-run.ts`, Node `fetch`, session token subject `bu1` / sid `bs1`.                                                              |
| Hardware            | Local Windows workstation, WSL2 Ubuntu Docker, Git Bash. No CPU pinning or network latency simulation.                                               |

Runner options added for this pass: `BENCH_WARMUP` (default 10, not counted), `BENCH_SAMPLES` (default 100), `BENCH_CONCURRENCY` (default 1). Warm-up runs sequentially before each measured phase to stabilise connections, JIT, and cache state.

Reproduce:

```bash
BENCH_DATABASE_URL='postgresql://gamelog:gamelog@localhost:55432/gamelog_bench?schema=public' \
  pnpm --filter @gamelog/api exec tsx scripts/bench-seed.ts
# Start API against gamelog_bench with the test fixture provider on 3111.
# Sign a JWT with secret 'benchmark-secret-with-more-than-thirty-two-characters', subject bu1, sid bs1.
BENCH_TOKEN="$TOKEN" BENCH_BASE_URL='http://127.0.0.1:3111' \
  BENCH_SAMPLES=100 BENCH_WARMUP=10 BENCH_CONCURRENCY=1 \
  pnpm --filter @gamelog/api exec tsx scripts/bench-run.ts
```

## 2. Results — rerun with warm-up, 100 samples

### 2.1 Sequential client (concurrency 1)

| Scenario                           | Cache | Avg ms | P50 ms | P95 ms | P99 ms | Max ms |   RPS | Errors | Redis hit rate |
| ---------------------------------- | ----- | -----: | -----: | -----: | -----: | -----: | ----: | -----: | -------------: |
| Game search, uncached unique pages | miss  |   2.69 |   2.50 |   3.57 |   6.65 |   6.71 | 370.3 |     0% |            10% |
| Game search, cached                | hit   |   1.63 |   1.54 |   2.36 |   2.61 |   2.83 | 610.6 |     0% |           100% |
| Game detail (fixture, cached)      | hit   |   1.77 |   1.65 |   2.60 |   3.22 |   3.35 | 564.0 |     0% |           100% |
| Library retrieval                  | DB    |  11.84 |  11.66 |  13.90 |  15.32 |  15.73 |  84.4 |     0% |            n/a |
| Review retrieval                   | DB    |  32.65 |  30.51 |  43.37 |  50.34 |  83.26 |  30.6 |     0% |            n/a |
| Social feed                        | DB    |  19.81 |  19.00 |  25.32 |  29.75 |  29.78 |  50.5 |     0% |            n/a |
| Analytics summary                  | DB    |  11.61 |  10.54 |  17.08 |  19.98 |  21.16 |  86.1 |     0% |            n/a |
| Recommendations                    | DB    |  19.84 |  19.50 |  22.67 |  25.64 |  27.54 |  50.4 |     0% |            n/a |

### 2.2 Controlled concurrency 4

| Scenario              | Avg ms | P50 ms | P95 ms |  P99 ms |  Max ms |    RPS | Errors |
| --------------------- | -----: | -----: | -----: | ------: | ------: | -----: | -----: |
| Game search, uncached |   4.17 |   3.60 |   9.54 |   10.92 |   12.01 |  942.4 |     0% |
| Game search, cached   |   2.82 |   2.71 |   4.43 |    4.95 |    5.04 | 1394.9 |     0% |
| Game detail, cached   |   2.60 |   2.58 |   3.47 |    3.70 |    3.94 | 1522.8 |     0% |
| Library retrieval     |  20.51 |  19.70 |  25.21 |   27.63 |   28.89 |  192.8 |     0% |
| Review retrieval      |  52.45 |  49.84 |  68.29 |   83.50 |   83.92 |   75.6 |     0% |
| Social feed           |  31.25 |  30.28 |  38.05 |   44.27 |   45.26 |  126.7 |     0% |
| Analytics summary     |  53.29 |  11.97 |  14.95 | 2064.01 | 2065.33 |   48.4 |     0% |
| Recommendations       |  34.08 |  32.80 |  41.91 |   48.17 |   52.97 |  116.0 |     0% |

A second concurrency-4 run immediately after produced **no outlier**: analytics summary avg 21.41 ms, P50 20.95, P95 27.21, P99 27.79, max 29.65, 0% errors; other scenarios were within ~10–30% of the first run (library 20.99 avg, reviews 51.85, feed 31.92, recommendations 33.97).

### 2.3 Earlier sequential run (50 samples, no warm-up; kept for comparison)

| Scenario             | Avg ms | P50 ms | P95 ms |  P99 ms |
| -------------------- | -----: | -----: | -----: | ------: |
| Game search uncached |   5.08 |   3.44 |   7.72 |   58.08 |
| Game search cached   |   2.30 |   2.24 |   3.36 |    3.76 |
| Game detail cached   |   1.95 |   1.94 |   2.77 |    2.97 |
| Library              |  14.96 |  13.96 |  20.02 |   41.04 |
| Reviews              |  41.75 |  35.01 |  41.84 |  333.82 |
| Feed                 |  26.32 |  24.73 |  37.14 |   39.51 |
| Analytics            |  56.76 |  13.19 |  24.95 | 2112.34 |
| Recommendations      |  24.21 |  23.45 |  26.13 |   47.06 |

## 3. Investigation of the 2.11-second analytics outlier

What was observed:

1. In the first sequential run (50 samples, no warm-up), analytics summary had one ~2.11 s sample against a 13.19 ms median (P99 uses the 50th/50th order statistic → second slowest value was 2112 ms).
2. With 10 warm-up requests and 100 samples at concurrency 1, the outlier **did not appear**: avg 11.61 ms, P99 19.98 ms, max 21.16 ms.
3. At concurrency 4 (first run), analytics again showed one ~2.07 s sample (P50 11.97 ms, P95 14.95 ms, max 2065.33 ms, 0% errors).
4. Repeating concurrency 4 immediately after gave analytics avg 21.41 ms, P99 27.79 ms, max 29.65 ms, no outlier.

Interpretation (honest, not proven):

- The outlier is intermittent and tied to process/DB conditions rather than normal query cost. The median stays ~10–21 ms across all runs.
- Analytics summary issues 9 parallel aggregate queries plus 2 follow-up lookups (`analytics/routes.ts`). Prisma uses an internal connection pool; under concurrent requests these queries contend with each other and other scenarios. A single 2 s stall with zero request errors and normal medians points to event-loop/GC, connection-pool wait, or PostgreSQL background activity rather than a bad plan. No slow-query log or error was recorded; the API log only shows the startup line.
- Because it reproduces once in 3 measured passes (and zero times in the warmed sequential pass), it cannot be claimed as a stable P99 or dismissed as impossible.
- First responses after API start were subject to JIT/connection warm-up; warm-up removed the outlier in the sequential pass but not in the first concurrent pass.

Improvement options (not yet measured):

1. Reduce analytics queries: combine counts with a single conditional aggregation, fetch genre/platform/game names with joins, or cache the summary for a short TTL keyed by user + rolling window.
2. Materialize daily aggregates per user in the worker (`analytics-aggregate` job currently only counts global rows) and query that small table.
3. Set explicit Prisma connection pool size and compare concurrency 4/8 with `pg_stat_statements` and slow-query logging enabled to locate the stall.
4. Capture Node event-loop delay (`perf_hooks.monitorEventLoopDelay`) and GC traces during the benchmark.

Until one of those is measured, report the analytics result as: **typical local median 10–21 ms, with an intermittent ~2.1 s max observed under concurrency and in an unwarmed run**.

## 4. Database query plans (EXPLAIN ANALYZE, `gamelog_bench`)

- **Library page**: before `LibraryEntry_userId_updatedAt_idx`: Index Scan using unique key + Sort, 0.176 ms (20 rows). After: backward index scan, 0.206 ms. Difference is noise at 20 rows; the index removes full-library sorting as rows grow and was kept for that reason.
- **Review list**: `Review_gameId_createdAt_idx` backward scan, 0.108 ms (2 rows); no new index needed.
- **Activity feed**: existing `(userId, createdAt, id)` index, bitmap index scans per followee, 0.529 ms (20 loops). A trial `(userId, visibility, createdAt, id)` index changed the plan to a Seq Scan on 5,000 rows and made it worse (2.176 ms), so migration `drop_unused_activity_index` removed it.

## 5. Recommendation evaluation (SYNTHETIC, deterministic)

Dataset: 30 users, 80 games, 70/30 chronological split, seed 20261230. Baseline fix: popularity now counts **training interactions only** (previously it counted held-out interactions too). Verified output after the fix:

| Metric @10         | GameLog engine | Popularity baseline |
| ------------------ | -------------: | ------------------: |
| Precision@10       |         0.1867 |              0.0633 |
| Recall@10          |         0.5028 |              0.1639 |
| NDCG@10            |         0.4019 |              0.1339 |
| Catalogue coverage |         0.9500 |              0.1875 |

An earlier report listed baseline 0.0933 / 0.2511 / 0.1775 / 0.1875; those came from the leaky all-interactions baseline and are superseded. The engine numbers are unchanged. Re-run: `pnpm --filter @gamelog/api exec tsx scripts/evaluate-recommendations.ts`. This is not real-user evaluation.

## 6. What these numbers do not show

- No k6/Artillery VU ramp (k6 not installed); controlled concurrency is limited to the Node fetch runner.
- No real RAWG latency or quota behavior (fixture provider).
- No production hardware sizing, CPU pinning, or network delay.
- Synthetic data only; do not carry numbers forward as production targets.

## 7. Scaling discussion (hypothetical, not measured)

| Scale | Expected bottleneck                                                  | Change                                                                                                                                                                         |
| ----- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1k    | None visible                                                         | Current single API + Postgres + optional Redis.                                                                                                                                |
| 10k   | API CPU, feed/recommendation queries, image bandwidth, email latency | 2+ API replicas behind LB; Redis Socket.IO adapter; shared rate-limit store; Cloudinary/S3; PgBouncer/Neon pooler; queue monitoring.                                           |
| 100k  | DB write contention, feed fan-out, analytics cost                    | Read replica for analytics/feeds; hybrid feed; batched counters for likes; pre-aggregated analytics; partition ActivityEvent/Notification by time; dedicated worker pool; CDN. |
| 1M    | Primary write saturation, storage, training cost, hotspots           | Shard/partition hot tables; dedicated search; CDC to warehouse; precomputed recommendation batches; multi-region replicas; edge cache; autoscaled workers.                     |

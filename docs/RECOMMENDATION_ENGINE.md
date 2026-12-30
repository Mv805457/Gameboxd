# Recommendation Engine

Code: `apps/api/src/recommendations/engine.ts`, `collaborative.ts`, `evaluation.ts`, `routes.ts`. Script: `apps/api/scripts/evaluate-recommendations.ts`. Tests: `apps/api/src/recommendations/engine.test.ts`, `collaborative.test.ts`, plus API integration tests in `app.integration.test.ts`.

All evaluation numbers below are from a **deterministic synthetic dataset**, not real GameLog users. Never present them as real-user quality.

## 1. Signals

Evidence games are the viewer's library entries that are favorites or have `ratingHalf >= 7` (half-star scale 1–10), taking up to 5 for detail hydration in the route.

Each evidence game contributes:

- weight `w = max(0, ratingHalf / 10 - 0.3) + (favorite ? 1 : 0)`; games with `ratingHalf` 1 or 2 and no favorite get weight 0 and are skipped.
- features from its genres (`genre:<slug>`, weight 1.0), tags (`tag:<slug>`, 0.6), platforms (`platform:<lowercased>`, 0.7), developers (`developer:<lowercased>`, 0.5), multiplied by `w`.

Profile favorites add `genre:<slug>` with weight 1.2 and `platform:<lowercased>` with weight 0.8.

Collaborative signal (`collaborative.ts`):

1. Find up to 100 liked games (favorite or `ratingHalf >= 7`) for the viewer.
2. Find up to 50 distinct non-suspended, public, non-blocked users who also liked at least one of those games.
3. Require at least 2 neighbours; otherwise return an empty map (cold-start safety).
4. Count liked games (not excluded library games) across those neighbours, up to 2000 rows; normalize `count / maxCount` to 0..1.

## 2. Scoring and ranking

- Game vector `g` is a sparse `Map<feature, weight>`.
- User preference vector `u` is the sum of weighted evidence features plus profile favorites.
- Cosine similarity: `cos(u, g) = (u · g) / (||u|| ||g||)`, returning 0 if either norm is 0.
- Hybrid score: `score = 0.85 * cos(u, g) + 0.15 * collaborative(rawgId)`.
- Library games are excluded before scoring.
- Diversity re-ranking: greedily select the highest adjusted score, where `adjusted = score - 0.12 * genresSeen[primaryGenre]`; primary genre is the first genre slug or `unknown`. Ties keep original candidate order.
- Return at most `limit` (12 in the route) with score rounded to 6 decimals.

## 3. Explanations

Explanations are derived only from matched features, sorted by contribution `u[f] * g[f]`, and at most three signals are kept:

- genre matched from evidence → "Because you enjoyed <Game>."
- genre matched only from profile favorites → "Based on your interest in <Genre> games."
- tag → "Matches your interest in <tag with dashes replaced> games."
- platform → "Because you play on <platform>."
- developer → "From <developer>, a studio in your library."
- no feature match but collaborative boost > 0 → "Players with similar taste also liked this."
- otherwise fallback: with preferences → "Popular on RAWG; no strong match with your signals yet."; without preferences → "Popular on RAWG; add ratings or favorites for more tailored suggestions."

## 4. Synthetic evaluation

Dataset: 30 synthetic users with latent genre/platform preferences, 80 synthetic games (1–2 genres, optional tags, one platform, one developer), 8–15 liked interactions per user. Chronological 70% train / 30% held-out split per user. Popularity baseline counts **training interactions only** (fixed to remove held-out leakage) and excludes each user's training games.

Metrics at K = 10 (re-verified after the baseline fix):

| Metric @10         | GameLog engine | Popularity baseline (training-only counts) |
| ------------------ | -------------: | -----------------------------------------: |
| Precision@10       |         0.1867 |                                     0.0633 |
| Recall@10          |         0.5028 |                                     0.1639 |
| NDCG@10            |         0.4019 |                                     0.1339 |
| Catalogue coverage |         0.9500 |                                     0.1875 |

Definitions (`evaluation.ts`): `precision@K = hits/K`; `recall@K = hits/|relevant|`; `NDCG@K = DCG/IDCG` with binary relevance and `1/log2(rank+1)`; coverage = distinct recommended games / catalogue size. Edge cases (K ≤ 0, empty relevant set, zero catalogue) return 0.

Note: an earlier baseline used all interactions (including held-out) for popularity counts and reported 0.0933 / 0.2511 / 0.1775. That optimistic baseline was replaced; the numbers above are the current verified output of `pnpm --filter @gamelog/api exec tsx scripts/evaluate-recommendations.ts`.

## 5. API response

`GET /api/v1/recommendations` returns `items` (`game`, `score`, `explanation`, `signals`), `personalized` (at least one evidence game has genres), `evidenceGames`, `coldStart` (no evidence and no profile favorite genres), and `collaborativeSignals` (number of scored games with collaborative signal).

## 6. Limitations

- Evaluation is synthetic and small; no real-user A/B test or offline metrics on production interactions exist.
- Content vectors use only catalogue metadata; no playtime or recency weighting beyond library order for evidence selection.
- Collaborative signal is user-based co-occurrence, not matrix factorization; it is intentionally gated to avoid noise for small graphs.
- Candidate pool comes from one RAWG page (`page_size=40`, ordering `-added`); larger catalogues need paged/embedded retrieval.
- Recommendations are computed at request time; the worker's `recommendations-generated` job currently only counts active preference rows and does not persist recommendations.
- No diversity by platform/developer beyond the primary-genre penalty.

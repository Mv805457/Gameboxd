# Recommendation engine — initial content-based implementation

The implementation in `apps/api/src/recommendations` uses **real signals from the current user's library** and current RAWG responses. It selects up to five recently updated favorites or games rated at least 3.5/5. Their genre metadata is requested from RAWG at recommendation time; it is not added to a new persistent recommendation cache. Candidates come from the first page ordered by RAWG's `added` field. Every game already in the user's library is excluded. The algorithm is limited by this small candidate set and can make several provider requests per refresh.

For each evidence game, the weight is `ratingHalf / 10 + 1` if marked favorite (the favorite term is zero otherwise). Each genre in that game receives that weight. A candidate has a binary genre vector. Cosine similarity is:

```text
cosine(u, g) = dot(u, g) / (||u|| × ||g||)
```

Zero vectors get score zero. Ranking greedily subtracts `0.08` for each already-selected game with the same first genre, a simple diversity penalty. A matching candidate can say “Because you enjoyed [game]” only when the user actually rated that game at least 3.5 stars or marked it as a favorite and the genres overlap. Without usable evidence, results are labeled popular on RAWG rather than personalized. External ratings are not presented as GameLog community ratings.

`evaluation.ts` implements Precision@K, Recall@K, NDCG@K and catalog coverage. Run `pnpm --filter @gamelog/api recommendations:evaluate` to exercise a tiny, explicitly synthetic leave-last-interaction-out split: the held-out interaction is excluded from each preference vector. This verifies the mechanics only; it is not evidence of quality for real users. A proper offline evaluation with enough real, consented interaction data has **not** been performed. Future work includes time-based splits without leakage, tags/platforms/developers, larger candidate retrieval, cold-start preferences, caching only if provider terms permit it, bias analysis and user feedback.

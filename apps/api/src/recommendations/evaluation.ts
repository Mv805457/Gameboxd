export function precisionAtK(recommended: number[], relevant: Set<number>, k: number): number {
  if (k <= 0) return 0;
  return recommended.slice(0, k).filter((id) => relevant.has(id)).length / k;
}
export function recallAtK(recommended: number[], relevant: Set<number>, k: number): number {
  if (!relevant.size || k <= 0) return 0;
  return recommended.slice(0, k).filter((id) => relevant.has(id)).length / relevant.size;
}
export function ndcgAtK(recommended: number[], relevant: Set<number>, k: number): number {
  if (!relevant.size || k <= 0) return 0;
  const dcg = recommended
    .slice(0, k)
    .reduce((sum, id, index) => sum + (relevant.has(id) ? 1 / Math.log2(index + 2) : 0), 0);
  const ideal = Array.from(
    { length: Math.min(k, relevant.size) },
    (_, index) => 1 / Math.log2(index + 2),
  ).reduce((a, b) => a + b, 0);
  return ideal ? dcg / ideal : 0;
}
export function catalogCoverage(recommendations: number[][], catalogSize: number): number {
  return catalogSize > 0 ? new Set(recommendations.flat()).size / catalogSize : 0;
}

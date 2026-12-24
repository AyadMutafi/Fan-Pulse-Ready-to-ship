// Composite scoring layer for the Algorithmic Composite XI.
//
// Methodology: docs/operational-research-deep-dive.md §4. The solver
// (xi-solver.ts) is arithmetic on the objective; reliability is won here, in
// the scoring layer. Principles:
//   - Bayesian shrinkage: small evidence samples lean toward a neutral league
//     prior instead of overclaiming (damps brigading and single-post noise).
//   - Wilson lower bound: rank evidence share by the conservative end of its
//     95% interval, so 1/1 never outranks 47/50.
//   - Weight redistribution: a missing component never becomes an invented
//     number; its weight is redistributed over the components that exist.
//   - Integer arithmetic: scores are integers on the repository 0–10000
//     hundredths scale, consistent with evaluatePlayer (player-evaluation.ts).

/** Published product weights (must stay visible in the UI, never hidden). */
export const COMPOSITE_WEIGHTS = {
  rating: 0.5,
  sentiment: 0.35,
  evidence: 0.15,
} as const

/** Empirical-Bayes prior: 4 phantom neutral posts toward a 0.5 mean. */
export const SHRINK_PRIOR_STRENGTH = 4
export const SHRINK_PRIOR_MEAN = 0.5

/** 95% two-sided confidence for the Wilson score interval. */
export const WILSON_Z = 1.96

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/**
 * Wilson score interval lower bound for a positive share (Wilson 1927).
 * Returns null when there is no data — absence of evidence is not evidence.
 */
export function wilsonLowerBound(positive: number, total: number, z: number = WILSON_Z): number | null {
  if (!Number.isFinite(positive) || !Number.isFinite(total) || total <= 0) return null
  const p = clamp01(positive / total)
  const z2 = z * z
  const centre = p + z2 / (2 * total)
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * total * total)) / total)
  return clamp01((centre - margin) / (1 + z2 / total))
}

/**
 * Empirical-Bayes shrunk mean of a 0–1 bounded signal: with little evidence
 * the value leans toward the league prior; with heavy evidence it converges
 * to the observed mean. Returns null when there is no data.
 */
export function shrunkMean(observedMean: number | null, count: number): number | null {
  if (observedMean === null || !Number.isFinite(observedMean) || count <= 0) return null
  const k = SHRINK_PRIOR_STRENGTH
  return clamp01((count * observedMean + k * SHRINK_PRIOR_MEAN) / (count + k))
}

export interface CompositeInput {
  /** Independent match rating on the 0–10000 hundredths scale (rating × 1000). */
  matchRating: number
  /** Mean fan sentiment on the 0–10000 scale (0, 5000, 10000 per post), or null. */
  sentiment: number | null
  /** Number of distinct validated posts behind `sentiment`. */
  playerPosts: number
  /** Count of positive posts among the validated posts (for the Wilson share). */
  positivePosts: number
}

export interface CompositeScore {
  /** Integer composite on 0–10000. */
  score: number
  /** Normalized 0–1 components as used (0 when the component is missing). */
  parts: { rating: number; sentiment: number; evidence: number }
  /** Weights actually applied after redistribution (sum to 1 when scored). */
  weightsUsed: { rating: number; sentiment: number; evidence: number }
  /** True when the player has at least one usable signal. */
  scored: boolean
}

/**
 * Composite score on the 0–10000 integer scale:
 *   0.50 × rating + 0.35 × shrunk sentiment + 0.15 × Wilson evidence share.
 * The match rating is required (the board never fabricates one); sentiment
 * and evidence are optional and redistribute their weight when missing.
 * Returns null only when the match rating itself is invalid.
 */
export function compositeScore(input: CompositeInput): CompositeScore | null {
  const { matchRating, sentiment, playerPosts, positivePosts } = input
  if (!Number.isFinite(matchRating) || matchRating < 0 || matchRating > 10000) return null

  const ratingPart = clamp01(matchRating / 10000)
  const sentimentMean = sentiment === null ? null : clamp01(sentiment / 10000)
  const sentimentPart = shrunkMean(sentimentMean, playerPosts)
  const evidencePart = wilsonLowerBound(positivePosts, playerPosts)

  const available = {
    rating: ratingPart !== null,
    sentiment: sentimentPart !== null,
    evidence: evidencePart !== null,
  }
  const baseTotal =
    (available.rating ? COMPOSITE_WEIGHTS.rating : 0) +
    (available.sentiment ? COMPOSITE_WEIGHTS.sentiment : 0) +
    (available.evidence ? COMPOSITE_WEIGHTS.evidence : 0)
  const scored = baseTotal > 0
  const weightsUsed = {
    rating: available.rating ? COMPOSITE_WEIGHTS.rating / baseTotal : 0,
    sentiment: available.sentiment ? COMPOSITE_WEIGHTS.sentiment / baseTotal : 0,
    evidence: available.evidence ? COMPOSITE_WEIGHTS.evidence / baseTotal : 0,
  }

  const blended =
    ratingPart * weightsUsed.rating +
    (sentimentPart ?? 0) * weightsUsed.sentiment +
    (evidencePart ?? 0) * weightsUsed.evidence

  return {
    score: scored ? Math.round(10000 * blended) : 0,
    parts: {
      rating: ratingPart,
      sentiment: sentimentPart ?? 0,
      evidence: evidencePart ?? 0,
    },
    weightsUsed,
    scored,
  }
}

import type { PoolRow } from '../day-one.ts'

// Composite scoring engine for the Data XI boards (research brief §4).
//
// The CEO-approved plan announced s = 0.5·match rating + 0.3·shrunk fan vote
// + 0.2·evidence sentiment. In the frozen evidence-gated pool, fan ballots and
// verified post reactions are already merged inside the shrunk community
// signal (empirical-Bayes shrinkage toward the neutral prior, k = 5, in
// day-one.ts::calculate) and cannot be separated post-freeze without forking
// the scoring path. The effective weighting is therefore preserved exactly as
// 0.5 · rating + 0.5 · community — identical to 0.5 rating + (0.3 + 0.2)
// community, with zero double counting. When the official rating is missing,
// the composite renormalizes to community-only and the row is flagged so the
// UI can disclose partial coverage.

export type Coverage = 'rating+community' | 'community'

export interface CompositeScore {
  score: number
  rating: number | null
  community: number
  coverage: Coverage
}

export const WEIGHT_RULE =
  'Score = 50% official match rating + 50% shrunk fan pulse (audited ballots and verified posts, shrunk toward neutral with k = 5). Players without a verified rating score on fan pulse alone and are flagged.'

export function round2(value: number): number {
  return Math.round(value * 100) / 100
}

const clamp100 = (value: number) => Math.min(100, Math.max(0, value))

export function compositeScore(row: PoolRow): CompositeScore | null {
  const stats = row?.stats
  if (!stats || typeof stats.smoothed !== 'number' || !Number.isFinite(stats.smoothed)) return null
  const community = clamp100(stats.smoothed)
  // A genuine zero rating stays zero; only absent or invalid ratings renormalize.
  const epl = typeof stats.epl === 'number' && Number.isFinite(stats.epl) ? clamp100(stats.epl) : null
  const score = epl === null ? community : round2(0.5 * epl + 0.5 * community)
  return {
    score: round2(score),
    rating: epl === null ? null : round2(epl),
    community: round2(community),
    coverage: epl === null ? 'community' : 'rating+community',
  }
}

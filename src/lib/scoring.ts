// Decision-science scoring for the dual Top-5 boards — whitepaper §3 (rev 2).
// Pure, deterministic functions: identical inputs give byte-identical outputs;
// nothing here reads the clock, the network, or mutable state. The constants
// below are frozen policy (whitepaper Eq. 1–3 and Table 1) and are never
// tuned after a gameweek's results are known.
import type { PoolRow } from './day-one.ts'

/**
 * Frozen composite weights (whitepaper rev 2, Eq. 1 / Table 1). Fan sentiment
 * carries the largest weight by executive policy: the community voice is the
 * platform's primary signal; rating and evidence act as stabilizers on it.
 */
export const PUBLISHED_WEIGHTS = { rating: 0.3, sentiment: 0.5, evidence: 0.2 } as const

/** Empirical-Bayes pseudo-observation count κ for sentiment shrinkage (Eq. 2). */
export const SHRINKAGE_KAPPA = 30

/** Wilson score interval z for 95% two-sided coverage (Eq. 3). */
export const WILSON_Z = 1.96

export type ComponentName = keyof typeof PUBLISHED_WEIGHTS

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/**
 * Eq. 2 — shrink a raw [0,1] sentiment measured over n evidence items toward
 * the prior mean. FanPulse publishes no position-level prior yet, so callers
 * use the neutral prior 0.5, exactly as the whitepaper prescribes where no
 * position prior is defined.
 */
export function shrink(raw: number, n: number, prior = 0.5, kappa = SHRINKAGE_KAPPA): number {
  if (!Number.isFinite(raw) || !Number.isFinite(n) || !Number.isFinite(prior) || n < 0)
    return clamp01(prior)
  const weight = n / (n + kappa)
  return weight * clamp01(raw) + (1 - weight) * clamp01(prior)
}

/**
 * Eq. 3 — Wilson score interval lower bound for a supportive proportion over
 * n items: the conservative, near-worst-case view of the evidence. Three
 * supportive items out of three still yield a modest bound; the same
 * proportion over fifty items yields a much larger one.
 */
export function wilsonLower(pHat: number, n: number, z = WILSON_Z): number {
  if (!Number.isFinite(pHat) || !Number.isFinite(n) || n <= 0) return 0
  const p = clamp01(pHat)
  const z2 = z * z
  const centre = p + z2 / (2 * n)
  const spread = z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))
  return clamp01((centre - spread) / (1 + z2 / n))
}

export interface BoardComponents {
  /** v̂ — raw crowd stance over the gameweek's evidence items, on [0,1]. */
  rawSentiment: number
  /** ṽ — empirical-Bayes shrunk sentiment (Eq. 2), on [0,1]. */
  sentiment: number
  /** ẽ — Wilson lower bound of supportive reactions (Eq. 3), on [0,1]. */
  evidence: number
  /** r — provider match rating normalized to [0,1]; null when missing (never imputed). */
  rating: number | null
  /** n — evidence items behind the sentiment and evidence components. */
  reactions: number
}

export interface ScoredRow extends BoardComponents {
  playerId: string
  playerName: string
  teamCode: string
  position: string
  /** s — composite score (Eq. 1) on [0,1]. */
  composite: number
  /** True when a missing match rating forced weight renormalization (disclosed, never imputed). */
  renormalized: boolean
  evidenceUrl: string
  quote: string | undefined
}

/** Map one evidence-gated pool row (day-one `buildPool`) onto §3 components.
 * Raw sentiment is (P − N)/n mapped to [0,1] — `calculate()`'s `raw` before
 * smoothing — so the boards layer owns all shrinkage per Eq. 2, and evidence
 * is the Wilson lower bound of the supportive proportion (P/n). */
export function boardComponents(row: PoolRow): BoardComponents {
  const stats = row.stats
  const reactions = stats.T
  const rawSentiment = reactions > 0 ? clamp01(stats.raw / 100) : 0.5
  return {
    rawSentiment,
    sentiment: shrink(rawSentiment, reactions, 0.5),
    evidence: wilsonLower(reactions > 0 ? stats.P / reactions : 0, reactions),
    rating: stats.epl === null ? null : clamp01(stats.epl / 100),
    reactions,
  }
}

/**
 * Eq. 1 — composite score on [0,1]. A missing component is never imputed: the
 * published weights of the present components are renormalized and the
 * omission is disclosed in the UI (`renormalized`).
 */
export function compositeScore(parts: Pick<BoardComponents, 'sentiment' | 'evidence' | 'rating'>): {
  composite: number
  renormalized: boolean
} {
  const present: { name: ComponentName; value: number }[] = []
  if (Number.isFinite(parts.sentiment)) present.push({ name: 'sentiment', value: clamp01(parts.sentiment) })
  if (Number.isFinite(parts.evidence)) present.push({ name: 'evidence', value: clamp01(parts.evidence) })
  if (parts.rating !== null && Number.isFinite(parts.rating))
    present.push({ name: 'rating', value: clamp01(parts.rating) })
  const weight = present.reduce((sum, part) => sum + PUBLISHED_WEIGHTS[part.name], 0)
  const total = present.reduce((sum, part) => sum + PUBLISHED_WEIGHTS[part.name] * part.value, 0)
  if (weight <= 0) return { composite: 0, renormalized: true }
  return { composite: total / weight, renormalized: !present.some((part) => part.name === 'rating') }
}

export function scoreRow(row: PoolRow): ScoredRow {
  const components = boardComponents(row)
  const { composite, renormalized } = compositeScore(components)
  return {
    playerId: row.playerId,
    playerName: row.playerName,
    teamCode: row.teamCode,
    position: row.position,
    ...components,
    composite,
    renormalized,
    evidenceUrl: row.evidenceUrl,
    quote: row.quote,
  }
}

/**
 * Total lexicographic tie-break, shared by both boards: metric descending,
 * then evidence volume descending, then stable player ID ascending. The pool
 * snapshot carries no minutes, so the evidence count is the volume proxy; the
 * ID key follows the day-one convention. The order is independent of input
 * enumeration order and therefore byte-identical across runs and machines.
 */
function tieBreak(metric: (row: ScoredRow) => number) {
  return (a: ScoredRow, b: ScoredRow): number =>
    metric(b) - metric(a) ||
    b.reactions - a.reactions ||
    (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0)
}

export const BOARD_SIZE = 5

export interface TopBoards {
  /** Most Hyped — composite score (Eq. 1) under crowd-primary weights. */
  hyped: (ScoredRow & { rank: number })[]
  /** Most Trusted — Wilson lower bound (Eq. 3) of supportive reactions. */
  trusted: (ScoredRow & { rank: number })[]
}

/** Dual Top-5 boards over the shared evidence-gated pool. Both boards use the
 * same tie-break family, so outputs are deterministic and explainable. */
export function buildTopBoards(pool: readonly PoolRow[]): TopBoards {
  const rows = pool.map(scoreRow)
  const withRanks = (list: ScoredRow[]) => list.map((row, index) => ({ ...row, rank: index + 1 }))
  return {
    hyped: withRanks([...rows].sort(tieBreak((row) => row.composite)).slice(0, BOARD_SIZE)),
    trusted: withRanks([...rows].sort(tieBreak((row) => row.evidence)).slice(0, BOARD_SIZE)),
  }
}

/** Published scoring policy surfaced verbatim in the UI weights panel. */
export const BOARD_POLICY = {
  weights: PUBLISHED_WEIGHTS,
  kappa: SHRINKAGE_KAPPA,
  z: WILSON_Z,
  composite:
    's = 0.30 × match rating + 0.50 × fan sentiment (shrunk toward 0.5 with κ = 30) + 0.20 × evidence (Wilson lower bound, z = 1.96). Weights are frozen before the gameweek and never tuned after results.',
  trusted:
    'Most Trusted ranks by the Wilson lower bound of supportive reactions: the same approval over more evidence ranks higher, so a loud minority cannot impersonate a consensus.',
  missingRating:
    'When a player has no provider match rating, the rating term is never imputed — the remaining published weights are renormalized and the row is marked.',
} as const

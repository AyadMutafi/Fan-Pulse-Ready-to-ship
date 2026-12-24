// Orchestration for the Algorithmic Composite XI — the OR board described in
// docs/operational-research-deep-dive.md. This board is separate from and
// additional to the fan-driven boards: it never overwrites the Fan XI, never
// feeds evaluatePlayer or cumulative standings, and never invents sentiment,
// quotes or URLs. Everything it renders is recomputable from the reviewed
// pool (pilot-assessments.ts) and the published policy below.

import { compositeRowsForWeek, type CompositeRow } from './pilot-assessments.ts'
import { compositeScore, type CompositeScore } from './composite-score.ts'
import {
  solveXIWithFallback,
  type SolveResult,
  type SolverCandidate,
  type XIPosition,
} from './xi-solver.ts'

/** Published product policy: classic TOTW flexibility, club diversity cap 2. */
export const COMPOSITE_QUOTAS: Record<XIPosition, { min: number; max: number }> = {
  GK: { min: 1, max: 1 },
  DF: { min: 3, max: 5 },
  MF: { min: 2, max: 5 },
  FW: { min: 1, max: 3 },
}
export const COMPOSITE_CLUB_CAP = 2
/** Starters only: a weekly performance requires a real run of minutes. */
export const MIN_MINUTES = 60

const POSITIONS: ReadonlySet<string> = new Set(['GK', 'DF', 'MF', 'FW'])

export interface CompositePlayer {
  playerId: string
  name: string
  clubCode: string
  position: string
  minutes: number
  /** Composite score on the 0–100 display scale. */
  composite: number
  /** Component contributions on the 0–100 scale. */
  parts: { rating: number; sentiment: number; evidence: number }
  weightsUsed: { rating: number; sentiment: number; evidence: number }
  playerPosts: number
  evidenceUrl: string
  postsUrl?: string
}

export interface CompositeNearMiss {
  id: string
  name: string
  clubCode: string
  position: string
  composite: number
  reason: string
  detail: string
}

export interface CompositeAudit {
  exact: boolean
  iterations: number
  solver: SolveResult['solver']
  cappedClubs: string[]
  capDropped: boolean
  totalScore: number
  /** True when the pool could not fill 11 slots — a disclosed partial XI. */
  partial: boolean
}

export interface CompositeBoard {
  matchweek: number
  poolSize: number
  eligibleSize: number
  formation: string
  players: CompositePlayer[]
  playerOfTheWeek: CompositePlayer | null
  topFive: CompositePlayer[]
  nearMisses: CompositeNearMiss[]
  audit: CompositeAudit
  /** Set when no board can be built — callers render this honestly. */
  reason?: string
}

const byComposite = (a: { score: CompositeScore }, b: { score: CompositeScore }): number =>
  b.score.score - a.score.score

function toPlayer(row: CompositeRow, score: CompositeScore): CompositePlayer {
  return {
    playerId: row.playerId,
    name: row.name,
    clubCode: row.clubCode,
    position: row.position,
    minutes: row.minutes,
    composite: score.score / 100,
    parts: {
      rating: score.parts.rating * 100,
      sentiment: score.parts.sentiment * 100,
      evidence: score.parts.evidence * 100,
    },
    weightsUsed: score.weightsUsed,
    playerPosts: row.playerPosts,
    evidenceUrl: row.evidenceUrl,
    postsUrl: row.postsUrl,
  }
}

/**
 * Build the labeled Composite XI board for a matchweek from the reviewed
 * pool. Returns a board with an honest `reason` when the pool cannot support
 * an XI; the caller must render that state, never a fabricated team.
 */
export function buildCompositeBoard(week: number): CompositeBoard {
  const rows = compositeRowsForWeek(week)
  const eligible = rows.filter(
    (row) => POSITIONS.has(row.position) && row.minutes >= MIN_MINUTES,
  )
  const scored = eligible
    .map((row) => ({
      row,
      score: compositeScore({
        matchRating: row.matchRating,
        sentiment: row.sentiment,
        playerPosts: row.playerPosts,
        positivePosts: row.positive,
      }),
    }))
    .filter((entry): entry is { row: CompositeRow; score: CompositeScore } => entry.score !== null && entry.score.scored)

  const emptyAudit: CompositeAudit = {
    exact: true,
    iterations: 0,
    solver: 'branch-and-bound',
    cappedClubs: [],
    capDropped: false,
    totalScore: 0,
    partial: false,
  }
  if (scored.length === 0) {
    return {
      matchweek: week,
      poolSize: rows.length,
      eligibleSize: eligible.length,
      formation: '',
      players: [],
      playerOfTheWeek: null,
      topFive: [],
      nearMisses: [],
      audit: emptyAudit,
      reason: 'No evidence-backed player pool for this matchweek.',
    }
  }

  const candidates: SolverCandidate[] = scored.map(({ row, score }) => ({
    id: row.playerId,
    name: row.name,
    clubCode: row.clubCode,
    position: row.position as XIPosition,
    score: score.score,
    minutes: row.minutes,
  }))
  const result = solveXIWithFallback(candidates, {
    quotas: COMPOSITE_QUOTAS,
    total: 11,
    maxPerClub: COMPOSITE_CLUB_CAP,
    direction: 'max',
  })

  if (!result.feasible) {
    return {
      matchweek: week,
      poolSize: rows.length,
      eligibleSize: eligible.length,
      formation: '',
      players: [],
      playerOfTheWeek: null,
      topFive: [],
      nearMisses: [],
      audit: {
        ...emptyAudit,
        exact: result.exact,
        iterations: result.iterations,
        solver: result.solver,
      },
      reason: 'Not enough eligible players to form a composite XI this week.',
    }
  }

  const meta = new Map(scored.map((entry) => [entry.row.playerId, entry] as const))
  const players = result.picks.map((pick) => {
    const entry = meta.get(pick.id)!
    return toPlayer(entry.row, entry.score)
  })
  const playerOfTheWeek = [...players].sort(
    (a, b) => b.composite - a.composite || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
  )[0] ?? null
  const topFive = [...scored]
    .sort(byComposite)
    .slice(0, 5)
    .map((entry) => toPlayer(entry.row, entry.score))
  const nearMisses: CompositeNearMiss[] = result.explanations.map((explanation) => {
    const entry = meta.get(explanation.id)
    return {
      id: explanation.id,
      name: explanation.name,
      clubCode: explanation.clubCode,
      position: explanation.position,
      composite: entry ? entry.score.score / 100 : 0,
      reason: explanation.reason,
      detail: explanation.detail,
    }
  })

  return {
    matchweek: week,
    poolSize: rows.length,
    eligibleSize: eligible.length,
    formation: result.formation,
    players,
    playerOfTheWeek,
    topFive,
    nearMisses,
    audit: {
      exact: result.exact,
      iterations: result.iterations,
      solver: result.solver,
      cappedClubs: result.cappedClubs,
      capDropped: result.capDropped,
      totalScore: result.totalScore,
      partial: players.length < 11,
    },
  }
}

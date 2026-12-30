// Client-side view contract for the dual Top-5 boards (/api/epl/boards).
// Values are supplied by the API — never computed, filled in, or imputed here.
import type { ScoredRow } from './scoring.ts'

/** One ranked row of a Top-5 board. */
export type BoardEntry = ScoredRow & { rank: number }

/** Published scoring policy, echoed by the API for the weights panel. */
export interface BoardsPolicy {
  weights: { rating: number; sentiment: number; evidence: number }
  kappa: number
  z: number
  composite: string
  trusted: string
  missingRating: string
}

export interface BoardsResponse {
  matchweek: number
  provisional: boolean
  publishedAt: string | null
  hyped: BoardEntry[]
  trusted: BoardEntry[]
  policy: BoardsPolicy
  history?: import("./board-history").BoardHistory
  awaiting?: boolean
  error?: string
}

export async function fetchBoards(week: number | null, signal: AbortSignal): Promise<BoardsResponse> {
  const res = await fetch(`/api/epl/boards?${week === null || week <= 0 ? 'latest=1' : `matchweek=${week}`}`, {
    signal,
  })
  if (!res.ok) throw new Error(`Boards request failed (${res.status})`)
  const payload: BoardsResponse = await res.json()
  if (payload.error) throw new Error(payload.error)
  return payload
}

/** Half-up rounding to one decimal for display only — ordering always uses exact values. */
export function displayScore(value: number): string {
  const bounded = Math.min(1, Math.max(0, value))
  return (Math.round(bounded * 1000 + Number.EPSILON) / 10).toFixed(1)
}

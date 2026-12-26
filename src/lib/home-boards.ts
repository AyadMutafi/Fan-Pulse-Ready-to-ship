import { buildTopBoards, BOARD_POLICY } from './scoring.ts'
import { evidencedRating } from './fan-rating.ts'
import type { PoolRow } from './day-one.ts'

export function homeBoards(pool: readonly PoolRow[]) {
  const { hyped, trusted } = buildTopBoards(pool)
  return {
    hyped: hyped.map((p) => ({ ...p, mood: evidencedRating(p.composite * 100, p.evidenceUrl) })),
    trusted: trusted.map((p) => ({ ...p, mood: evidencedRating(p.evidence * 100, p.evidenceUrl) })),
    policy: BOARD_POLICY,
  }
}
export type HomeBoards = ReturnType<typeof homeBoards> & {
  matchweek: number
  provisional: boolean
  awaiting: boolean
}

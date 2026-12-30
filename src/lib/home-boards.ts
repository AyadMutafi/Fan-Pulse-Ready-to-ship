import { buildTopBoards, BOARD_POLICY } from './scoring.ts'
import { observedMood } from './observed-mood.ts'
import type { PoolRow } from './day-one.ts'

export function homeBoards(pool: readonly PoolRow[]) {
  const { hyped, trusted } = buildTopBoards(pool)
  const byId = new Map(pool.map(row => [row.playerId, row.stats]))
  function display(p: (typeof hyped)[number]) {
    const stats = byId.get(p.playerId)
    return { ...p, mood: stats ? observedMood(stats, p.evidenceUrl) : null }
  }
  return {
    hyped: hyped.map(display),
    trusted: trusted.map(display),
    policy: BOARD_POLICY,
  }
}
export type HomeBoards = ReturnType<typeof homeBoards> & {
  pulse?: import("./global-pulse").GlobalPulse
  history?: import("./board-history").BoardHistory
  season?: ReturnType<typeof import("./season-ranking").seasonRanking>
  matchweek: number
  provisional: boolean
  choices?: import('./participation').PickRow[]
  awaiting: boolean
}

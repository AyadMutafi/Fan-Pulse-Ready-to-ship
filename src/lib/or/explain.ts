import type { PoolRow } from '../day-one.ts'
import { compositeScore } from './composite.ts'
import type { PositionCode, ScoredCandidate, SelectionResult, Side } from './selector.ts'

// Explanation module for the Data XI boards — the OR explainability toolkit
// adapted (research brief §5): swap margins per starter, near misses per
// position, fragility flags, constraint log and provenance. All figures are
// computed from the same canonical candidate order as the selector, so the
// numbers match the board exactly.

export const FRAGILE_MARGIN = 1.5
export const NEAR_MISSES_PER_POSITION = 3

export interface SwapRow {
  playerId: string
  playerName: string
  teamCode: string
  position: PositionCode
  score: number
  challengerName: string
  challengerScore: number
  margin: number
  capProtected: boolean
}

export interface NearMissRow {
  playerId: string
  playerName: string
  teamCode: string
  position: PositionCode
  score: number
  gap: number
  capBlocked: boolean
}

export interface SelectionExplanation {
  side: Side
  formationTotals: { label: string; total: number | null }[]
  counts: Record<PositionCode, number>
  clubCounts: { teamCode: string; count: number }[]
  poolSizes: Record<PositionCode, number>
  swaps: SwapRow[]
  fragile: SwapRow[]
  nearMisses: NearMissRow[]
  coverage: { ratingCommunity: number; communityOnly: number; total: number }
  method: string
  proven: boolean
  weightRule: string
}

function toCandidate(row: PoolRow): ScoredCandidate | null {
  const composite = compositeScore(row)
  if (!composite || !row.playerId || !row.playerName || !row.teamCode) return null
  return {
    playerId: row.playerId,
    playerName: row.playerName,
    teamCode: row.teamCode,
    position: row.position,
    score: composite.score,
    evidence: Array.isArray(row.links) ? row.links.length : 0,
    reactions: Number.isInteger(row.stats.T) ? row.stats.T : 0,
    coverage: composite.coverage,
  }
}

export function explainSelection(
  pool: readonly PoolRow[],
  selection: SelectionResult,
  weightRule: string,
): SelectionExplanation {
  const maximize = selection.side === 'best'
  const selectedIds = new Set(selection.players.map((player) => player.playerId))
  const starters: Record<PositionCode, ScoredCandidate[]> = { GK: [], DF: [], MF: [], FW: [] }
  const excluded: Record<PositionCode, ScoredCandidate[]> = { GK: [], DF: [], MF: [], FW: [] }
  for (const player of selection.players) {
    if (starters[player.position]) starters[player.position].push(player)
  }
  for (const row of pool) {
    if (selectedIds.has(row.playerId)) continue
    const candidate = toCandidate(row)
    if (candidate && excluded[candidate.position]) excluded[candidate.position].push(candidate)
  }

  const byObjective = (a: ScoredCandidate, b: ScoredCandidate) =>
    (maximize ? b.score - a.score : a.score - b.score) ||
    b.reactions - a.reactions ||
    (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0)

  // Swap margins: for every starter, the best same-position replacement that
  // was available and the objective gap it lost by. A negative margin can
  // only arise under a club cap — the challenger outscored the starter but
  // was blocked, so the starter is cap-protected rather than fragile.
  const blocked = (a: ScoredCandidate, b: ScoredCandidate) =>
    selection.clubCap !== null &&
    a.teamCode !== b.teamCode &&
    selection.players.filter((p) => p.teamCode === b.teamCode).length >= selection.clubCap
  const swaps: SwapRow[] = []
  for (const code of ['GK', 'DF', 'MF', 'FW'] as PositionCode[]) {
    const rivals = [...excluded[code]].sort(byObjective)
    if (!rivals.length) continue
    for (const starter of starters[code]) {
      const challenger = rivals.find((r) => !blocked(starter, r))
      if (!challenger) continue
      const margin = maximize ? starter.score - challenger.score : challenger.score - starter.score
      swaps.push({
        playerId: starter.playerId,
        playerName: starter.playerName,
        teamCode: starter.teamCode,
        position: code,
        score: starter.score,
        challengerName: challenger.playerName,
        challengerScore: challenger.score,
        margin,
        capProtected: blocked(starter, challenger),
      })
    }
  }
  swaps.sort((a, b) => a.margin - b.margin || a.playerName.localeCompare(b.playerName))
  const fragile = swaps.filter((row) => !row.capProtected && row.margin < FRAGILE_MARGIN)

  // Near misses: per position, the excluded candidates closest to the
  // marginal starter, with the distance to the board edge.
  const nearMisses: NearMissRow[] = []
  for (const code of ['GK', 'DF', 'MF', 'FW'] as PositionCode[]) {
    const group = starters[code]
    const rivals = [...excluded[code]].sort(byObjective)
    if (!group.length || !rivals.length) continue
    const marginal = maximize
      ? group.reduce((worst, player) => (player.score < worst.score ? player : worst), group[0])
      : group.reduce((worst, player) => (player.score > worst.score ? player : worst), group[0])
    for (const rival of rivals.slice(0, NEAR_MISSES_PER_POSITION)) {
      const gap = maximize ? marginal.score - rival.score : rival.score - marginal.score
      nearMisses.push({
        playerId: rival.playerId,
        playerName: rival.playerName,
        teamCode: rival.teamCode,
        position: code,
        score: rival.score,
        gap,
        capBlocked: blocked(marginal, rival),
      })
    }
  }

  const counts: Record<PositionCode, number> = { GK: 0, DF: 0, MF: 0, FW: 0 }
  const clubTally = new Map<string, number>()
  let ratingCommunity = 0
  let communityOnly = 0
  for (const player of selection.players) {
    if (counts[player.position] !== undefined) counts[player.position] += 1
    clubTally.set(player.teamCode, (clubTally.get(player.teamCode) ?? 0) + 1)
    if (player.coverage === 'rating+community') ratingCommunity += 1
    else communityOnly += 1
  }

  return {
    side: selection.side,
    formationTotals: selection.formationTotals,
    counts,
    clubCounts: [...clubTally.entries()]
      .map(([teamCode, count]) => ({ teamCode, count }))
      .sort((a, b) => b.count - a.count || a.teamCode.localeCompare(b.teamCode)),
    poolSizes: selection.poolSizes,
    swaps,
    fragile,
    nearMisses,
    coverage: { ratingCommunity, communityOnly, total: selection.players.length },
    method: selection.method,
    proven: selection.proven,
    weightRule,
  }
}

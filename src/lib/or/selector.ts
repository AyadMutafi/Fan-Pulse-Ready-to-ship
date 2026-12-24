import type { PoolRow } from '../day-one.ts'
import { compositeScore, round2, type Coverage } from './composite.ts'

// ILP selector for the Data XI boards (research brief §2–§3).
//
// Formulation: x_p in {0,1}; exactly 11 players, exactly 1 GK, 3–5 DF,
// 2–5 MF, 1–3 FW; maximize (best board) or minimize (flop board) the total
// composite score. The position ranges generate exactly seven formations,
// all enumerated.
//
// Default (no club cap): the ILP is solved exactly in closed form — for an
// additive objective with per-position cardinality constraints an optimal
// solution is prefix-optimal per position, so the exact answer is the best of
// the seven prefix selections. No solver dependency, proven optimality.
//
// Optional club cap (couples positions): node-bounded depth-first
// branch-and-bound with prefix-sum bounds per formation. A deterministic
// capped greedy provides the incumbent and doubles as the feasibility
// fallback. Provenance labels: exact (proven), bounded (budget reached),
// heuristic (greedy only).

export type Side = 'best' | 'flop'
export type SelectorMethod = 'exact' | 'bounded' | 'heuristic'
export type PositionCode = 'GK' | 'DF' | 'MF' | 'FW'

export interface FormationSpec {
  label: string
  d: number
  m: number
  f: number
}

export const FORMATIONS: readonly FormationSpec[] = [
  { label: '3-4-3', d: 3, m: 4, f: 3 },
  { label: '3-5-2', d: 3, m: 5, f: 2 },
  { label: '4-3-3', d: 4, m: 3, f: 3 },
  { label: '4-4-2', d: 4, m: 4, f: 2 },
  { label: '4-5-1', d: 4, m: 5, f: 1 },
  { label: '5-3-2', d: 5, m: 3, f: 2 },
  { label: '5-4-1', d: 5, m: 4, f: 1 },
]

export const DEFAULT_CLUB_CAP = 2

const DEFAULT_NODE_BUDGET = 200_000
const EPS = 1e-9

export interface ScoredCandidate {
  playerId: string
  playerName: string
  teamCode: string
  position: PositionCode
  score: number
  evidence: number
  reactions: number
  coverage: Coverage
}

export interface SelectionRow extends ScoredCandidate {
  order: number
}

export interface FormationTotal {
  label: string
  total: number | null
}

export interface SelectionResult {
  side: Side
  formation: string
  players: SelectionRow[]
  total: number
  method: SelectorMethod
  proven: boolean
  formationTotals: FormationTotal[]
  poolSizes: Record<PositionCode, number>
  clubCap: number | null
}

export interface SelectorOptions {
  side: Side
  clubCap?: number | null
  nodeBudget?: number
}

interface Slot {
  code: PositionCode
  count: number
  list: ScoredCandidate[]
  bounds: number[]
}

interface CappedOutcome {
  players: ScoredCandidate[]
  total: number
  viaGreedy: boolean
  completed: boolean
}

interface Attempt {
  spec: FormationSpec
  players: ScoredCandidate[]
  total: number
  viaGreedy: boolean
  completed: boolean
}

// Canonical per-player order: objective-first on score, then verified
// evidence count, then audited reaction count, then stable player ID.
// Identical pools therefore always produce identical boards.
function scoreCandidates(pool: readonly PoolRow[], side: Side): ScoredCandidate[] {
  const rows: ScoredCandidate[] = []
  for (const row of pool) {
    const composite = compositeScore(row)
    if (!composite || !row.playerId || !row.playerName || !row.teamCode) continue
    rows.push({
      playerId: row.playerId,
      playerName: row.playerName,
      teamCode: row.teamCode,
      position: row.position,
      score: composite.score,
      evidence: Array.isArray(row.links) ? row.links.length : 0,
      reactions: Number.isInteger(row.stats.T) ? row.stats.T : 0,
      coverage: composite.coverage,
    })
  }
  const direction = side === 'best' ? -1 : 1
  rows.sort(
    (a, b) =>
      direction * (a.score - b.score) ||
      b.evidence - a.evidence ||
      b.reactions - a.reactions ||
      (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0),
  )
  return rows
}

function groupByPosition(rows: readonly ScoredCandidate[]): Record<PositionCode, ScoredCandidate[]> {
  const grouped: Record<PositionCode, ScoredCandidate[]> = { GK: [], DF: [], MF: [], FW: [] }
  for (const row of rows) {
    if (grouped[row.position]) grouped[row.position].push(row)
  }
  return grouped
}

// Prefix sums of the canonical list: bounds[k] is the best achievable sum
// for k more picks from this position, ignoring coupling constraints.
function prefixBounds(list: readonly ScoredCandidate[]): number[] {
  const sums = [0]
  for (let i = 0; i < list.length; i++) sums.push(sums[i] + list[i].score)
  return sums
}

function greedyCapped(slots: readonly Slot[], cap: number): { players: ScoredCandidate[]; total: number } | null {
  const clubCount = new Map<string, number>()
  const players: ScoredCandidate[] = []
  let total = 0
  for (const slot of slots) {
    let chosen = 0
    for (const row of slot.list) {
      if (chosen >= slot.count) break
      const used = clubCount.get(row.teamCode) ?? 0
      if (used >= cap) continue
      clubCount.set(row.teamCode, used + 1)
      players.push(row)
      total += row.score
      chosen++
    }
    if (chosen < slot.count) return null
  }
  return { players, total }
}

function solveCappedFormation(slots: readonly Slot[], cap: number, maximize: boolean, budget: number): CappedOutcome | null {
  const incumbent = greedyCapped(slots, cap)
  if (!incumbent) return null
  let bestTotal = incumbent.total
  let bestPlayers = incumbent.players
  let viaGreedy = true
  let completed = true
  let nodes = 0
  const clubCount = new Map<string, number>()
  const pick: ScoredCandidate[] = []

  function dfs(slotIndex: number, chosen: number, sum: number, start: number): void {
    if (nodes >= budget) {
      completed = false
      return
    }
    nodes++
    const slot = slots[slotIndex]
    if (chosen >= slot.count) {
      if (slotIndex + 1 >= slots.length) {
        // Strict improvement only: canonical order keeps the first-found
        // board on ties, which keeps the output deterministic.
        if (maximize ? sum > bestTotal + EPS : sum < bestTotal - EPS) {
          bestTotal = sum
          bestPlayers = [...pick]
          viaGreedy = false
        }
        return
      }
      dfs(slotIndex + 1, 0, sum, 0)
      return
    }
    const remainingHere = slot.count - chosen
    if (slot.list.length - start < remainingHere) return
    let bound = sum + slot.bounds[Math.min(remainingHere, slot.list.length)]
    for (let i = slotIndex + 1; i < slots.length; i++) {
      bound += slots[i].bounds[Math.min(slots[i].count, slots[i].list.length)]
    }
    if (maximize ? bound <= bestTotal + EPS : bound >= bestTotal - EPS) return
    for (let i = start; i < slot.list.length; i++) {
      if (nodes >= budget) {
        completed = false
        return
      }
      const row = slot.list[i]
      if ((clubCount.get(row.teamCode) ?? 0) >= cap) continue
      if (slot.list.length - i < remainingHere) break
      clubCount.set(row.teamCode, (clubCount.get(row.teamCode) ?? 0) + 1)
      pick.push(row)
      dfs(slotIndex, chosen + 1, sum + row.score, i + 1)
      pick.pop()
      const used = (clubCount.get(row.teamCode) ?? 1) - 1
      if (used > 0) clubCount.set(row.teamCode, used)
      else clubCount.delete(row.teamCode)
    }
  }

  dfs(0, 0, 0, 0)
  return { players: bestPlayers, total: bestTotal, viaGreedy, completed: completed && nodes < budget }
}

export function selectDataXI(pool: readonly PoolRow[], options: SelectorOptions): SelectionResult | null {
  const side = options.side
  const maximize = side === 'best'
  const cap = options.clubCap ?? null
  const budget = options.nodeBudget ?? DEFAULT_NODE_BUDGET
  const grouped = groupByPosition(scoreCandidates(pool, side))
  const poolSizes: Record<PositionCode, number> = {
    GK: grouped.GK.length,
    DF: grouped.DF.length,
    MF: grouped.MF.length,
    FW: grouped.FW.length,
  }

  const attempts: Attempt[] = []
  const formationTotals: FormationTotal[] = []
  const perFormationBudget = Math.max(1_000, Math.floor(budget / FORMATIONS.length))

  for (const spec of FORMATIONS) {
    const slots: Slot[] = [
      { code: 'GK', count: 1, list: grouped.GK, bounds: prefixBounds(grouped.GK) },
      { code: 'DF', count: spec.d, list: grouped.DF, bounds: prefixBounds(grouped.DF) },
      { code: 'MF', count: spec.m, list: grouped.MF, bounds: prefixBounds(grouped.MF) },
      { code: 'FW', count: spec.f, list: grouped.FW, bounds: prefixBounds(grouped.FW) },
    ]
    if (slots.some(slot => slot.list.length < slot.count)) {
      formationTotals.push({ label: spec.label, total: null })
      continue
    }
    if (cap === null) {
      const players = slots.flatMap(slot => slot.list.slice(0, slot.count))
      const total = players.reduce((acc, player) => acc + player.score, 0)
      formationTotals.push({ label: spec.label, total: round2(total) })
      attempts.push({ spec, players, total, viaGreedy: false, completed: true })
    } else {
      const solved = solveCappedFormation(slots, cap, maximize, perFormationBudget)
      if (!solved) {
        formationTotals.push({ label: spec.label, total: null })
        continue
      }
      formationTotals.push({ label: spec.label, total: round2(solved.total) })
      attempts.push({ spec, players: solved.players, total: solved.total, viaGreedy: solved.viaGreedy, completed: solved.completed })
    }
  }

  if (!attempts.length) return null

  attempts.sort(
    (a, b) =>
      (maximize ? b.total - a.total : a.total - b.total) ||
      a.spec.d - b.spec.d ||
      a.spec.m - b.spec.m ||
      a.spec.f - b.spec.f,
  )
  const winner = attempts[0]
  // A completed branch-and-bound proves the incumbent optimal even when the
  // incumbent came from greedy; provenance only degrades on truncation.
  const method: SelectorMethod =
    cap === null
      ? 'exact'
      : attempts.every(attempt => attempt.completed)
        ? 'exact'
        : attempts.some(attempt => !attempt.viaGreedy)
          ? 'bounded'
          : 'heuristic'

  const players: SelectionRow[] = (['GK', 'DF', 'MF', 'FW'] as PositionCode[])
    .flatMap(code => winner.players.filter(player => player.position === code))
    .map((player, index) => ({ ...player, order: index }))

  return {
    side,
    formation: winner.spec.label,
    players,
    total: round2(winner.total),
    method,
    proven: method === 'exact',
    formationTotals,
    poolSizes,
    clubCap: cap,
  }
}

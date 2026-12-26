import type { PoolRow } from '../day-one.ts'
import { compositeScore, type Coverage } from './composite.ts'

export type Side = 'best' | 'flop'
export type SelectorMethod = 'exact'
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
  { label: '5-2-3', d: 5, m: 2, f: 3 },
  { label: '5-3-2', d: 5, m: 3, f: 2 },
  { label: '5-4-1', d: 5, m: 4, f: 1 },
]

export const DEFAULT_CLUB_CAP = 2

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

// Canonical per-player order: objective-first on score, then audited reaction count, then stable player ID.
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
      b.reactions - a.reactions ||
      (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0),
  )
  return rows
}

const positions: PositionCode[] = ['GK', 'DF', 'MF', 'FW']
type Plan = { players: ScoredCandidate[]; counts: number[]; total: number; volume: number; ids: string }

export function selectDataXI(pool: readonly PoolRow[], { side }: { side: Side }): SelectionResult | null {
  const rows = scoreCandidates(pool, side)
  if (!rows.length || new Set(rows.map((r) => r.playerId)).size !== rows.length) return null
  const poolSizes = { GK: 0, DF: 0, MF: 0, FW: 0 }
  for (const row of rows) poolSizes[row.position]++
  const common = { side, poolSizes, method: 'exact' as const, proven: true }
  if (side === 'flop')
    return {
      ...common,
      players: [{ ...rows[0], order: 0 }],
      formation: 'Individual',
      total: rows[0].score,
      formationTotals: [],
      clubCap: null,
    }

  // Process a whole club before discarding its count. For equal position
  // counts, future clubs have identical options, so retain the best prefix.
  const empty: Plan = { players: [], counts: [0, 0, 0, 0], total: 0, volume: 0, ids: '' }
  const better = (a: Plan, b?: Plan) =>
    !b ||
    a.total > b.total ||
    (a.total === b.total && (a.volume > b.volume || (a.volume === b.volume && a.ids < b.ids)))
  const clubs = new Map<string, ScoredCandidate[]>()
  for (const row of rows) {
    const list = clubs.get(row.teamCode) ?? []
    list.push(row)
    clubs.set(row.teamCode, list)
  }
  let states = new Map([['0,0,0,0', empty]])
  for (const club of [...clubs.keys()].sort()) {
    const layers = [states, new Map<string, Plan>(), new Map<string, Plan>()]
    for (const row of clubs.get(club)!) {
      const pos = positions.indexOf(row.position)
      for (let n = DEFAULT_CLUB_CAP; n > 0; n--) {
        for (const prev of layers[n - 1].values()) {
          if (prev.players.length === 11 || prev.counts[pos] >= [1, 5, 5, 3][pos]) continue
          const counts = prev.counts.slice()
          counts[pos]++
          const key = counts.join(',')
          const total = prev.total + row.score
          const current = layers[n].get(key)
          if (current && current.total > total) continue
          const players = [...prev.players, row]
          const next = {
            players,
            counts,
            total,
            volume: prev.volume + row.reactions,
            ids: players
              .map((p) => p.playerId)
              .sort()
              .join('\0'),
          }
          if (better(next, current)) layers[n].set(key, next)
        }
      }
    }
    for (const layer of layers.slice(1))
      for (const [key, plan] of layer) {
        if (better(plan, states.get(key))) states.set(key, plan)
      }
  }
  let winner: Plan | undefined
  let formation = ''
  const formationTotals: FormationTotal[] = []
  for (const spec of FORMATIONS) {
    const plan = states.get([1, spec.d, spec.m, spec.f].join(','))
    formationTotals.push({ label: spec.label, total: plan?.total ?? null })
    if (plan && better(plan, winner)) {
      winner = plan
      formation = spec.label
    }
  }
  if (!winner) return null
  const chosen = winner.players
  const players = positions
    .flatMap((code) => chosen.filter((p) => p.position === code))
    .map((p, order) => ({ ...p, order }))
  return { ...common, players, formation, total: winner.total, formationTotals, clubCap: DEFAULT_CLUB_CAP }
}

import { signalRating, type Signal } from './fan-xi.ts'
import { observedMood } from './observed-mood.ts'
import { fanRating } from './fan-rating.ts'
export { playerMoods, playerMood, validScore } from './fan-rating.ts'

/** UI contract: values are supplied by /api/epl/totw, never filled with scores. */
export interface TOTWPlayerData extends Signal {
  playerName: string
  teamCode: string
  position: string
  pulseScore: number | null
  discussions?: { home: string; away: string; source: string; url: string; summary: string }[]
  matchInfo: string
  photoUrl: string | null
  order: number
  trend: 'rising' | 'stable' | 'falling'
}
export interface TOTWData {
  formation: string
  matchweek: number
  type: 'totw' | 'flops'
  players: TOTWPlayerData[]
  publishedAt: string | null
  provisional?: boolean
}
export interface TOTWResponse {
  history?: import("./board-history").BoardHistory
  totw: TOTWData | null
  matchweek: number
  latestFanWeek?: number
  hasMatchData: boolean
  provisional?: boolean
  discussions?: NonNullable<TOTWPlayerData['discussions']>
  error?: string
}
export const FORMATION_ROWS = [[0], [1, 2, 3, 4], [5, 6, 7], [8, 9, 10]]
export function scoreToMoodEmoji(value: unknown): string | null {
  return fanRating(value)?.emoji ?? null
}

export function weeklyMood(player: Signal) {
  const eligible = signalRating(player)
  if (!eligible) return undefined
  // Older source-only editions already carry observed sentiment.
  if (!player.stats) return eligible
  if (player.stats.T !== player.playerPosts) return undefined
  return observedMood(player.stats, player.evidenceUrl) ?? undefined
}

export const boardMood = weeklyMood

export function completeLineup(players: readonly TOTWPlayerData[]) {
  return (
    Array.isArray(players) &&
    players.length === 11 &&
    players.every((p) => p && typeof p.playerName === 'string' && typeof p.teamCode === 'string') &&
    new Set(players.map((p) => p.order)).size === 11 &&
    new Set(
      players.map((p) =>
        [p.teamCode.trim().toUpperCase(), p.playerName.trim().replace(/\s+/g, ' ').toLowerCase()].join('|'),
      ),
    ).size === 11 &&
    players.every(
      (p) =>
        Number.isInteger(p.order) && p.order >= 0 && p.order < 11 && p.playerName.trim() && p.teamCode.trim(),
    )
  )
}
export function completeFanXI(players: readonly TOTWPlayerData[]) {
  return completeLineup(players) && players.every(weeklyMood)
}

export function xiTitle(data: TOTWData) {
  const flops = data.type === 'flops'
  if (completeFanXI(data.players)) return flops ? 'Worst XI' : 'Best XI'
  return flops ? 'Provisional XI · Flops' : 'Provisional XI · Team'
}

export function xiMoodCaption(data: TOTWData) {
  return data.players.some((player) => boardMood(player))
    ? 'FanPulse · Matchweek fan sentiment'
    : TOTW_AWAITING_REACTIONS
}
export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
}
export async function fetchTOTW(
  week: number | null,
  type: 'totw' | 'flops',
  signal: AbortSignal,
): Promise<TOTWResponse> {
  async function read(query: string) {
    const res = await fetch(`/api/epl/totw?${query}&type=${type}`, { signal })
    if (!res.ok) throw new Error(`TOTW request failed (${res.status})`)
    const payload: TOTWResponse = await res.json()
    if (payload.error) throw new Error(payload.error)
    return payload
  }
  let payload = await read(week === null ? 'latest=1' : `matchweek=${week}`)
  // Compatibility with an initial response whose latest completed week is empty.
  // History navigation and toggling never trigger this fallback.
  if (week === null) {
    for (let mw = payload.matchweek - 1; !payload.hasMatchData && mw >= 1; mw--) {
      payload = await read(`matchweek=${mw}`)
    }
  }
  return payload
}

export const TOTW_AWAITING_REACTIONS = 'Matchweek lineup · No player ratings'

import { fanMood } from './fan-mood'

/** UI contract: values are supplied by /api/epl/totw, never filled with scores. */
export interface TOTWPlayerData {
  playerName: string
  teamCode: string
  position: string
  pulseScore: number | null
  sentiment: number | null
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
}
export interface TOTWResponse {
  totw: TOTWData | null
  matchweek: number
  hasMatchData: boolean
  error?: string
}
export const FORMATION_ROWS = [[0], [1, 2, 3, 4], [5, 6, 7], [8, 9, 10]]
export function validScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
}
/** Issue #18: one banding table app-wide. The emoji comes from fanMood, never a local copy. */
export function scoreToMoodEmoji(value: unknown): string | null {
  if (!validScore(value)) return null
  return fanMood(value)?.emoji ?? null
}
export function getInitials(name: string): string {
  return name.trim().split(/\s+/).map(part => part[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
}
export async function fetchTOTW(week: number | null, type: 'totw' | 'flops', signal: AbortSignal): Promise<TOTWResponse> {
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

export const TOTW_AWAITING_REACTIONS = 'Awaiting enough fan reactions'

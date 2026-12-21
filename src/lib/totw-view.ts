import type { CommunityReaction } from './weekly-reactions.ts'
import { playerMoods, fanRating, hasEvidence, playerMood } from './fan-rating.ts'
export { playerMoods, playerMood, validScore } from './fan-rating.ts'

/** UI contract: values are supplied by /api/epl/totw, never filled with scores. */
export interface TOTWPlayerData {
  playerName: string
  teamCode: string
  position: string
  pulseScore: number | null
  evidenceUrl?: string
  community?: CommunityReaction
  sentiment: number | null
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
}
export interface TOTWResponse {
  totw: TOTWData | null
  matchweek: number
  hasMatchData: boolean
  error?: string
}
export const FORMATION_ROWS = [[0], [1, 2, 3, 4], [5, 6, 7], [8, 9, 10]]
export function scoreToMoodEmoji(value: unknown): string | null {
  return fanRating(value)?.emoji ?? null
}

export function weeklyMood(player: TOTWPlayerData) {
  return hasEvidence(player.evidenceUrl) ? playerMood(player.sentiment) : undefined
}

export function boardMood(player: TOTWPlayerData) {
  const social = weeklyMood(player)
  if (social) return social
  const c = player.community
  if (!c || !Number.isSafeInteger(c.ballots) || c.ballots < 20 ||
      !Number.isSafeInteger(c.votes) || c.votes <= c.ballots / 2 || c.votes > c.ballots) return
  return playerMoods.find(m => m.label === c.mood)
}

export function completeLineup(players: readonly TOTWPlayerData[]) {
  return players.length === 11 && new Set(players.map(p => p.order)).size === 11 &&
    new Set(players.map(p => [p.teamCode.trim().toUpperCase(), p.playerName.trim().replace(/\s+/g, ' ').toLowerCase()].join('|'))).size === 11 &&
    players.every(p => Number.isInteger(p.order) && p.order >= 0 && p.order < 11 &&
      p.playerName.trim() && p.teamCode.trim())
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
  return data.players.some(player => boardMood(player)) ? 'Matchweek fan reactions' : TOTW_AWAITING_REACTIONS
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

export const TOTW_AWAITING_REACTIONS = 'Matchweek lineup · No fan ratings'

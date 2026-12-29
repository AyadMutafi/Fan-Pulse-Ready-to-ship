import type { PoolRow } from './day-one.ts'
import { postIdentity, signalRating } from './fan-xi.ts'
import { BOARD_SIZE } from './scoring.ts'
import { seasonRanking } from './season-ranking.ts'

type Round = { matchweek: number; provisional: boolean; pool: readonly PoolRow[] }

// Only published pools can enter the race. Private picks, archive scores and
// discovery queues never enter this module. Only the EPL has a live adapter.
export function globalPulse(rounds: Round[], through: number) {
  const weeks = new Map<number, Round>()
  for (const r of rounds) {
    if (!Number.isInteger(r.matchweek) || r.matchweek < 1 || r.matchweek > through) continue
    if (!weeks.has(r.matchweek) || !r.provisional) weeks.set(r.matchweek,r)
  }
  const eligible: Round[] = []
  const names = new Set<string>()
  for (const round of weeks.values()) {
    const pool = round.pool.filter(row => row.playerId && row.playerName?.trim() && row.stats?.T > 0 &&
      row.links?.includes(row.evidenceUrl) && postIdentity(row.evidenceUrl) && signalRating(row))
    if (new Set(pool.map(p=>p.playerId)).size !== pool.length || pool.length < BOARD_SIZE) continue
    for (const p of pool) names.add(p.playerName)
    eligible.push({...round,pool})
  }
  const race = seasonRanking(eligible,through)
  const last = race.counted.at(-1)
  const previous = last ? seasonRanking(eligible,last-1).leaders : []
  return {
    scope:'Premier League' as const,
    counted:race.counted, provisional:race.live, candidates:[...names].sort(),
    leaders:race.leaders.map((p,i)=>{
      const prior = previous.findIndex(q=>q.playerId===p.playerId)
      return {
        id:p.playerId, name:p.playerName, club:p.teamCode, rank:i+1,
        movement:prior < 0 ? null : prior-i, reactions:p.reactions, mood:p.mood,
        finishes:p.results.map(({week,rank,url})=>({week,rank,url})).reverse(),
      }
    }),
  }
}
export type GlobalPulse = ReturnType<typeof globalPulse>
